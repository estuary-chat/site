import { Chess } from 'chess.js';
import { among, must } from '../lib/check.ts';
import { chance } from '../lib/chance.ts';
import { matches, type Game, type GameOp, type Games, type Result, type Started } from '../lib/matches.ts';

const DAY = 86_400_000;

/** The options: which side whoever opens it plays. */
export interface Options {
	side: 'any' | 'white' | 'black';
}
/** The game so far. */
export interface Data {
	/** Who plays white and who black. */
	side: string[];
	fen: string;
	san: string[];
	/** The last move's squares. */
	last: string[] | null;
	/** How often each position has come up. */
	times: Record<string, number>;
	/** Who offers a draw. */
	draw: string | null;
}
/** `m`: from, to and what a pawn becomes, as in "e7e8q". */
export type Move = { m: string } | { draw: true };
export type State = Games<Data, Options, Result>;
export type Op = GameOp<Options, Move>;
type Playing = Started<Data, Options, Result>;

const other = (match: Playing, user: string) => match.pl.find((player) => player !== user) ?? null;
const turn = (match: Playing) => match.d.side[match.d.fen.split(' ')[1] === 'w' ? 0 : 1];
/** The position without its move counters, for "the same position three times". */
const position = (fen: string) => fen.split(' ').slice(0, 4).join(' ');

export const game: Game<Data, Options> = {
	min: 2,
	max: 2,
	lateAfter: 3 * DAY,
	options: ({ side = 'any' }) => ({ side: among(side, ['any', 'white', 'black']) }),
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
	quit: (match, user) => void (match.res = { win: other(match, user), why: 'quit' }),
	late: (match, user) => void (match.res = { win: other(match, user), why: 'late' })
};

const table = matches(game);
export const { initial, reduce, isLate, hasRoom } = table;
