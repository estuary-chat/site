import { newId } from '../lib/check.ts';
import { ANANYA, DAY, HOUR, KABIR, ME, ZOYA, type DemoScript } from '../lib/demo.ts';
import type { Op, State } from './model.ts';

const script: DemoScript<State, Op> = {
	begin(play) {
		play(KABIR, { t: 'pick', id: newId(), kind: 'list', q: 'Dinner tonight', from: ['Biryani', 'Dosa', 'Pizza', 'Momos'], n: 1 }, DAY);
		play(ANANYA, { t: 'pick', id: newId(), kind: 'people', q: 'Who drives', from: [ME, ANANYA, KABIR, ZOYA], n: 1 }, 2 * HOUR);
	}
};
export default script;
