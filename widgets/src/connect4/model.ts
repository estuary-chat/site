import { must, whole } from '../lib/check.ts';
import { chance } from '../lib/chance.ts';
import { matches, type Game, type GameOp, type Games, type Result, type Started } from '../lib/matches.ts';

export const COLUMNS = 7;
export const ROWS = 6;
const DAY = 86_400_000;

export interface Data {
	/** The players, whoever begins first. */
	order: string[];
	/** Whose disc is in each cell (a place in `order`), from the bottom left. */
	board: (number | null)[];
	moves: number;
	last: number | null;
}
/** `line`: the cells that won. */
export type Outcome = Result & { line?: number[] };
export type Options = Record<string, never>;
/** The column. */
export interface Move {
	c: number;
}
export type State = Games<Data, Options, Outcome>;
export type Op = GameOp<Options, Move>;
type Playing = Started<Data, Options, Outcome>;

/** The four (or more) in a row through `cell`, or null. Cells count from the bottom left. */
function line(board: Data['board'], cell: number) {
	const column = cell % COLUMNS;
	const row = Math.floor(cell / COLUMNS);
	for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [1, -1]]) {
		const cells = [cell];
		for (const sign of [1, -1]) {
			for (let step = 1; ; step++) {
				const x = column + sign * step * dx;
				const y = row + sign * step * dy;
				if (x < 0 || x >= COLUMNS || y < 0 || y >= ROWS || board[y * COLUMNS + x] !== board[cell]) break;
				cells.push(y * COLUMNS + x);
			}
		}
		if (cells.length >= 4) return cells;
	}
	return null;
}

const other = (match: Playing, user: string) => match.pl.find((player) => player !== user) ?? null;
const turn = (match: Playing) => match.d.order[match.d.moves % 2];

export const game: Game<Data, Options, Outcome> = {
	min: 2,
	max: 2,
	lateAfter: 3 * DAY,
	options: () => ({}),
	start: (match, { id }) => ({
		// Who begins: by chance.
		order: chance(id, 2) ? match.pl : match.pl.toReversed(),
		board: Array(COLUMNS * ROWS).fill(null),
		moves: 0,
		last: null
	}),
	turn,
	act(match, op, { sender }) {
		must(turn(match) === sender);
		const column = whole(op.c, 0, COLUMNS - 1);
		const { board } = match.d;
		let cell = column;
		while (cell < board.length && board[cell] !== null) cell += COLUMNS;
		must(cell < board.length);
		board[cell] = match.d.moves % 2;
		match.d.last = cell;
		match.d.moves++;
		const won = line(board, cell);
		if (won) match.res = { win: sender, line: won };
		else if (match.d.moves === board.length) match.res = { win: null, why: 'full' };
	},
	quit: (match, user) => void (match.res = { win: other(match, user), why: 'quit' }),
	late: (match, user) => void (match.res = { win: other(match, user), why: 'late' })
};

const table = matches(game);
export const { initial, reduce, isLate, hasRoom } = table;
