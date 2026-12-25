import { newId } from '../lib/check.ts';
import { ANANYA, KABIR, ME, ZOYA, type DemoScript } from '../lib/demo.ts';
import { mayClaim, type Op, type State } from './model.ts';

const others = [ANANYA, KABIR, ZOYA];
const script: DemoScript<State, Op> = {
	note: 'are slow to claim',
	begin(play) {
		const id = newId();
		play(ME, { t: 'new', id, o: {} });
		for (const user of others) play(user, { t: 'join', id });
	},
	reply({ games: [game] }) {
		if (!game) return undefined;
		if (game.st === 'open') {
			const user = others.find((other) => !game.pl.some((player) => player.user === other));
			return user ? [user, { t: 'join', id: game.id }] : undefined;
		}
		// Not at once, so you have a chance.
		if (Math.random() < 0.7) return undefined;
		for (const player of game.pl) {
			const prize = player.user !== ME && game.o.prizes.find((each) => !game.won[each] && mayClaim(game, each, player));
			if (prize) return [player.user, { t: 'claim', id: game.id, p: prize }];
		}
		return undefined;
	}
};
export default script;
