import { id, isRaw, must } from './check.ts';
import type { Meta, Model, Raw } from './types.ts';

/*
 * What the games share: a table of matches people open, join and play, several at a time.
 *
 * A move carries the number of the turn it's for, so one that comes twice, late, or as a second
 * try at an old turn is ignored. Every client works the game out from the same moves and refuses
 * those against the rules, so a changed client can't cheat the others.
 */
const MAX_GOING = 20;
export const MAX_EACH = 3;
const MAX_DONE = 10;

/** How a match ended: who won (null: a draw) and why. */
export interface Result {
	win: string | null;
	why?: 'mate' | 'quit' | 'late' | 'agreed' | 'stalemate' | 'material' | 'repetition' | 'fifty' | 'full';
}

interface Table<O, R> {
	id: string;
	/** Who opened it. */
	by: string;
	/** The players. */
	pl: string[];
	/** The options it was opened with. */
	o: O;
	/** With hidden cards: what each player promised on joining (`Game.promise`). */
	k?: Record<string, string>;
	/** The number of the turn. */
	n: number;
	/** When something last happened. */
	last: number;
	res: R | null;
}
/** Waiting for players. */
export interface Open<O, R> extends Table<O, R> {
	st: 'open';
	d: null;
}
/** Being played, or over. `d` is the game's own data. */
export interface Started<D, O, R> extends Table<O, R> {
	st: 'on' | 'done';
	d: D;
}
export type Match<D, O, R> = Open<O, R> | Started<D, O, R>;

export interface Games<D, O, R> {
	games: Match<D, O, R>[];
}

/** What can be done in a game; `A` is a move. */
export type GameOp<O, A> =
	| { t: 'new'; id: string; o?: Partial<O>; k?: string }
	| { t: 'join'; id: string; k?: string }
	| { t: 'leave' | 'start' | 'del' | 'quit'; id: string }
	| { t: 'late'; id: string; n: number }
	| ({ t: 'act'; id: string; n: number } & A)
	/** What a player's app does outside their turn, such as handing over the key to a card. */
	| ({ t: 'also'; id: string } & A);

/** What a board needs: making a move, whether the user plays, and whether it's their turn. */
export interface Seat<A> {
	act(move: A): void;
	also(move: A): void;
	mine: boolean;
	turn: boolean;
}

/** A game's rules. `act` and the rest change the match in place, or throw; setting `res` ends it. */
export interface Game<D, O, R extends Result = Result> {
	/** Players. */
	min: number;
	max: number;
	/** How long a player may take (ms) before the others can go on without them. */
	lateAfter: number | ((match: Started<D, O, R>) => number);
	/** Checks what a player promises on joining: a hash of the secret their cards follow from. */
	promise?(value: unknown): string;
	/** The options, checked. */
	options(raw: Raw): O;
	start(match: Open<O, R>, meta: Meta & { id: string }): D;
	/** Whose turn it is, or who the others are waiting for. */
	turn(match: Started<D, O, R>): string;
	act(match: Started<D, O, R>, op: Raw, meta: Meta): void;
	also?(match: Started<D, O, R>, op: Raw, meta: Meta): void;
	quit(match: Started<D, O, R>, user: string): void;
	/** Someone hasn't played for `lateAfter`, and the others go on. */
	late(match: Started<D, O, R>, user: string): void;
}

export interface GameModel<D, O, R extends Result = Result> extends Model<Games<D, O, R>> {
	game: Game<D, O, R>;
	isLate(match: Match<D, O, R>, now: number): boolean;
	/** Whether someone may open another: there can be only so many going. */
	hasRoom(state: Games<D, O, R>, user: string): boolean;
}

export function matches<D, O, R extends Result = Result>(game: Game<D, O, R>): GameModel<D, O, R> {
	const finish = (state: Games<D, O, R>, match: Started<D, O, R>) => {
		if (!match.res) return;
		match.st = 'done';
		const done = state.games.filter((other) => other.st === 'done').sort((a, b) => b.last - a.last);
		done.slice(MAX_DONE).forEach((old) => state.games.splice(state.games.indexOf(old), 1));
	};
	const start = (match: Open<O, R>, meta: Meta) => {
		// The die or colours come from the event's ID, known once it's sent.
		const { id } = meta;
		must(id);
		Object.assign(match, { st: 'on', d: game.start(match, { ...meta, id }) });
	};
	const patience = (match: Started<D, O, R>) => (typeof game.lateAfter === 'number' ? game.lateAfter : game.lateAfter(match));
	const promised = (match: Match<D, O, R>, user: string, value: unknown) => {
		if (game.promise) (match.k ??= {})[user] = game.promise(value);
	};
	const hasRoom = (state: Games<D, O, R>, user: string) => {
		const going = state.games.filter((match) => match.st !== 'done');
		return going.length < MAX_GOING && going.filter((match) => match.by === user).length < MAX_EACH;
	};
	/** After a turn, however it went. */
	const turned = (state: Games<D, O, R>, match: Started<D, O, R>, ts: number) => {
		match.n++;
		match.last = ts;
		finish(state, match);
	};

	return {
		game,
		initial: () => ({ games: [] }),
		hasRoom,
		isLate: (match, now) => match.st === 'on' && now - match.last > patience(match),
		reduce(state, op, meta) {
			const { sender, ts, moderator } = meta;
			if (op.t === 'new') {
				must(hasRoom(state, sender));
				must(!state.games.some((match) => match.id === op.id));
				const opened: Open<O, R> = { id: id(op.id), by: sender, st: 'open', pl: [sender], o: game.options(isRaw(op.o) ? op.o : {}), n: 0, last: ts, res: null, d: null };
				promised(opened, sender, op.k);
				state.games.unshift(opened);
				return;
			}
			const match = state.games.find((other) => other.id === op.id);
			must(match);
			const plays = match.pl.includes(sender);
			switch (op.t) {
				case 'join':
					must(match.st === 'open' && !plays && match.pl.length < game.max);
					promised(match, sender, op.k);
					match.pl.push(sender);
					match.last = ts;
					if (match.pl.length === game.max && game.min === game.max) start(match, meta);
					break;
				case 'leave':
					must(match.st === 'open' && plays && sender !== match.by);
					match.pl = match.pl.filter((user) => user !== sender);
					break;
				case 'start':
					must(match.st === 'open' && sender === match.by && match.pl.length >= game.min);
					start(match, meta);
					match.last = ts;
					break;
				case 'del':
					must((match.st === 'open' && sender === match.by) || moderator);
					state.games.splice(state.games.indexOf(match), 1);
					break;
				case 'act':
					must(match.st === 'on' && plays && op.n === match.n);
					game.act(match, op, meta);
					turned(state, match, ts);
					break;
				case 'also':
					must(match.st === 'on' && plays && game.also);
					game.also(match, op, meta);
					match.last = ts;
					finish(state, match);
					break;
				case 'quit':
					must(match.st === 'on' && plays);
					game.quit(match, sender);
					turned(state, match, ts);
					break;
				case 'late': {
					must(match.st === 'on' && plays && op.n === match.n);
					const user = game.turn(match);
					must(user !== sender && ts - match.last > patience(match));
					game.late(match, user);
					turned(state, match, ts);
					break;
				}
				default:
					must(false);
			}
		}
	};
}
