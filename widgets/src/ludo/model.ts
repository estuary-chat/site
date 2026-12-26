import { must, whole } from '../lib/check.ts';
import { chance } from '../lib/chance.ts';
import { matches, type Game, type GameOp, type Games, type Result, type Started } from '../lib/matches.ts';

/*
 * Ludo for 2 to 6: a board with 4 arms, or 6 for 5 or 6 players. Each arm has 13 squares of the
 * track, so it's 52 or 78 squares around.
 *
 * A token's place is how far it has gone: -1 in the yard, 0 on its start square, up to `lap` on
 * the track, then five squares of its own column, then home.
 */
const HOUR = 3_600_000;

/** Players are "seats" here: their place in the match's `pl`. */
export interface Data {
	arms: number;
	/** The arm each player sits at. */
	seat: number[];
	/** Where each player's tokens are. */
	tok: number[][];
	turn: number;
	/** What was rolled and not moved yet. */
	die: number | null;
	/** Sixes in a row. */
	six: number;
	/** Who's done, in order. */
	rank: number[];
	/** Who left. */
	out: number[];
	last: Last | null;
}
/** What happened last: a roll, which token went where, and whose tokens it sent back. */
interface Last {
	seat: number;
	die: number;
	token: number | null;
	from?: number;
	to?: number;
	hit: [seat: number, token: number][];
}
/** `order`: the players, best first. */
export type Outcome = Result & { order: string[] };
export type Options = Record<string, never>;
export type Move = { roll: true } | { token: number };
export type State = Games<Data, Options, Outcome>;
export type Op = GameOp<Options, Move>;
type Playing = Started<Data, Options, Outcome>;

export const PER_ARM = 13;
export const TOKENS = 4;

export const lapOf = (arms: number) => PER_ARM * arms - 2;
export const homeOf = (arms: number) => lapOf(arms) + 6;
/** The track square (0 is where arm 0 begins) of a token of the player at `arm`; null off the track. */
export const squareOf = (arms: number, arm: number, place: number) =>
	place < 0 || place > lapOf(arms) ? null : (arm * PER_ARM + 8 + place) % (PER_ARM * arms);
/** Safe squares: every start, and the star eight squares on. */
export const isSafe = (square: number) => [3, 8].includes(square % PER_ARM);

/** Which arms the players sit at: opposite each other when there are two. */
const seats = (players: number) => (players === 2 ? [0, 2] : Array.from({ length: players }, (_, i) => i));

const inGame = (d: Data, seat: number) => !d.out.includes(seat) && !d.rank.includes(seat);

/** The tokens that can go `die` squares, one for each place (those together are alike). */
export function movable(d: Data, seat: number, die: number) {
	const places = d.tok[seat];
	return places
		.map((place, token) => token)
		.filter((token) => (places[token] < 0 ? die === 6 : places[token] + die <= homeOf(d.arms)) && places.indexOf(places[token]) === token);
}

function next(d: Data) {
	d.die = null;
	d.six = 0;
	do d.turn = (d.turn + 1) % d.tok.length;
	while (!inGame(d, d.turn));
}

/** Ends the game when one player is left. */
function settle(match: Playing) {
	const { d } = match;
	const left = d.tok.map((_, seat) => seat).filter((seat) => inGame(d, seat));
	if (left.length > 1) return false;
	const order = [...d.rank, ...left].map((seat) => match.pl[seat]);
	match.res = { win: order[0], order };
	return true;
}

/** Moves a token of whoever's turn it is by `die`. */
function go(match: Playing, token: number, die: number) {
	const { d } = match;
	const seat = d.turn;
	const from = d.tok[seat][token];
	const to = from < 0 ? 0 : from + die;
	d.tok[seat][token] = to;
	const hit: Last['hit'] = [];
	d.last = { seat, die, token, from, to, hit };
	const square = squareOf(d.arms, d.seat[seat], to);
	if (square !== null && !isSafe(square)) {
		d.tok.forEach((places, victim) => {
			if (victim === seat || d.out.includes(victim)) return;
			places.forEach((place, i) => {
				if (squareOf(d.arms, d.seat[victim], place) !== square) return;
				places[i] = -1;
				hit.push([victim, i]);
			});
		});
	}
	const home = to === homeOf(d.arms);
	if (home && d.tok[seat].every((place) => place === to)) {
		d.rank.push(seat);
		if (!settle(match)) next(d);
		return;
	}
	// Another turn for a six, a capture or a token home.
	if (die === 6 || hit.length || home) d.die = null;
	else next(d);
}

export const game: Game<Data, Options, Outcome> = {
	min: 2,
	max: 6,
	lateAfter: 12 * HOUR,
	options: () => ({}),
	start(match, { id }) {
		const players = match.pl.length;
		return {
			arms: players > 4 ? 6 : 4,
			seat: seats(players),
			tok: Array.from({ length: players }, () => Array(TOKENS).fill(-1)),
			turn: chance(id, players),
			die: null,
			six: 0,
			rank: [],
			out: [],
			last: null
		};
	},
	turn: (match) => match.pl[match.d.turn],
	act(match, op, { sender, id }) {
		const { d } = match;
		must(match.pl[d.turn] === sender);
		if (op.roll) {
			must(d.die === null && id);
			const die = chance(id, 6) + 1;
			d.die = die;
			d.six = die === 6 ? d.six + 1 : 0;
			d.last = { seat: d.turn, die, token: null, hit: [] };
			// A third six in a row loses the turn; so does having nothing to move.
			const tokens = d.six === 3 ? [] : movable(d, d.turn, die);
			if (tokens.length === 0) next(d);
			// Nothing to choose: moved at once, sparing an event.
			else if (tokens.length === 1) go(match, tokens[0], die);
			return;
		}
		must(d.die !== null);
		const token = whole(op.token, 0, TOKENS - 1);
		must(movable(d, d.turn, d.die).includes(token));
		go(match, token, d.die);
	},
	quit(match, user) {
		const { d } = match;
		const seat = match.pl.indexOf(user);
		must(inGame(d, seat));
		d.out.push(seat);
		d.tok[seat] = Array(TOKENS).fill(-1);
		if (!settle(match) && d.turn === seat) next(d);
	},
	late: (match) => next(match.d)
};

const table = matches(game);
export const { initial, reduce, isLate, hasRoom } = table;
