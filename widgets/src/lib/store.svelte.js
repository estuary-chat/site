/*
 * A widget's data, kept in the room itself.
 *
 *   state event (type, widget's id)  { v, root, snap: [ids], prev }   where the data is
 *   root (message)
 *    ├─ snapshot, in pieces (message, related to the root)            the data up to then
 *    └─ changes (messages, related to the root)                       everything since
 *
 * The state event is always at hand and /relations is asked of the server, so opening a widget
 * never depends on how much of the timeline the client has synced. Now and then someone who may
 * change the room's state starts a new root with a fresh snapshot ("compacting"), so there's never
 * much to read, and people who joined since can read it in encrypted rooms.
 *
 * Trust: anyone can send events by hand. A snapshot counts only when the state event names it, and
 * the server lets only trusted people set that. Every change goes through the widget's `reduce`,
 * which checks it (throwing, or leaving the state alone, ignores it); `sender` can't be forged.
 */

export const RELATION = 'chat.estuary.widget';
const COMPACT_AFTER = 150;
/** Characters of snapshot per event: well under Matrix's 64 KB, encrypted (×1.4) and in UTF-8. */
const PIECE = 12_000;
const MAX_PAGES = 40;
/** The last changes before a new root, which may have crossed with it. */
const OVERLAP = 50;
const MAX_OP = 16_000;

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
export const newId = () =>
	Array.from(crypto.getRandomValues(new Uint8Array(8)), (byte) => byte.toString(16).padStart(2, '0')).join('');

export class Store {
	/** loading, ready, waiting (nobody has set it up), locked (from before you joined), failed */
	status = $state('loading');
	/** What couldn't be saved, to try again. */
	failed = $state.raw([]);
	#confirmed = $state.raw(null);
	#pending = $state.raw([]);

	#host;
	#room;
	#model;
	#pointer = null;
	#seen = new Set();
	#order = [];
	#early = null;
	#sending = Promise.resolve();
	#loadedAt = 0;
	#compacting = false;
	#again = false;

	/** @param model `initial()` and `reduce(state, op, meta)`, which changes `state` in place. */
	constructor(host, room, model) {
		this.#host = host;
		this.#room = room;
		this.#model = model;
		host.onEvent((event) => this.#receive(event));
		host.onState((event) => {
			if (event.type === model.type && event.state_key === host.widgetId && event.content?.root)
				this.#reloadSoon(event.content.root);
		});
	}

	get me() {
		return this.#host.me;
	}

	get readOnly() {
		return !this.#room.canWrite(this.me);
	}

	/** The data as the user should see it: with their own changes that are still being saved. */
	view = $derived(
		this.#pending.reduce(
			(state, { op }) => this.#step(state, op, { sender: this.me, id: null, ts: Date.now() }),
			this.#confirmed
		)
	);

	saving = $derived(this.#pending.length > 0);

	#step(state, op, meta) {
		const next = structuredClone(state);
		try {
			this.#model.reduce(next, op, { ...meta, moderator: this.#room.isModerator(meta.sender) });
			return next;
		} catch {
			return state;
		}
	}

	async load() {
		// One at a time; asked for again meanwhile: once more after.
		if (this.#early) {
			this.#again = true;
			return;
		}
		await this.#holding(async () => {
			const [event] = await this.#host.state(this.#model.type, this.#host.widgetId);
			if (event?.content?.root) await this.#read(event);
			else if (this.#room.canSetUp(this.me)) await this.#startRoot(this.#model.initial(), null);
			else this.status = 'waiting';
		}).catch((error) => {
			console.error('Loading failed', error);
			if (this.status !== 'ready') this.status = 'failed';
		});
		if (this.#again) {
			this.#again = false;
			return this.load();
		}
		this.#compactIfDue();
	}

	/** Runs `work`, which replaces the data; events that come meanwhile are taken after it. */
	async #holding(work) {
		this.#early = [];
		try {
			await work();
			this.#loadedAt = Date.now();
		} finally {
			const early = this.#early;
			this.#early = null;
			early.forEach((event) => this.#take(event));
		}
	}

	#receive(event) {
		if (this.#early) this.#early.push(event);
		else this.#take(event);
	}

	#reloading;
	#reloadSoon(root) {
		clearTimeout(this.#reloading);
		this.#reloading = setTimeout(() => root !== this.#pointer?.root && this.load(), 300);
	}

	/** Back after a while: the client may have skipped events in between. */
	refresh() {
		if (Date.now() - this.#loadedAt > 30_000) this.load();
	}

	async #read(event) {
		const { root, snap = [], prev } = event.content;
		const events = [];
		let from;
		let page = 0;
		do {
			let result;
			try {
				result = await this.#host.relations(root, RELATION, from);
			} catch (error) {
				// The server doesn't show people events from before they joined (some rooms' setting).
				if (page === 0 && this.#room.members.get(this.me)?.origin_server_ts > event.origin_server_ts) {
					this.status = 'locked';
					return;
				}
				throw error;
			}
			events.push(...result.events);
			from = result.next;
		} while (from && ++page < MAX_PAGES);

		const byId = new Map(events.map((item) => [item.event_id, item]));
		const pieces = snap.map((id) => byId.get(id)).filter((piece) => piece?.sender === event.sender);
		if (!snap.length || pieces.length !== snap.length || pieces.some((piece) => typeof piece.content?.d !== 'string')) {
			this.status = 'locked';
			return;
		}
		const { state, seen } = JSON.parse(pieces.map((piece) => piece.content.d).join(''));

		this.#pointer = { root, prev, sender: event.sender, ts: event.origin_server_ts ?? 0 };
		this.#seen = new Set(seen);
		this.#order = [];
		let current = state;
		const apply = (item) => (current = this.#applied(current, item));
		if (prev) {
			const crossed = await this.#host.relations(prev, RELATION, undefined, OVERLAP).catch(() => ({ events: [] }));
			crossed.events.reverse().forEach(apply);
		}
		events.reverse().forEach(apply);
		this.#confirmed = current;
		this.status = 'ready';
	}

	/** `state` with an event's change, if it is one and is new. */
	#applied(state, event) {
		const content = event.content;
		const { event_id: id, sender } = event;
		if (content?.k !== 'op' || typeof content.d !== 'string' || content.d.length > MAX_OP) return state;
		if (content.r !== this.#pointer.root && content.r !== this.#pointer.prev) return state;
		// A change sent twice (a retry whose first try did arrive) counts once.
		const unique = `${sender} ${content.u}`;
		if (this.#seen.has(id) || this.#seen.has(unique)) return state;
		this.#seen.add(id).add(unique);
		this.#order.push(id, unique);
		let op;
		try {
			op = JSON.parse(content.d);
		} catch {
			return state;
		}
		return this.#step(state, op, { sender, id, ts: event.origin_server_ts ?? Date.now() });
	}

	#take(event) {
		if (this.status === 'ready') this.#confirmed = this.#applied(this.#confirmed, event);
		if (event.sender === this.me) this.#settle(event.content?.u);
	}

	#settle(unique) {
		if (this.#pending.some((item) => item.unique === unique))
			this.#pending = this.#pending.filter((item) => item.unique !== unique);
	}

	/** Makes a change: shown at once, saved in order. */
	dispatch(op) {
		if (this.status !== 'ready' || this.readOnly) return;
		const item = { op, unique: newId() };
		this.#pending = [...this.#pending, item];
		this.#sending = this.#sending.then(() => this.#save(item));
	}

	async #save(item) {
		for (let attempt = 0; ; attempt++) {
			const root = this.#pointer.root;
			const content = { v: 1, k: 'op', u: item.unique, r: root, d: JSON.stringify(item.op) };
			content['m.relates_to'] = { rel_type: RELATION, event_id: root };
			try {
				const id = await this.#host.send(content);
				this.#receive({ event_id: id, sender: this.me, origin_server_ts: Date.now(), content });
				this.#compactIfDue();
				return;
			} catch (error) {
				if (attempt < 3) {
					await wait(1000 * 3 ** attempt);
					continue;
				}
				console.error('Saving failed', error);
				this.#settle(item.unique);
				this.failed = [...this.failed, item.op];
				return;
			}
		}
	}

	retry() {
		const ops = this.failed;
		this.failed = [];
		ops.forEach((op) => this.dispatch(op));
	}

	dismissFailed() {
		this.failed = [];
	}

	#compactIfDue() {
		if (this.status !== 'ready' || this.#compacting || !this.#room.canSetUp(this.me)) return;
		const changes = this.#order.length / 2;
		const joinedSince = this.#room.lastJoin() > this.#pointer.ts;
		if (changes < COMPACT_AFTER && !joinedSince) return;
		this.#compacting = true;
		const { root } = this.#pointer;
		// At different times on different devices: the first one spares the others.
		setTimeout(async () => {
			try {
				if (this.#pointer.root === root && !this.#early && !this.saving)
					await this.#holding(() => this.#startRoot(this.#confirmed, root));
			} catch (error) {
				console.error('Compacting failed', error);
			}
			this.#compacting = false;
		}, 1000 + Math.random() * 8000);
	}

	async #startRoot(state, prev) {
		const seen = this.#order.slice(-2 * OVERLAP);
		const root = await this.#host.send({ v: 1, k: 'root' });
		const text = JSON.stringify({ state, seen });
		const snap = [];
		for (let at = 0, end; at < text.length; at = end) {
			end = at + PIECE;
			// Not between the two halves of an emoji.
			if (/[\ud800-\udbff]/.test(text[end - 1])) end++;
			const content = { v: 1, k: 'snap', r: root, d: text.slice(at, end) };
			content['m.relates_to'] = { rel_type: RELATION, event_id: root };
			snap.push(await this.#host.send(content));
		}
		// Someone else's came first: theirs stands.
		const [now] = await this.#host.state(this.#model.type, this.#host.widgetId);
		if (now?.content?.root && now.content.root !== prev) return this.#read(now);
		const content = { v: 1, root, snap, ...(prev && { prev }) };
		await this.#host.sendState(content);
		// Read back rather than assumed: changes may have come in meanwhile.
		await this.#read({ content, sender: this.me, origin_server_ts: Math.max(Date.now(), this.#room.lastJoin()) });
	}
}
