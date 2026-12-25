import { ANANYA, DAY, KABIR, ME, ZOYA, type DemoScript } from '../lib/demo.ts';
import type { Op, State } from './model.ts';

const script: DemoScript<State, Op> = {
	begin(play) {
		play(ME, { t: 'name', v: 'Road trip' }, 3 * DAY);
		play(ANANYA, { t: 'add', songs: [{ id: 'BddP6PYo2gs', v: 'Kesariya - Brahmāstra | Pritam, Arijit Singh' }] }, 3 * DAY);
		play(KABIR, { t: 'add', songs: [{ id: 'fJ9rUzIMcZQ', v: 'Queen – Bohemian Rhapsody' }, { id: 'hT_nvWreIhg', v: 'OneRepublic - Counting Stars' }] }, 2 * DAY);
		play(ZOYA, { t: 'add', songs: [{ id: 'l_MyUGq7pgs', v: 'Malhari - Bajirao Mastani | Vishal Dadlani' }] }, DAY);
		for (const user of [ANANYA, ZOYA]) play(user, { t: 'up', id: 'hT_nvWreIhg', on: true }, DAY);
		play(KABIR, { t: 'up', id: 'BddP6PYo2gs', on: true }, DAY);
	}
};
export default script;
