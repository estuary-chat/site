import { newId } from '../lib/check.ts';
import { ANANYA, KABIR, ME, ZOYA, type DemoScript } from '../lib/demo.ts';
import type { Op, State } from './model.ts';

const script: DemoScript<State, Op> = {
	begin(play) {
		play(ME, { t: 'set', title: 'New Year dinner', about: "Thursday, 8 pm, at Zoya's", one: false, open: true });
		const { slots } = play(ME, { t: 'add', slots: [['Main dish', 2], ['Snacks', 3], ['Dessert', 1], ['Music', null]].map(([v, n]) => ({ id: newId(), v: String(v), n: typeof n === 'number' ? n : null })) });
		const [main, snacks, dessert, music] = slots.map((slot) => slot.id);
		play(ANANYA, { t: 'in', id: main, note: 'Biryani' });
		play(KABIR, { t: 'in', id: snacks, note: 'Samosas, about 20' });
		play(ZOYA, { t: 'in', id: dessert, note: '' });
		play(ZOYA, { t: 'in', id: music, note: '' });
	}
};
export default script;
