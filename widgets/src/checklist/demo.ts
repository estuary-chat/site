import { newId } from '../lib/check.ts';
import { ANANYA, KABIR, ME, ZOYA, type DemoScript } from '../lib/demo.ts';
import type { Op, State } from './model.ts';

const ITEMS: { v: string; by: string; who?: string; done?: string }[] = [
	{ v: 'Book the train', by: ANANYA, who: ANANYA, done: ANANYA },
	{ v: 'Find a place to stay', by: ANANYA, who: KABIR },
	{ v: 'Sunscreen', by: ZOYA },
	{ v: 'Speaker and a long cable', by: KABIR, who: ME },
	{ v: 'Snacks for the way', by: ZOYA, who: ZOYA }
];

const script: DemoScript<State, Op> = {
	begin(play) {
		play(ANANYA, { t: 'title', v: 'Trip to Goa' });
		for (const { v, by, who, done } of ITEMS) {
			const id = newId();
			play(by, { t: 'add', id, v });
			if (who) play(by, { t: 'edit', id, v, who });
			if (done) play(done, { t: 'done', id, v: true });
		}
	}
};
export default script;
