import { must, whole } from '../lib/check.js';
import { chance, matches } from '../lib/matches.js';

/*
 * Ludo for 2 to 6: a board with 4 arms, or 6 for 5 or 6 players. Each arm has 13 squares of the
 * track, so it's 52 or 78 squares around.
 *
 * A token's place is how far it has gone: -1 in the yard, 0 on its start square, up to `lap` on
 * the track, then five squares of its own column, then home.
 */
const HOUR = 3_600_000;
export const PER_ARM = 13;
export const TOKENS = 4;

export const lapOf = (arms) => PER_ARM * arms - 2;
export const homeOf = (arms) => lapOf(arms) + 6;
/** The track square (0 is where arm 0 begins) of a token of the player at `arm`; null off the track. */
export const squareOf = (arms, arm, place) =>
	place < 0 || place > lapOf(arms) ? null : (arm * PER_ARM + 8 + place) % (PER_ARM * arms);
/** Safe squares: every start, and the star eight squares on. */
export const isSafe = (square) => [3, 8].includes(square % PER_ARM);

/** Which arms the players sit at: opposite each other when there are two. */
const seats = (players) => (players === 2 ? [0, 2] : Array.from({ length: players }, (_, i) => i));

const inGame = (d, seat) => !d.out.includes(seat) && !d.rank.includes(seat);

/** The tokens that can go `die` squares, one for each place (those together are alike). */
export function movable(d, seat, die) {
	const places = d.tok[seat];
	return places
		.map((place, token) => token)
		.filter((token) => (places[token] < 0 ? die === 6 : places[token] + die <= homeOf(d.arms)) && places.indexOf(places[token]) === token);
}

function next(d) {
	d.die = null;
	d.six = 0;
	do d.turn = (d.turn + 1) % d.tok.length;
	while (!inGame(d, d.turn));
}

/** Ends the game when one player is left. */
function settle(match) {
	const { d } = match;
	const left = d.tok.map((_, seat) => seat).filter((seat) => inGame(d, seat));
	if (left.length > 1) return false;
	const order = [...d.rank, ...left].map((seat) => match.pl[seat]);
	match.res = { win: order[0], order };
	return true;
}

function go(match, token) {
	const { d } = match;
	const seat = d.turn;
	const from = d.tok[seat][token];
	const to = from < 0 ? 0 : from + d.die;
	d.tok[seat][token] = to;
	Object.assign(d.last, { token, from, to, hit: [] });
	const square = squareOf(d.arms, d.seat[seat], to);
	if (square !== null && !isSafe(square)) {
		d.tok.forEach((places, victim) => {
			if (victim === seat || d.out.includes(victim)) return;
			places.forEach((place, i) => {
				if (squareOf(d.arms, d.seat[victim], place) !== square) return;
				places[i] = -1;
				d.last.hit.push([victim, i]);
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
	if (d.die === 6 || d.last.hit.length || home) d.die = null;
	else next(d);
}

export const game = {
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
			d.die = chance(id, 6) + 1;
			d.six = d.die === 6 ? d.six + 1 : 0;
			d.last = { seat: d.turn, die: d.die, token: null, hit: [] };
			// A third six in a row loses the turn; so does having nothing to move.
			const tokens = d.six === 3 ? [] : movable(d, d.turn, d.die);
			if (tokens.length === 0) next(d);
			// Nothing to choose: moved at once, sparing an event.
			else if (tokens.length === 1) go(match, tokens[0]);
			return;
		}
		must(d.die !== null);
		const token = whole(op.token, 0, TOKENS - 1);
		must(movable(d, d.turn, d.die).includes(token));
		d.last = { seat: d.turn, die: d.die };
		go(match, token);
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
export const { initial, reduce, isLate } = table;
