import { among, must } from '../lib/check.ts';
import { chance } from '../lib/chance.ts';
import { matches, type Game, type GameOp, type Games, type Result, type Started } from '../lib/matches.ts';

/* Snakes and Ladders for 2 to 6. A token's place is its square, 1 to 100; 0 before the first. */
const HOUR = 3_600_000;
export const LAST = 100;

export interface Options {
	/** Where the snakes and ladders are: as in the old board game, or somewhere new each game. */
	board: 'classic' | 'surprise';
	/** Whether the last square needs the exact number. */
	exact: boolean;
	/** Whether a six gives another turn. */
	again: boolean;
}
export interface Data {
	/** Snakes and ladders: from where to where. */
	jumps: [from: number, to: number][];
	/** Where each player is. */
	at: number[];
	turn: number;
	/** Who left. */
	out: number[];
	last: Last | null;
}
/** What happened last: `via` is where the die took them, `to` where they ended up. */
export interface Last {
	seat: number;
	die: number;
	from: number;
	via: number;
	to: number;
}
export type Move = { roll: true };
export type State = Games<Data, Options, Result>;
export type Op = GameOp<Options, Move>;
type Playing = Started<Data, Options, Result>;

const CLASSIC: Data['jumps'] = [
	[1, 38], [4, 14], [9, 31], [21, 42], [28, 84], [36, 44], [51, 67], [71, 91], [80, 100],
	[16, 6], [47, 26], [49, 11], [56, 53], [62, 19], [64, 60], [87, 24], [93, 73], [95, 75], [98, 78]
];
const EACH = 8;

/** Eight ladders and eight snakes, no two of which touch. */
export function surprise(seed: string) {
	const jumps: Data['jumps'] = [];
	const used = new Set([1, LAST]);
	for (let i = 0; jumps.length < 2 * EACH; i++) {
		const low = 2 + chance(`${seed} low ${i}`, 88);
		const high = low + 8 + chance(`${seed} high ${i}`, 45);
		if (high >= LAST || used.has(low) || used.has(high) || Math.ceil(low / 10) === Math.ceil(high / 10)) continue;
		used.add(low).add(high);
		jumps.push(jumps.length < EACH ? [low, high] : [high, low]);
	}
	return jumps;
}

function next(d: Data) {
	do d.turn = (d.turn + 1) % d.at.length;
	while (d.out.includes(d.turn));
}

export const game: Game<Data, Options> = {
	min: 2,
	max: 6,
	lateAfter: 12 * HOUR,
	options: ({ board = 'classic', exact = true, again = true }) => ({
		board: among(board, ['classic', 'surprise']),
		exact: among(exact, [true, false]),
		again: among(again, [true, false])
	}),
	start: (match, { id }) => ({
		jumps: match.o.board === 'classic' ? CLASSIC : surprise(id),
		at: match.pl.map(() => 0),
		turn: chance(id, match.pl.length),
		out: [],
		last: null
	}),
	turn: (match) => match.pl[match.d.turn],
	act(match: Playing, op, { sender, id }) {
		const { d, o } = match;
		must(match.pl[d.turn] === sender && op.roll && id);
		const die = chance(id, 6) + 1;
		const from = d.at[d.turn];
		const via = from + die <= LAST ? from + die : o.exact ? from : LAST;
		const to = (via !== from && d.jumps.find(([start]) => start === via)?.[1]) || via;
		d.last = { seat: d.turn, die, from, via, to };
		d.at[d.turn] = to;
		if (to === LAST) match.res = { win: sender };
		else if (die !== 6 || !o.again) next(d);
	},
	quit(match, user) {
		const { d } = match;
		const seat = match.pl.indexOf(user);
		must(!d.out.includes(seat));
		d.out.push(seat);
		const left = match.pl.filter((_, other) => !d.out.includes(other));
		if (left.length === 1) match.res = { win: left[0], why: 'quit' };
		else if (d.turn === seat) next(d);
	},
	late: (match) => next(match.d)
};

const table = matches(game);
export const { initial, reduce, isLate, hasRoom } = table;
