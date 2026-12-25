import { newId } from '../lib/check.ts';
import { newSecret } from '../lib/deck.ts';
import { ANANYA, KABIR, ME, oneOf, type DemoScript } from '../lib/demo.ts';
import { secretOf } from '../lib/local.ts';
import { arrange } from './melds.ts';
import * as model from './model.ts';

const others = [ANANYA, KABIR];
const secrets = new Map(others.map((user) => [user, newSecret()]));
const secretFor = (user: string) => secrets.get(user) ?? '';

/** Takes a hidden card, and throws away one that fits nowhere; often not the best one. */
function move(match: model.Playing, user: string): model.Move {
	const { d } = match;
	if (!d.drew) return { draw: 'closed' };
	const link = model.linkFor(secretFor(user), d.deal);
	const hand = model.handOf(match, match.pl.indexOf(user), link) ?? [];
	const { done, spare, loose } = arrange(hand, d.wild, true);
	if (done && spare !== null) return { show: link, last: spare };
	return { drop: oneOf([spare ?? hand[0], ...loose]) };
}

const script: DemoScript<model.State, model.Op> = {
	note: 'play a bit carelessly',
	begin(play) {
		const id = newId();
		play(ME, { t: 'new', id, k: model.promiseOf(secretOf('rummy', id, ME)) });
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
					const own = model.duty(match, user, secretFor(user));
					if (own) return [user, { t: 'also', id: match.id, ...own }];
				}
				const user = match.pl[match.d.turn];
				if (match.d.st === 'play' && user !== ME) return [user, { t: 'act', id: match.id, n: match.n, ...move(match, user) }];
			}
		}
		return undefined;
	}
};
export default script;
