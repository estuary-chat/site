import { newId } from '../lib/check.ts';
import { ANANYA, KABIR, ZOYA, type DemoScript } from '../lib/demo.ts';
import { toHex, type Op, type State } from './model.ts';

/** 6 pm to 11 pm on the next few days, in half hours. */
const DAYS = 4;
const SLOTS = 10;
const evening = (ahead: number) => new Date(new Date().setHours(18, 0, 0, 0)).setDate(new Date().getDate() + ahead) / 60_000;
/** Free from one half hour to another, by day. */
const free = (...days: [from: number, to: number][]) => toHex(days.flatMap(([from, to]) => Array.from({ length: SLOTS }, (_, slot) => slot >= from && slot < to)));

const script: DemoScript<State, Op> = {
	begin(play) {
		const id = newId();
		play(ANANYA, { t: 'new', id, title: 'Dinner', starts: Array.from({ length: DAYS }, (_, i) => evening(i + 1)), len: SLOTS, step: 30 });
		play(ANANYA, { t: 'ans', id, b: free([2, 8], [0, 0], [3, 10], [2, 6]) });
		play(KABIR, { t: 'ans', id, b: free([0, 4], [2, 10], [4, 10], [0, 0]) });
		play(ZOYA, { t: 'ans', id, b: free([4, 10], [0, 6], [3, 8], [1, 5]) });
	}
};
export default script;
