import { newId } from '../lib/check.ts';
import { ANANYA, ME, oneOf, players, type DemoScript } from '../lib/demo.ts';
import type { Started } from '../lib/matches.ts';
import * as model from './model.ts';

const open = ({ d }: Started<model.Data, model.Options, model.Outcome>): model.Move[] =>
	Array.from({ length: model.COLUMNS }, (_, c) => ({ c })).filter(({ c }) => d.board[c + model.COLUMNS * (model.ROWS - 1)] === null);

const script: DemoScript<model.State, model.Op> = {
	note: 'move at random',
	begin(play) {
		const id = newId();
		play(ME, { t: 'new', id });
		let state = play(ANANYA, { t: 'join', id });
		// A few discs in, too few for anyone to have won, and yours to go on.
		for (let n = 0; ; n++) {
			const [match] = state.games;
			if (match.st !== 'on') return;
			const user = model.game.turn(match);
			if (n >= 5 && user === ME) return;
			state = play(user, { t: 'act', id, n, ...oneOf(open(match)) });
		}
	},
	reply: players(model, open)
};
export default script;
