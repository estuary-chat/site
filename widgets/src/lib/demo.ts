/*
 * Trying a widget in the browser (`?try`): a room that's only in this page, with a few people who
 * aren't real. It has the shape of `connect()` in host.ts, so the widget and its store run just as
 * they do in a client.
 */
import { isRaw, must, newId } from './check.ts';
import type { GameModel, GameOp, Games, Result, Started } from './matches.ts';
import type { Host, Message, Model, Raw, RoomEvent } from './types.ts';

export const ME = '@you:example.org';
export const ANANYA = '@ananya:example.org';
export const KABIR = '@kabir:example.org';
export const ZOYA = '@zoya:example.org';
const NAMES: Record<string, string> = { [ME]: 'You', [ANANYA]: 'Ananya', [KABIR]: 'Kabir', [ZOYA]: 'Zoya' };
const RELATION = 'chat.estuary.widget';

export const HOUR = 3_600_000;
export const DAY = 24 * HOUR;
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
export const oneOf = <T>(list: T[]) => list[Math.floor(Math.random() * list.length)];

/** A widget's pretend room (demo.ts in its folder). */
export interface DemoScript<State, Op> {
	/** Something to add to "The others aren't real". */
	note?: string;
	/** What's there already: `play` makes a change, `ago` ms back, and gives the data after it. */
	begin?(play: (user: string, op: Op, ago?: number) => State): void;
	/** What someone else does next, if anything. */
	reply?(state: State): [user: string, op: Op] | undefined;
}

export interface DemoHost extends Host {
	/** Hears what would be posted in the chat. */
	onSaid(listener: (message: Message) => void): void;
}

export function demoHost<State, Op extends object>({ begin, reply }: DemoScript<State, Op>, model: Model<State>, type: string): DemoHost {
	const events: RoomEvent[] = [];
	const onEvent: ((event: RoomEvent) => void)[] = [];
	const onState: ((event: RoomEvent) => void)[] = [];
	const onSaid: ((message: Message) => void)[] = [];
	const stateEvent = (kind: string, key: string, content: Raw, sender = ME): RoomEvent => ({ type: kind, event_id: `$${newId()}`, state_key: key, sender, content, origin_server_ts: 0 });
	const state = [
		...Object.entries(NAMES).map(([user, displayname]) => stateEvent('m.room.member', user, { membership: 'join', displayname }, user)),
		stateEvent('m.room.power_levels', '', { users: { [ME]: 100 } }),
		stateEvent('m.room.create', '', { room_version: '11' })
	];
	const add = (sender: string, content: Raw, ts = Date.now()) => {
		const event: RoomEvent = { type, event_id: `$${newId()}${newId()}`, sender, content, origin_server_ts: ts };
		events.push(event);
		return event;
	};
	const related = (k: 'op' | 'snap', root: string, more: Raw) => ({ v: 1, k, r: root, ...more, 'm.relates_to': { rel_type: RELATION, event_id: root } });
	// What the widget's data is by now, for the others to act on.
	let data = model.initial();
	const take = (event: RoomEvent) => {
		if (event.content?.k !== 'op') return;
		const next = structuredClone(data);
		try {
			const op: unknown = JSON.parse(String(event.content.d));
			must(isRaw(op));
			model.reduce(next, op, { sender: event.sender, id: event.event_id, ts: event.origin_server_ts, moderator: event.sender === ME });
			data = next;
		} catch {}
	};
	const change = (user: string, op: Op, ts?: number) => {
		const event = add(user, related('op', root, { u: newId(), d: JSON.stringify(op) }), ts);
		take(event);
		return event;
	};

	let answering = false;
	async function answer() {
		const first = answering ? undefined : reply?.(data);
		if (!first) return;
		answering = true;
		// What their app does by itself takes no thinking.
		const byItself = 't' in first[1] && first[1].t === 'also';
		await pause(byItself ? 30 : 700 + Math.random() * 600);
		answering = false;
		// Asked again: things may have changed meanwhile.
		const next = byItself ? first : reply?.(data);
		if (!next) return;
		const event = change(...next);
		onEvent.forEach((listener) => listener(event));
		answer();
	}

	let root = add(ME, { v: 1, k: 'root' }, 0).event_id;
	const snap = add(ME, related('snap', root, { d: JSON.stringify({ state: data, seen: [] }) }), 0).event_id;
	const pointer = stateEvent(type, 'demo', { v: 1, root, snap: [snap] });
	state.push(pointer);
	begin?.((user, op, ago = HOUR) => {
		change(user, op, Date.now() - ago);
		return data;
	});
	answer();

	return {
		me: ME,
		widgetId: 'demo',
		canSay: () => true,
		async say(message) {
			await pause(150);
			onSaid.forEach((listener) => listener(message));
		},
		async send(content) {
			await pause(150);
			const event = add(ME, content);
			take(event);
			onEvent.forEach((listener) => listener(event));
			answer();
			return event.event_id;
		},
		async sendState(content) {
			Object.assign(pointer, { content, origin_server_ts: Date.now() });
			root = String(content.root);
			onState.forEach((listener) => listener(pointer));
		},
		async relations(eventId, relation, from = '0', limit = 100) {
			const all = events.filter((event) => event.content?.r === eventId).reverse();
			const end = Number(from) + limit;
			return { events: all.slice(Number(from), end), next: end < all.length ? String(end) : undefined };
		},
		state: async (kind, key) => state.filter((event) => event.type === kind && (key === undefined || event.state_key === key)),
		onEvent: (listener) => void onEvent.push(listener),
		onState: (listener) => void onState.push(listener),
		onSaid: (listener) => void onSaid.push(listener),
		onTheme() {}
	};
}

/** What the others do in a game: join the ones you open, up to `most` players, and make any move there is. */
export const players =
	<D, O, R extends Result, A extends object>(model: GameModel<D, O, R>, moves: (match: Started<D, O, R>) => A[], most = 2) =>
	(state: Games<D, O, R>): [string, GameOp<O, A>] | undefined => {
		for (const match of state.games) {
			if (match.st === 'open') {
				const user = [ANANYA, KABIR, ZOYA].find((other) => !match.pl.includes(other));
				if (user && match.by === ME && match.pl.length < most) return [user, { t: 'join', id: match.id }];
			} else if (match.st === 'on') {
				const user = model.game.turn(match);
				if (user !== ME) return [user, { t: 'act', id: match.id, n: match.n, ...oneOf(moves(match)) }];
			}
		}
		return undefined;
	};
