import { among, id, isRaw, listOf, must, whole } from '../lib/check.ts';
import { chance, draw } from '../lib/chance.ts';
import type { Meta, Raw } from '../lib/types.ts';

/*
 * Tambola (Housie), one game at a time. A ticket follows from the ID the server gave the player's
 * joining, and each number called from the ID of the call, so nobody can choose either, and
 * everyone's device can check who has won.
 */
export const PRIZES = {
	five: 'Early five',
	top: 'Top line',
	middle: 'Middle line',
	bottom: 'Bottom line',
	corners: 'Four corners',
	full: 'Full house',
	second: 'Second full house'
};
export type Prize = keyof typeof PRIZES;
const ALL = ['five', 'top', 'middle', 'bottom', 'corners', 'full', 'second'] as const satisfies Prize[];

export const NUMBERS = 90;
const MAX_PLAYERS = 100;
const MAX_DONE = 5;
/** Between two calls, at least (ms). */
const PACE = 1500;
/** After this long without a number, anyone playing may call the next. */
export const AWAY = 5 * 60_000;
/** The same for a game that's open and hasn't begun, as people may still be coming. */
export const UNBEGUN = 30 * 60_000;

export interface Options {
	prizes: Prize[];
	/** How many tickets each player has. */
	each: number;
	/** Who calls the numbers. */
	caller: 'host' | 'anyone';
}
export interface Player {
	user: string;
	/** What their tickets follow from. */
	seed: string;
}
export interface Game {
	id: string;
	/** The host. */
	by: string;
	st: 'open' | 'on' | 'done';
	o: Options;
	pl: Player[];
	called: number[];
	/** When something was last called, or the game opened. */
	last: number;
	/** Who won what, and how many numbers had been called. */
	won: Partial<Record<Prize, { at: number; users: string[] }>>;
}
export interface State {
	games: Game[];
}
export type Op =
	| { t: 'new'; id: string; o: Partial<Options> }
	| { t: 'join' | 'leave' | 'del'; id: string }
	/** `n`: how many were called before. */
	| { t: 'call'; id: string; n: number }
	| { t: 'claim'; id: string; p: Prize };

export const initial = (): State => ({ games: [] });

/** Three rows of nine: five numbers in each row, and in each column its own tens. */
export type Ticket = (number | null)[][];
export function ticket(seed: string): Ticket {
	for (let attempt = 0; ; attempt++) {
		const pick = (what: string, sides: number) => chance(`${seed} ${attempt} ${what}`, sides);
		// Every column has a number, and six have one or two more.
		const counts = Array<number>(9).fill(1);
		for (let i = 0, more = 6; more > 0; i++) {
			const column = pick(`more ${i}`, 9);
			if (counts[column] === 3) continue;
			counts[column]++;
			more--;
		}
		const rows: Ticket = Array.from({ length: 3 }, () => Array<number | null>(9).fill(null));
		counts.forEach((count, column) => {
			const row = pick(`row ${column}`, 3);
			const places = [0, 1, 2].filter((other) => count === 3 || (count === 1) === (other === row));
			const [low, size] = column === 0 ? [1, 9] : column === 8 ? [80, 11] : [column * 10, 10];
			const numbers = draw(`${seed} ${attempt} ${column}`, size, count).sort((a, b) => a - b);
			places.forEach((place, i) => (rows[place][column] = low + numbers[i]));
		});
		if (rows.every((row) => numbersIn(row).length === 5)) return rows;
	}
}
export const ticketsOf = ({ seed }: Player, each: number) => Array.from({ length: each }, (_, i) => ticket(`${seed} ${i}`));
const numbersIn = (row: (number | null)[]) => row.filter((number) => number !== null);

/** Whether `ticket` has what `prize` takes, going by the numbers `called`. */
export function has(ticket: Ticket, prize: Prize, called: number[]) {
	const rows = ticket.map(numbersIn);
	const need: Record<Prize, number[]> = {
		five: [],
		top: rows[0],
		middle: rows[1],
		bottom: rows[2],
		corners: [rows[0][0], rows[0][4], rows[2][0], rows[2][4]],
		full: rows.flat(),
		second: rows.flat()
	};
	if (prize === 'five') return rows.flat().filter((number) => called.includes(number)).length >= 5;
	return need[prize].every((number) => called.includes(number));
}

/** Whether a prize can still be claimed: until the number after the one it was won on. */
export function isOpen(game: Game, prize: Prize) {
	const won = game.won[prize];
	if (prize === 'second' && !(game.won.full && game.won.full.at < game.called.length)) return false;
	return game.o.prizes.includes(prize) && (!won || won.at === game.called.length);
}
export const mayClaim = (game: Game, prize: Prize, player: Player) =>
	game.st !== 'open' &&
	isOpen(game, prize) &&
	!game.won[prize]?.users.includes(player.user) &&
	!(prize === 'second' && game.won.full?.users.includes(player.user)) &&
	ticketsOf(player, game.o.each).some((each) => has(each, prize, game.called));

export const mayCall = (game: Game, user: string, now: number) =>
	game.st !== 'done' &&
	game.pl.length > 1 &&
	game.pl.some((player) => player.user === user) &&
	(game.by === user || game.o.caller === 'anyone' || now - game.last > (game.st === 'open' ? UNBEGUN : AWAY));

function options(raw: unknown): Options {
	const { prizes = ALL.slice(0, 6), each = 1, caller = 'host' } = isRaw(raw) ? raw : {};
	const chosen = listOf(prizes, 1, ALL.length, (prize) => among(prize, ALL));
	must(!chosen.includes('second') || chosen.includes('full'));
	return { prizes: ALL.filter((prize) => chosen.includes(prize)), each: whole(each, 1, 3), caller: among(caller, ['host', 'anyone']) };
}

export function reduce(state: State, op: Raw, { sender, id: event, ts, moderator }: Meta) {
	if (op.t === 'new') {
		must(event && state.games.every((game) => game.st === 'done' && game.id !== op.id));
		state.games.unshift({ id: id(op.id), by: sender, st: 'open', o: options(op.o), pl: [{ user: sender, seed: event }], called: [], last: ts, won: {} });
		state.games.length = Math.min(state.games.length, MAX_DONE + 1);
		return;
	}
	const game = state.games.find((other) => other.id === op.id);
	must(game);
	const player = game.pl.find((other) => other.user === sender);
	switch (op.t) {
		case 'join':
			must(event && game.st === 'open' && !player && game.pl.length < MAX_PLAYERS);
			game.pl.push({ user: sender, seed: event });
			break;
		case 'leave':
			must(game.st === 'open' && player && sender !== game.by);
			game.pl.splice(game.pl.indexOf(player), 1);
			break;
		case 'del':
			must(sender === game.by || moderator);
			state.games.splice(state.games.indexOf(game), 1);
			break;
		case 'call': {
			must(event && op.n === game.called.length && mayCall(game, sender, ts));
			must(game.called.length === 0 || ts - game.last >= PACE);
			const left = Array.from({ length: NUMBERS }, (_, i) => i + 1).filter((number) => !game.called.includes(number));
			game.called.push(left[chance(event, left.length)]);
			game.st = left.length === 1 ? 'done' : 'on';
			game.last = ts;
			break;
		}
		case 'claim': {
			const prize = among(op.p, ALL);
			must(player && mayClaim(game, prize, player));
			(game.won[prize] ??= { at: game.called.length, users: [] }).users.push(sender);
			if (game.o.prizes.every((each) => game.won[each])) game.st = 'done';
			break;
		}
		default:
			must(false);
	}
}
