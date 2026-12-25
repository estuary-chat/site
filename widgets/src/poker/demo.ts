import { newId } from '../lib/check.ts';
import { ANANYA, KABIR, ME, oneOf, type DemoScript } from '../lib/demo.ts';
import { newSecret } from '../lib/deck.ts';
import { secretOf } from '../lib/local.ts';
import * as model from './model.ts';

const others = [ANANYA, KABIR];
const secrets = new Map(others.map((user) => [user, newSecret()]));
const secretFor = (user: string) => secrets.get(user) ?? '';

/** Mostly calls, sometimes raises a little, and gives up on big bets. */
function bet(match: model.Playing, user: string): model.Move {
	const { d } = match;
	const range = model.raises(d, d.turn);
	const luck = Math.random();
	const much = model.toCall(d, d.turn) > d.seats[d.turn].chips / 3;
	if (much && luck < 0.6) return { fold: true, keys: model.partingKeys(match, user, secretFor(user)) };
	return range && luck > 0.8 ? { raise: oneOf([range[0], Math.min(range[1], 2 * range[0])]) } : { call: true };
}

const script: DemoScript<model.State, model.Op> = {
	note: 'bet at random',
	begin(play) {
		const id = newId();
		play(ME, { t: 'new', id, k: model.promiseOf(secretOf('poker', id, ME)) });
		for (const user of others) play(user, { t: 'join', id, k: model.promiseOf(secretFor(user)) });
		play(ME, { t: 'start', id }, 0);
	},
	reply({ games }) {
		for (const match of games) {
			if (match.st === 'open') {
				const user = others.find((other) => !match.pl.includes(other));
				if (user && match.by === ME) return [user, { t: 'join', id: match.id, k: model.promiseOf(secretFor(user)) }];
			} else if (match.st === 'on') {
				for (const user of others) {
					const move = model.duty(match, user, secretFor(user));
					if (move) return [user, { t: 'also', id: match.id, ...move }];
				}
				const user = match.pl[match.d.turn];
				if (match.d.st === 'bet' && user !== ME && model.awaited(match)[0] === user) return [user, { t: 'act', id: match.id, n: match.n, ...bet(match, user) }];
			}
		}
		return undefined;
	}
};
export default script;
