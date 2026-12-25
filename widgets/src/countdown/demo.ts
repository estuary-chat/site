import { newId } from '../lib/check.ts';
import { ANANYA, DAY, HOUR, KABIR, ME, ZOYA, type DemoScript } from '../lib/demo.ts';
import type { Op, State } from './model.ts';

/** The day `ahead` days from now, here. */
function dayAt(ahead: number) {
	const date = new Date();
	date.setDate(date.getDate() + ahead);
	return [date.getFullYear(), date.getMonth() + 1, date.getDate()].map((part) => String(part).padStart(2, '0')).join('-');
}

const script: DemoScript<State, Op> = {
	begin(play) {
		play(ME, { t: 'put', id: newId(), v: 'Train to Goa', at: Date.now() + 2 * DAY + 5 * HOUR });
		play(ZOYA, { t: 'put', id: newId(), v: "Zoya's birthday", day: dayAt(23), y: true });
		play(ANANYA, { t: 'put', id: newId(), v: 'Project deadline', day: dayAt(40), y: false });
		play(KABIR, { t: 'put', id: newId(), v: 'We moved in', day: dayAt(-120), y: false });
	}
};
export default script;
