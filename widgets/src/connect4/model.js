import { must, whole } from '../lib/check.js';
import { chance, matches } from '../lib/matches.js';

export const COLUMNS = 7;
export const ROWS = 6;
const DAY = 86_400_000;

/** The four (or more) in a row through `cell`, or null. Cells count from the bottom left. */
function line(board, cell) {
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

const other = (match, user) => match.pl.find((player) => player !== user);
const turn = (match) => match.d.order[match.d.moves % 2];

export const game = {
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
	quit: (match, user) => (match.res = { win: other(match, user), why: 'quit' }),
	late: (match, user) => (match.res = { win: other(match, user), why: 'late' })
};

const table = matches(game);
export const { initial, reduce, isLate } = table;
