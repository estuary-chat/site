import { newId } from '../lib/check.ts';
import { ANANYA, KABIR, ME, ZOYA, players, type DemoScript } from '../lib/demo.ts';
import * as model from './model.ts';

const script: DemoScript<model.State, model.Op> = {
	note: 'move at random',
	begin(play) {
		const id = newId();
		play(ME, { t: 'new', id });
		for (const user of [ANANYA, KABIR, ZOYA]) play(user, { t: 'join', id });
		play(ME, { t: 'start', id }, 0);
	},
	reply: players(model, ({ d }): model.Move[] => (d.die === null ? [{ roll: true }] : model.movable(d, d.turn, d.die).map((token) => ({ token }))), 4)
};
export default script;
