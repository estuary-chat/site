import { newId } from '../lib/check.ts';
import { ANANYA, KABIR, ME, players, type DemoScript } from '../lib/demo.ts';
import * as model from './model.ts';

const script: DemoScript<model.State, model.Op> = {
	begin(play) {
		const id = newId();
		play(ME, { t: 'new', id });
		for (const user of [ANANYA, KABIR]) play(user, { t: 'join', id });
		play(ME, { t: 'start', id }, 0);
	},
	reply: players(model, (): model.Move[] => [{ roll: true }], 3)
};
export default script;
