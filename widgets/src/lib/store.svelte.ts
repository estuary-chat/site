import { isRaw, must, newId } from './check.ts';
import type { Room } from './room.svelte.ts';
import type { Host, Message, Meta, Model, Raw, RoomEvent } from './types.ts';

/*
 * A widget's data, kept in the room itself.
 *
 *   state event (type, widget's id)  { v, root, snap: [ids], prev, joined }   where the data is
 *   root (message)
 *    ├─ snapshot, in pieces (messages, related to the root)           the data up to then
 *    ├─ changes (messages, related to the root)                       everything since
 *    └─ note (message, related to the root)  { root, snap, … }        where the data went from here
 *
 * The state event is always at hand and /relations is asked of the server, so opening a widget
 * never depends on how much of the timeline the client has synced. Now and then someone who may
 * change the room's state moves the data to a new root with a fresh snapshot, so there's never
 * much to read, and people who joined since can read it in encrypted rooms.
 *
 * Moving: a widget that's open may never hear that the state event changed (Estuary up to 0.11.1
 * says so in its own way, see host.ts, and any client can miss it). If it went on with the old root
 * and moved the data from there, everyone would be back where it was left. So the old root says
 * itself where the data went, among the changes everyone reads, and that counts over the state
 * event. Whoever moves the data reads it from the server first. And nobody returns to a root they left.
 *
 * Trust: anyone can send events by hand. A snapshot counts only when the state event names it, which
 * the server lets only trusted people set, or a note by someone who may set that. Every change goes
 * through the widget's `reduce`, which checks it (throwing ignores it); `sender` can't be forged.
 *
 * Order: everyone has to take the changes in the same order, the room's, or two that cross would
 * leave people with different data. So one's own counts once it comes back from the room, too.
 */

export const RELATION = 'chat.estuary.widget';
const MOVE_AFTER = 150;
/** Characters of snapshot per event: well under Matrix's 64 KB, encrypted (×1.4) and in UTF-8. */
const PIECE = 12_000;
const MAX_PAGES = 40;
/** The last changes before a new root, which may have crossed with it. */
const OVERLAP = 50;
const MAX_OP = 16_000;
/** How long to wait for one's own change to come back from the room (ms). */
const ECHO = 8000;
/** So many changes in a row that don't fit: something before them is missing here. */
const MISFITS = 3;
/** How recent a change is that the server may not give back yet (ms). */
const FRESH = 60_000;
/** How soon everything is read again when something seems missing (ms), and at most how much later while that doesn't help. */
const SOON = 1000;
const LATER = 60_000;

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

/** Where the data is: what the state event says, or a note in the root before. */
interface Pointer {
	root: string;
	prev?: string;
	snap: string[];
	sender: string;
	/** Whoever joined up to then can read it. */
	covers: number;
}

function pointerIn(event?: RoomEvent): Pointer | null {
	const { root, prev, snap, joined } = event?.content ?? {};
	if (!event || typeof root !== 'string' || !root) return null;
	return {
		root,
		prev: typeof prev === 'string' && prev ? prev : undefined,
		snap: Array.isArray(snap) ? snap.filter((id) => typeof id === 'string') : [],
		sender: event.sender,
		covers: Math.max(event.origin_server_ts ?? 0, typeof joined === 'number' ? joined : 0)
	};
}

/** What tells a change from others: a second try has the same. */
const uniqueOf = ({ sender, content }: RoomEvent) => `${sender} ${content?.u}`;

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
	/** Roots the data has been moved from. */
	#left = new Set<string>();
	#seen = new Set<string>();
	/** The changes since the snapshot, in order. */
	#log: RoomEvent[] = [];
	/** How many of the last changes didn't fit. */
	#misfits = 0;
	#early: RoomEvent[] | null = null;
	#sending: Promise<void> = Promise.resolve();
	#loadedAt = 0;
	#moving = false;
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
			if (pointer) this.#moved(pointer);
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
			const pointer = await this.#where();
			if (pointer) await this.#read(pointer);
			else if (this.#room.canSetUp(this.me)) await this.#startRoot(this.#model.initial(), null);
			else this.status = 'waiting';
		}).catch((error) => {
			console.error('Loading failed', error);
			if (this.status !== 'ready') this.status = 'failed';
			this.#doubt();
		});
		if (this.status === 'locked') this.#doubt();
		if (this.#again) {
			this.#again = false;
			return this.load();
		}
		this.#moveIfDue();
	}

	/** What the room's state says now. */
	async #stated() {
		const [event] = await this.#host.state(this.#type, this.#host.widgetId);
		return pointerIn(event);
	}

	/** Where the data is as far as one knows: what the room's state says, unless the data has left there. */
	async #where() {
		const stated = await this.#stated();
		return this.#pointer && (!stated || this.#left.has(stated.root)) ? this.#pointer : stated;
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
	/** The data went to `to`, someone says: it's read there, unless that's old news. */
	#moved({ root }: Pointer) {
		if (this.#left.has(root)) return;
		clearTimeout(this.#reloading);
		this.#reloading = setTimeout(() => root !== this.#pointer?.root && this.load(), 300);
	}

	#doubting: ReturnType<typeof setTimeout> | undefined;
	#doubted = 0;
	#patience = SOON;
	/** Something seems to be missing: everything is read again soon, but ever less often while that doesn't help. */
	#doubt() {
		if (this.#doubting) return;
		if (Date.now() - this.#doubted > 5 * LATER) this.#patience = SOON;
		this.#doubting = setTimeout(() => {
			this.#doubting = undefined;
			this.#doubted = Date.now();
			this.load();
		}, this.#patience);
		this.#patience = Math.min(2 * this.#patience, LATER);
	}

	/** Back after a while: the client may have skipped events in between. */
	refresh() {
		if (Date.now() - this.#loadedAt > 30_000) this.load();
	}

	/** Everything at a root, oldest first; null if it's from before the user joined, which the server doesn't show in some rooms. */
	async #all({ root, covers }: Pointer): Promise<RoomEvent[] | null> {
		const events: RoomEvent[] = [];
		let from: string | undefined;
		let page = 0;
		do {
			let result;
			try {
				result = await this.#host.relations(root, RELATION, from);
			} catch (error) {
				if (page === 0 && (this.#room.members.get(this.me)?.origin_server_ts ?? 0) > covers) return null;
				throw error;
			}
			events.push(...result.events);
			from = result.next;
		} while (from && ++page < MAX_PAGES);
		return events.reverse();
	}

	/** Where the data went from `root`, if `events` say so. When two people moved it at once, everyone takes the same one. */
	#movedFrom(root: string | undefined, events: RoomEvent[]): Pointer | null {
		const [first] = events
			.filter((event) => event.content?.k === 'moved' && event.content.r === root && pointerIn(event) && this.#room.canSetUp(event.sender))
			.sort((a, b) => a.origin_server_ts - b.origin_server_ts || (a.event_id < b.event_id ? -1 : 1));
		return pointerIn(first);
	}

	/** Reads the data at `pointer`, or where it has gone since. */
	async #read(pointer: Pointer): Promise<void> {
		const been = new Set<string>();
		let events: RoomEvent[] | null;
		let crossed: RoomEvent[];
		for (;;) {
			const { root, prev } = pointer;
			been.add(root);
			[events, crossed] = await Promise.all([
				this.#all(pointer),
				prev ? this.#host.relations(prev, RELATION, undefined, OVERLAP).then((page) => page.events.reverse(), (): RoomEvent[] => []) : []
			]);
			// The root before has the say about where it went, then this one.
			const next = [this.#movedFrom(prev, crossed), this.#movedFrom(root, events ?? [])].find((to) => to && !been.has(to.root));
			if (!next) break;
			pointer = next;
		}

		const { root, prev, snap, sender } = pointer;
		const byId = new Map(events?.map((item) => [item.event_id, item]));
		const pieces = snap
			.map((id) => byId.get(id))
			.map((piece) => (piece?.sender === sender ? piece.content?.d : null))
			.filter((piece) => typeof piece === 'string');
		if (!events || !snap.length || pieces.length !== snap.length) {
			// The keys to it may still be on their way. What's here stays until then.
			if (this.status === 'ready') throw new Error("The data can't be read where it is now");
			this.status = 'locked';
			return;
		}
		// Trusted as it is: only someone who may change the room's state can have it count.
		const { state, seen }: { state: State; seen: string[] } = JSON.parse(pieces.join(''));

		const had = this.#log;
		this.#pointer = pointer;
		for (const old of [...been, prev]) if (old && old !== root) this.#left.add(old);
		this.#seen = new Set(seen);
		this.#log = [];
		this.#misfits = 0;
		let current = state;
		for (const event of [...crossed, ...events]) current = this.#applied(current, event);
		// What came a moment ago and the server doesn't give back yet, so nothing goes back a step.
		const known = had.findLastIndex((event) => this.#seen.has(event.event_id));
		if (known >= 0 || had[0]?.content?.r === root)
			for (const event of had.slice(known + 1)) if (Date.now() - event.origin_server_ts < FRESH) current = this.#applied(current, event);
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
		const unique = uniqueOf(event);
		if (this.#seen.has(id) || this.#seen.has(unique)) return state;
		this.#seen.add(id).add(unique);
		this.#log.push(event);
		let op: unknown;
		try {
			op = JSON.parse(content.d);
		} catch {
			return state;
		}
		const next = this.#step(state, op, { sender, id, ts: event.origin_server_ts ?? Date.now() });
		this.#misfits = next === state ? this.#misfits + 1 : 0;
		if (next === state && sender === this.me) this.#refused.add(unique);
		return next;
	}

	#take(event: RoomEvent) {
		if (this.status === 'ready') {
			const before = this.#misfits;
			this.#confirmed = this.#applied(this.#confirmed, event);
			// Maybe one before it never came.
			if (this.#misfits > before && event.sender !== this.me) this.#doubt();
			const to = this.#movedFrom(this.#pointer!.root, [event]) ?? this.#movedFrom(this.#pointer!.prev, [event]);
			if (to) this.#moved(to);
		}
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
		this.#moveIfDue();
		if (item.message && !this.#refused.has(`${this.me} ${item.unique}`)) this.say(item.message);
	}

	#related(k: 'op' | 'snap' | 'moved', root: string, more: Raw): Raw {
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

	/** Whether to move the data: a lot has changed since, or someone has joined who can't read it where it is. */
	#isDue() {
		if (this.status !== 'ready' || !this.#pointer || !this.#room.canSetUp(this.me)) return false;
		return this.#log.length >= MOVE_AFTER || this.#room.lastJoin() > this.#pointer.covers;
	}

	#moveIfDue() {
		if (this.#moving || !this.#isDue()) return;
		this.#moving = true;
		// At different times on different devices: the first one spares the others.
		setTimeout(async () => {
			try {
				if (!this.#early && !this.busy) await this.#holding(() => this.#move());
			} catch (error) {
				console.error('Moving the data failed', error);
				this.#doubt();
			}
			this.#moving = false;
		}, 1000 + Math.random() * 8000);
	}

	async #move() {
		// As the server has it: what's missing here would be gone for everyone.
		await this.#read(this.#pointer!);
		// Someone may have done it by now. And if the last changes don't fit, one before them can't be read here.
		if (this.#isDue() && this.#misfits < MISFITS) await this.#startRoot(this.#confirmed, this.#pointer);
	}

	async #startRoot(state: State, from: Pointer | null) {
		const seen = this.#log.slice(-OVERLAP).flatMap((event) => [event.event_id, uniqueOf(event)]);
		const root = await this.#host.send({ v: 1, k: 'root' });
		const text = JSON.stringify({ state, seen });
		const snap: string[] = [];
		for (let at = 0, end; at < text.length; at = end) {
			end = at + PIECE;
			// Not between the two halves of an emoji.
			if (/[\ud800-\udbff]/.test(text[end - 1])) end++;
			snap.push(await this.#host.send(this.#related('snap', root, { d: text.slice(at, end) })));
		}
		const joined = this.#room.lastJoin();
		const where = { root, snap, joined, ...(from && { prev: from.root }) };
		// Someone else's came first: theirs stands.
		let first: Pointer | null;
		if (from) {
			await this.#host.send(this.#related('moved', from.root, where));
			first = this.#movedFrom(from.root, (await this.#host.relations(from.root, RELATION, undefined, OVERLAP)).events);
		} else first = await this.#stated();
		if (first && first.root !== root) return this.#read(first);
		await this.#host.sendState({ v: 1, ...where });
		// Read back rather than assumed: changes may have come in meanwhile.
		await this.#read({ root, snap, prev: from?.root, sender: this.me, covers: Math.max(Date.now(), joined) });
	}
}
