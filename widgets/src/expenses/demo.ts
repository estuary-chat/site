import { newId } from '../lib/check.ts';
import { ANANYA, DAY, KABIR, ME, ZOYA, type DemoScript } from '../lib/demo.ts';
import { splitEqually, type Op, type State } from './model.ts';

const ALL = [ME, ANANYA, KABIR, ZOYA];

const script: DemoScript<State, Op> = {
	begin(play) {
		// "example" is no bank's handle, so these belong to nobody.
		play(ANANYA, { t: 'upi', v: 'ananya@example' }, 3 * DAY);
		play(KABIR, { t: 'upi', v: 'kabir.k@example' }, 3 * DAY);
		const spend = (p: string, v: string, a: number, users: string[], ago: number) => play(p, { t: 'put', id: newId(), v, a, p, s: splitEqually(a, users), eq: true }, ago);
		spend(ANANYA, 'Train tickets', 624_000, ALL, 3 * DAY);
		spend(KABIR, 'Beach shack dinner', 286_000, ALL, 2 * DAY);
		spend(ME, 'Scooters', 120_000, [ME, ANANYA, ZOYA], DAY);
	}
};
export default script;
