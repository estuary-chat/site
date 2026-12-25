import { Chess } from 'chess.js';
import { newId } from '../lib/check.ts';
import { ANANYA, ME, players, type DemoScript } from '../lib/demo.ts';
import * as model from './model.ts';

/** A few moves in, and yours to go on. */
const OPENING = ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'g8f6'];

const script: DemoScript<model.State, model.Op> = {
	note: 'move at random',
	begin(play) {
		const id = newId();
		play(ME, { t: 'new', id, o: { side: 'white' } });
		play(ANANYA, { t: 'join', id });
		OPENING.forEach((m, n) => play(n % 2 ? ANANYA : ME, { t: 'act', id, n, m }));
	},
	reply: players(model, ({ d }): model.Move[] => new Chess(d.fen).moves({ verbose: true }).map(({ lan }) => ({ m: lan })))
};
export default script;
