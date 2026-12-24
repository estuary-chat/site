import { Chess } from 'chess.js';
import { must } from '../lib/check.js';
import { chance, matches } from '../lib/matches.js';

const DAY = 86_400_000;

const other = (match, user) => match.pl.find((player) => player !== user);
/** Whose turn: `side` is [white, black]. */
const turn = (match) => match.d.side[match.d.fen.split(' ')[1] === 'w' ? 0 : 1];
/** The position without its move counters, for "the same position three times". */
const position = (fen) => fen.split(' ').slice(0, 4).join(' ');

export const game = {
	min: 2,
	max: 2,
	lateAfter: 3 * DAY,
	options({ side = 'any' }) {
		must(['any', 'white', 'black'].includes(side));
		return { side };
	},
	start(match, { id }) {
		const [host, guest] = match.pl;
		const white = match.o.side === 'white' || (match.o.side === 'any' && chance(id, 2) === 0);
		const fen = new Chess().fen();
		return { side: white ? [host, guest] : [guest, host], fen, san: [], last: null, times: { [position(fen)]: 1 }, draw: null };
	},
	turn,
	act(match, op, { sender }) {
		const { d } = match;
		if (op.draw) {
			// Offered by one, agreed to by the other.
			if (d.draw && d.draw !== sender) match.res = { win: null, why: 'agreed' };
			else {
				must(!d.draw);
				d.draw = sender;
			}
			return;
		}
		must(turn(match) === sender);
		must(typeof op.m === 'string' && /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(op.m));
		const chess = new Chess(d.fen);
		const move = chess.move({ from: op.m.slice(0, 2), to: op.m.slice(2, 4), promotion: op.m[4] });
		d.fen = chess.fen();
		d.san.push(move.san);
		d.last = [move.from, move.to];
		// An offer stands until the other one moves.
		if (d.draw !== sender) d.draw = null;
		// A capture or a pawn's move can't be taken back: earlier positions won't come again.
		if (move.captured || move.piece === 'p') d.times = {};
		const key = position(d.fen);
		d.times[key] = (d.times[key] ?? 0) + 1;
		if (chess.isCheckmate()) match.res = { win: sender, why: 'mate' };
		else if (chess.isStalemate()) match.res = { win: null, why: 'stalemate' };
		else if (chess.isInsufficientMaterial()) match.res = { win: null, why: 'material' };
		else if (d.times[key] >= 3) match.res = { win: null, why: 'repetition' };
		else if (chess.isDrawByFiftyMoves()) match.res = { win: null, why: 'fifty' };
	},
	quit: (match, user) => (match.res = { win: other(match, user), why: 'quit' }),
	late: (match, user) => (match.res = { win: other(match, user), why: 'late' })
};

const table = matches(game);
export const { initial, reduce, isLate } = table;
