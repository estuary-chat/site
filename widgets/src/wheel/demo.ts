import { newId } from '../lib/check.ts';
import { ANANYA, DAY, HOUR, KABIR, ZOYA, type DemoScript } from '../lib/demo.ts';
import type { Op, State } from './model.ts';

const script: DemoScript<State, Op> = {
	begin(play) {
		const dishes = newId();
		play(KABIR, { t: 'put', id: dishes, v: 'Who does the dishes', from: ['Ananya', 'Kabir', 'Zoya', 'You'], once: true }, 2 * DAY);
		play(KABIR, { t: 'spin', id: dishes, s: newId() }, DAY);
		const dinner = newId();
		play(ANANYA, { t: 'put', id: dinner, v: 'Dinner tonight', from: ['Biryani', 'Dosa', 'Pizza', 'Momos', 'Pav bhaji'], once: false }, 3 * HOUR);
		play(ZOYA, { t: 'add', id: dinner, o: 'Chole bhature' }, 2 * HOUR);
		play(ANANYA, { t: 'spin', id: dinner, s: newId() }, HOUR);
	}
};
export default script;
