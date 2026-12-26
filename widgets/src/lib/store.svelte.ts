import { isRaw, must, newId } from './check.ts';
import type { Room } from './room.svelte.ts';
import type { Host, Message, Meta, Model, Raw, RoomEvent } from './types.ts';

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
 *
 * Order: everyone has to take the changes in the same order, the room's, or two that cross would
 * leave people with different data. So one's own counts once it comes back from the room, too.
 */

export const RELATION = 'chat.estuary.widget';
const COMPACT_AFTER = 150;
/** Characters of snapshot per event: well under Matrix's 64 KB, encrypted (×1.4) and in UTF-8. */
const PIECE = 12_000;
const MAX_PAGES = 40;
/** The last changes before a new root, which may have crossed with it. */
const OVERLAP = 50;
const MAX_OP = 16_000;
/** How long to wait for one's own change to come back from the room (ms). */
const ECHO = 8000;

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

type Status = 'loading' | 'ready' | 'waiting' | 'locked' | 'failed';

/** A change on its way, and the message to post once it's saved. */
interface Item<Op> {
	op: Op;
	message: Message | null;
	unique: string;
	/** Made by the widget, not the user, who needn't hear of it. */
	byItself: boolean;
}

/** Where the data is: what the state event says. */
interface Pointer {
	root: string;
	prev?: string;
	snap: string[];
	sender: string;
	ts: number;
}

function pointerIn(event?: RoomEvent): Pointer | null {
	const { root, prev, snap } = event?.content ?? {};
	if (!event || typeof root !== 'string' || !root) return null;
	return {
		root,
		prev: typeof prev === 'string' && prev ? prev : undefined,
		snap: Array.isArray(snap) ? snap.filter((id) => typeof id === 'string') : [],
		sender: event.sender,
		ts: event.origin_server_ts ?? 0
	};
}

export class Store<State, Op extends object> {
	/** loading, ready, waiting (nobody has set it up), locked (from before you joined), failed */
	status = $state<Status>('loading');
	/** What couldn't be saved, to try again. */
	failed = $state.raw<Item<Op>[]>([]);
	/** Messages that couldn't be sent, likewise. */
	unsent = $state.raw<Message[]>([]);
	#confirmed: State;
	#pending = $state.raw<Item<Op>[]>([]);

	#host: Host;
	#room: Room;
	#model: Model<State>;
	#type: string;
	#pointer: Pointer | null = null;
	#seen = new Set<string>();
	#order: string[] = [];
	#early: RoomEvent[] | null = null;
	#sending: Promise<void> = Promise.resolve();
	#loadedAt = 0;
	#compacting = false;
	#again = false;
	/** For each event sent that hasn't come back yet, what to do then. */
	#awaited = new Map<string, () => void>();
	/** Whether the client gives the widget its own events; null while it isn't known. */
	#echoes: boolean | null = null;
	/** The user's changes that didn't count. */
	#refused = new Set<string>();

	constructor(host: Host, room: Room, model: Model<State>, type: string) {
		this.#confirmed = $state.raw(model.initial());
		this.#host = host;
		this.#room = room;
		this.#model = model;
		this.#type = type;
		host.onEvent((event) => this.#receive(event));
		host.onState((event) => {
			const pointer = event.type === type && event.state_key === host.widgetId && pointerIn(event);
			if (pointer) this.#reloadSoon(pointer.root);
		});
	}

	get me() {
		return this.#host.me;
	}

	get readOnly() {
		return !this.#room.canWrite(this.me);
	}

	/** The data as the user should see it: with their own changes that are still being saved. */
	view: State = $derived.by(() =>
		this.#pending.reduce((state, { op }) => this.#step(state, op, { sender: this.me, id: null, ts: Date.now() }), this.#confirmed)
	);

	/** Whether something the user did is on its way. */
	saving = $derived(this.#pending.some((item) => !item.byItself));
	/** The same for anything, also what the widget does by itself. */
	busy = $derived(this.#pending.length > 0);

	#step(state: State, op: unknown, meta: Omit<Meta, 'moderator'>): State {
		const next = structuredClone(state);
		try {
			must(isRaw(op));
			this.#model.reduce(next, op, { ...meta, moderator: this.#room.isModerator(meta.sender) });
			return next;
		} catch {
			return state;
		}
	}

	async load(): Promise<void> {
		// One at a time; asked for again meanwhile: once more after.
		if (this.#early) {
			this.#again = true;
			return;
		}
		await this.#holding(async () => {
			const pointer = await this.#stated();
			if (pointer) await this.#read(pointer);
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

	/** What the room's state says now. */
	async #stated() {
		const [event] = await this.#host.state(this.#type, this.#host.widgetId);
		return pointerIn(event);
	}

	/** Runs `work`, which replaces the data; events that come meanwhile are taken after it. */
	async #holding(work: () => Promise<void>) {
		const early: RoomEvent[] = (this.#early = []);
		try {
			await work();
			this.#loadedAt = Date.now();
		} finally {
			this.#early = null;
			early.forEach((event) => this.#take(event));
			// Some may have been in what was read.
			for (const id of this.#seen) this.#awaited.get(id)?.();
		}
	}

	#receive(event: RoomEvent) {
		if (this.#early) this.#early.push(event);
		else this.#take(event);
	}

	#reloading: ReturnType<typeof setTimeout> | undefined;
	#reloadSoon(root: string) {
		clearTimeout(this.#reloading);
		this.#reloading = setTimeout(() => root !== this.#pointer?.root && this.load(), 300);
	}

	/** Back after a while: the client may have skipped events in between. */
	refresh() {
		if (Date.now() - this.#loadedAt > 30_000) this.load();
	}

	async #read(pointer: Pointer) {
		const { root, snap, prev } = pointer;
		const events: RoomEvent[] = [];
		let from: string | undefined;
		let page = 0;
		do {
			let result;
			try {
				result = await this.#host.relations(root, RELATION, from);
			} catch (error) {
				// The server doesn't show people events from before they joined (some rooms' setting).
				if (page === 0 && (this.#room.members.get(this.me)?.origin_server_ts ?? 0) > pointer.ts) {
					this.status = 'locked';
					return;
				}
				throw error;
			}
			events.push(...result.events);
			from = result.next;
		} while (from && ++page < MAX_PAGES);

		const byId = new Map(events.map((item) => [item.event_id, item]));
		const pieces = snap
			.map((id) => byId.get(id))
			.map((piece) => (piece?.sender === pointer.sender ? piece.content?.d : null))
			.filter((piece) => typeof piece === 'string');
		if (!snap.length || pieces.length !== snap.length) {
			this.status = 'locked';
			return;
		}
		// Trusted as it is: only someone who may change the room's state can have it count.
		const { state, seen }: { state: State; seen: string[] } = JSON.parse(pieces.join(''));

		this.#pointer = pointer;
		this.#seen = new Set(seen);
		this.#order = [];
		let current = state;
		const apply = (item: RoomEvent) => (current = this.#applied(current, item));
		if (prev) {
			const crossed = await this.#host.relations(prev, RELATION, undefined, OVERLAP).catch(() => ({ events: [] as RoomEvent[] }));
			crossed.events.reverse().forEach(apply);
		}
		events.reverse().forEach(apply);
		this.#confirmed = current;
		this.status = 'ready';
	}

	/** `state` with an event's change, if it is one and is new. */
	#applied(state: State, event: RoomEvent): State {
		const content = event.content;
		const { event_id: id, sender } = event;
		if (content?.k !== 'op' || typeof content.d !== 'string' || content.d.length > MAX_OP) return state;
		if (content.r !== this.#pointer?.root && content.r !== this.#pointer?.prev) return state;
		// A change sent twice (a retry whose first try did arrive) counts once.
		const unique = `${sender} ${content.u}`;
		if (this.#seen.has(id) || this.#seen.has(unique)) return state;
		this.#seen.add(id).add(unique);
		this.#order.push(id, unique);
		let op: unknown;
		try {
			op = JSON.parse(content.d);
		} catch {
			return state;
		}
		const next = this.#step(state, op, { sender, id, ts: event.origin_server_ts ?? Date.now() });
		if (next === state && sender === this.me) this.#refused.add(unique);
		return next;
	}

	#take(event: RoomEvent) {
		if (this.status === 'ready') this.#confirmed = this.#applied(this.#confirmed, event);
		if (event.sender === this.me) this.#settle(event.content?.u);
		this.#awaited.get(event.event_id)?.();
	}

	#settle(unique: unknown) {
		if (this.#pending.some((item) => item.unique === unique))
			this.#pending = this.#pending.filter((item) => item.unique !== unique);
	}

	/** Whether the widget may post in the chat, as the user. */
	get canSay() {
		return this.#host.canSay() && this.#room.canTalk(this.me);
	}

	/** Posts a message (message.ts) in the chat. Whether it was sent. */
	async say(message: Message) {
		try {
			await this.#host.say(message);
			return true;
		} catch (error) {
			console.error('Sending failed', error);
			this.unsent = [...this.unsent, message];
			return false;
		}
	}

	/** Makes a change: shown at once, saved in order. Then posts `message` in the chat, if there is one and the change counted. */
	dispatch(op: Op, message: Message | null = null, byItself = false) {
		if (this.status !== 'ready' || this.readOnly) return;
		const item: Item<Op> = { op, message, unique: newId(), byItself };
		this.#pending = [...this.#pending, item];
		this.#sending = this.#sending.then(() => this.#save(item));
	}

	async #save(item: Item<Op>) {
		for (let attempt = 0; ; attempt++) {
			// Set since it was ready, which it was for the change to be made.
			const root = this.#pointer!.root;
			const content = this.#related('op', root, { u: item.unique, d: JSON.stringify(item.op) });
			try {
				const id = await this.#host.send(content);
				// The next one needn't wait for this one to come back.
				this.#finish(item, { type: this.#type, event_id: id, sender: this.me, origin_server_ts: Date.now(), content });
				return;
			} catch (error) {
				if (attempt < 3) {
					await wait(1000 * 3 ** attempt);
					continue;
				}
				console.error('Saving failed', error);
				this.#settle(item.unique);
				if (!item.byItself) this.failed = [...this.failed, item];
				return;
			}
		}
	}

	/** After a change was sent: takes it when the room gives it back, or by itself if the client doesn't do that. */
	async #finish(item: Item<Op>, event: RoomEvent) {
		const { event_id: id } = event;
		if (!this.#seen.has(id) && this.#echoes !== false) {
			const back = new Promise<boolean>((resolve) => this.#awaited.set(id, () => resolve(true)));
			const came = await Promise.race([back, wait(ECHO).then(() => false)]);
			this.#awaited.delete(id);
			this.#echoes ??= came;
		}
		this.#receive(event);
		this.#compactIfDue();
		if (item.message && !this.#refused.has(`${this.me} ${item.unique}`)) this.say(item.message);
	}

	#related(k: 'op' | 'snap', root: string, more: Raw): Raw {
		return { v: 1, k, r: root, ...more, 'm.relates_to': { rel_type: RELATION, event_id: root } };
	}

	retry() {
		const { failed, unsent } = this;
		this.dismissFailed();
		failed.forEach(({ op, message }) => this.dispatch(op, message));
		unsent.forEach((message) => this.say(message));
	}

	dismissFailed() {
		this.failed = [];
		this.unsent = [];
	}

	#compactIfDue() {
		if (this.status !== 'ready' || !this.#pointer || this.#compacting || !this.#room.canSetUp(this.me)) return;
		const changes = this.#order.length / 2;
		const joinedSince = this.#room.lastJoin() > this.#pointer.ts;
		if (changes < COMPACT_AFTER && !joinedSince) return;
		this.#compacting = true;
		const { root } = this.#pointer;
		// At different times on different devices: the first one spares the others.
		setTimeout(async () => {
			try {
				if (this.#pointer?.root === root && !this.#early && !this.busy)
					await this.#holding(() => this.#startRoot(this.#confirmed, root));
			} catch (error) {
				console.error('Compacting failed', error);
			}
			this.#compacting = false;
		}, 1000 + Math.random() * 8000);
	}

	async #startRoot(state: State, prev: string | null) {
		const seen = this.#order.slice(-2 * OVERLAP);
		const root = await this.#host.send({ v: 1, k: 'root' });
		const text = JSON.stringify({ state, seen });
		const snap: string[] = [];
		for (let at = 0, end; at < text.length; at = end) {
			end = at + PIECE;
			// Not between the two halves of an emoji.
			if (/[\ud800-\udbff]/.test(text[end - 1])) end++;
			snap.push(await this.#host.send(this.#related('snap', root, { d: text.slice(at, end) })));
		}
		// Someone else's came first: theirs stands.
		const now = await this.#stated();
		if (now && now.root !== prev) return this.#read(now);
		await this.#host.sendState({ v: 1, root, snap, ...(prev && { prev }) });
		// Read back rather than assumed: changes may have come in meanwhile.
		await this.#read({ root, snap, prev: prev ?? undefined, sender: this.me, ts: Math.max(Date.now(), this.#room.lastJoin()) });
	}
}
