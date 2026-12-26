import assert from 'node:assert/strict';
import test from 'node:test';
import { JOKER, RANKS } from '../src/lib/cards.ts';
import { chance, draw } from '../src/lib/chance.ts';
import { isRaw, must } from '../src/lib/check.ts';
import { hash } from '../src/lib/deck.ts';
import { arrange, isWild, meldOf, pointsOf, type Meld } from '../src/rummy/melds.ts';
import * as rummy from '../src/rummy/model.ts';

/** "9h" is the nine of hearts, "**" a joker. */
const card = (name: string) => (name === '**' ? JOKER : RANKS.indexOf(name.slice(0, -1).replace('T', '10')) + 13 * 'cdhs'.indexOf(name.slice(-1)));
const cards = (names: string) => names.split(' ').map(card);
const FOUR = 2;

test('rummy: what makes a run or a set', () => {
	const kinds = (names: string, wild: number | null = null) => meldOf(cards(names), wild)?.kind ?? null;
	assert.deepEqual(['5h 6h 7h', 'Qs Ks As', '2s As 3s', 'Ks As 2s', '5h 6h 7d', '5h 5h 6h', '5h 6h 8h', '9h 8h 7h 6h 5h'].map((names) => kinds(names)), ['pure', 'pure', 'pure', null, null, null, null, 'pure']);
	assert.deepEqual(['5h ** 7h', 'As ** 3s', '9c 9d 9h', '9c 9d 9h 9s', '9c 9c 9d', '9c ** 9d', '9c 9d ** ** 9h', '** ** **'].map((names) => kinds(names)), ['run', 'run', 'set', 'set', null, 'set', null, 'run']);
	assert.deepEqual([kinds('5h 4c 7h', FOUR), kinds('3h 4h 5h', FOUR), kinds('4c 4d 9s', FOUR)], ['run', 'pure', 'run'], 'fours are wild, and still themselves');
	assert.deepEqual(meldOf(cards('** 9h 7h'), null)?.cards, cards('7h ** 9h'), 'jokers where they stand');
	assert.deepEqual(meldOf(cards('Ah Kh **'), null)?.cards, cards('** Kh Ah'));
});

test('rummy: arranging hands, and what they cost', () => {
	const points = (names: string, wild: number | null = null) => arrange(cards(names), wild).points;
	const winning = '5h 6h 7h 9s ** Js 2c 2d 2h Kc Kd Kh Ks';
	assert.deepEqual([arrange(cards(winning), null).done, points(winning)], [true, 0]);
	assert.equal(points('5h 6h 7h 9s Tc Js 2c 2d 2h Kc Kd Kh Ks'), 9 + 10 + 10 + 6 + 40, 'one run is not enough: the rest counts');
	assert.equal(points('Ah Kc Qd Js 9h Kd Qs Jc 8d Ac 9s 7c Th'), 80, 'never more than 80');
	assert.equal(points('5h 6h 7h 2s 3c 2d 2h 4s 5c 9s 6c 2c 7s'), 2 + 3 + 2 + 2 + 4 + 5 + 9 + 6 + 2 + 7, 'only the pure run is safe');
	assert.equal(points('5h 6h 7h 8c 9c Tc 2s 3h 5d 7d 2h 2d 9h'), 3 + 5 + 7 + 9, 'with two runs, the set counts too');
	assert.equal(points('5h ** 7h 8c ** Tc 2s 2h 2d 3s 3h 3d 3c'), 5 + 7 + 8 + 10 + 6 + 12, 'no pure run: everything counts');
	const spare = arrange([...cards(winning), card('Qd')], null, true);
	assert.deepEqual([spare.done, spare.spare], [true, card('Qd')]);
	assert.equal(arrange(cards('2h 3h 4h 5h 6h 7h 8h 9h Th Jh Qh Kh Ah'), null).done, true, 'thirteen in a row');
});

/** Whole numbers below `sides` that look random but are the same every time, so a failure can be repeated. */
function dice(seed: string) {
	let count = 0;
	return (sides: number) => chance(`${seed} ${count++}`, sides);
}

test('rummy: a hand made of groups is always seen as a winning one, spare jokers too', () => {
	const roll = dice('winning');
	let jokers = 0;
	for (let round = 0; round < 400; round++) {
		const wild = roll(4) ? roll(13) : null;
		const groups: number[][] = [];
		const run = (size: number, pure: boolean) => {
			const [suit, start] = [roll(4), roll(14 - size) - 1];
			return Array.from({ length: size }, (_, i) => (!pure && roll(3) === 0 ? JOKER : ((start + i + 13) % 13) + 13 * suit));
		};
		const set = (size: number) => {
			const [rank, first] = [roll(13), roll(4)];
			return Array.from({ length: size }, (_, i) => (roll(3) === 0 ? JOKER : rank + 13 * ((first + i) % 4)));
		};
		// 13 cards, in one of the ways they can be shared out.
		const [a, b, ...rest] = [[3, 3, 3, 4], [4, 3, 3, 3], [5, 4, 4], [3, 5, 5], [4, 5, 4], [3, 4, 3, 3]][roll(6)];
		groups.push(run(a, true), run(b, false), ...rest.map((size) => (roll(2) && size < 5 ? set(size) : run(size, false))));
		const hand = groups.flat();
		jokers += Number(hand.filter((each) => isWild(each, wild)).length > 3);
		const { done, points, loose } = arrange(hand, wild);
		assert.ok(done && points === 0 && !loose.length, `${groups.map((group) => group.join(' ')).join(' | ')}, wild ${wild}`);
		// And with a card more, whichever it is.
		assert.ok(arrange([...hand, roll(53)], wild, true).done);
	}
	assert.ok(jokers > 50, 'many of them with jokers to spare');
	const four = cards('5h 6h 7h 9s ** Js 2c 2d 2h Kc Kd Kh **');
	assert.deepEqual([arrange(four, null).done, arrange(four, null).loose], [true, []], 'the joker nobody needs');
});

test('rummy: an arrangement uses every card once, and is never worse than another', () => {
	const roll = dice('any');
	for (let round = 0; round < 60; round++) {
		const size = round % 2 ? 14 : 13;
		const wild = round % 3 ? roll(13) : null;
		// Out of few ranks, so there's much to find.
		const hand = Array.from({ length: size }, () => (roll(16) === 0 ? JOKER : roll(6) + 3 + 13 * roll(4)));
		const { melds, loose, spare, points, done } = arrange(hand, wild, size === 14);
		assert.deepEqual([...melds.flatMap((meld) => meld.cards), ...loose, ...(spare === null ? [] : [spare])].sort((a, b) => a - b), hand.toSorted((a, b) => a - b));
		assert.equal(spare === null, size === 13);
		for (const meld of melds) assert.equal(meldOf(meld.cards, wild)?.kind, meld.kind);
		const enough = melds.some((meld) => meld.kind === 'pure') && melds.filter((meld) => meld.kind !== 'set').length > 1;
		assert.equal(done, enough && !loose.length);
		assert.equal(done, enough && points === 0, 'jokers cost nothing, and always fit somewhere');
		if (enough) assert.equal(points, Math.min(80, loose.reduce((all, each) => all + pointsOf(each, wild), 0)));
		// Taking groups greedily, in a few orders, never does better.
		if (size === 14) continue;
		for (let attempt = 0; attempt < 20; attempt++) {
			const left: number[] = draw(`${round} ${attempt}`, size, size).map((i) => hand[i]);
			const taken: Meld[] = [];
			for (let i = 0; i < left.length; i++) for (let j = i + 1; j < left.length; j++) for (let k = j + 1; k < left.length; k++) {
				const meld = meldOf([left[i], left[j], left[k]], wild);
				if (!meld) continue;
				taken.push(meld);
				for (const at of [k, j, i]) left.splice(at, 1);
				j = i;
				break;
			}
			if (taken.some((meld) => meld.kind === 'pure') && taken.filter((meld) => meld.kind !== 'set').length > 1) assert.ok(points <= Math.min(80, left.reduce((all, each) => all + pointsOf(each, wild), 0)));
		}
	}
});

function table(players: number, o: Partial<rummy.Options> = {}) {
	const people = Array.from({ length: players }, (_, i) => `@p${i}:x`);
	// The same games every time.
	const secrets = people.map((user) => hash('test', user, String(o.goal)));
	const state = rummy.initial();
	const id = '00000000000000aa';
	let count = 0;
	let ts = 0;
	const send = (sender: string, op: unknown, event: string | null = `$${secrets[0].slice(0, 8)} ${count++}`) => {
		must(isRaw(op));
		const next = structuredClone(state);
		rummy.reduce(next, op, { sender, id: event, ts: (ts += 1000), moderator: false });
		Object.assign(state, next);
	};
	const match = () => {
		const [found] = state.games;
		assert.ok(found.st !== 'open');
		return found;
	};
	const act = (seat: number, move: rummy.Move) => send(people[seat], { t: 'act', id, n: match().n, ...move });
	const also = (seat: number, move: rummy.Move) => send(people[seat], { t: 'also', id, ...move });
	const link = (seat: number) => rummy.linkFor(secrets[seat], match().d.deal);
	const hand = (seat: number) => rummy.handOf(match(), seat, link(seat)) ?? [];
	const settle = () => people.forEach((user, seat) => {
		const move = rummy.duty(match(), user, secrets[seat]);
		if (move) also(seat, move);
	});
	people.forEach((user, seat) => send(user, { t: seat ? 'join' : 'new', id, o, k: rummy.promiseOf(secrets[seat]) }));
	send(people[0], { t: 'start', id });
	return { people, id, send, match, act, also, link, hand, settle, wait: (ms: number) => (ts += ms) };
}
/** A turn: takes a card, throws the least useful one, and shows when it can. */
function turn(game: ReturnType<typeof table>) {
	const seat = game.match().d.turn;
	game.act(seat, { draw: 'closed' });
	const { done, spare } = arrange(game.hand(seat), game.match().d.wild, true);
	if (done && spare !== null) game.act(seat, { show: game.link(seat), last: spare });
	else game.act(seat, { drop: spare ?? game.hand(seat)[0] });
}

for (const [players, goal] of [[2, 'one'], [3, 'three'], [4, '101'], [6, 'one']] as const)
	test(`rummy: whole games of ${players} (${goal}) end, and the points add up`, () => {
		const game = table(players, { goal });
		const { people } = game;
		const scores = Array<number>(players).fill(0);
		for (let steps = 0; game.match().st === 'on'; steps++) {
			assert.ok(steps < 1000, `it ends; hands: ${people.map((_, seat) => game.hand(seat).join(' ')).join(' | ')}, wild ${game.match().d.wild}`);
			const { d } = game.match();
			if (d.st === 'over') game.also(d.seats.findIndex((seat) => !seat.out), { go: d.deal });
			else if (d.st === 'show') game.settle();
			else turn(game);
			const now = game.match().d;
			if (now.st !== 'over' || d.st === 'over') continue;
			now.seats.forEach((seat, i) => (scores[i] += d.seats[i].out ? 0 : (seat.points ?? 0)));
			assert.deepEqual(now.seats.map((seat) => seat.score), scores);
			assert.ok(now.winner !== null && now.seats[now.winner].points === 0 && now.seats[now.winner].hand?.length === 13);
		}
		const { d, res, pl } = game.match();
		if (goal === '101') assert.ok(d.seats.every((seat, i) => seat.score >= 101 !== (pl[i] === res?.win)));
		else if (goal === 'one') assert.equal(res?.win, pl[Number(d.winner)], 'whoever declared');
		else if (res?.win) assert.equal(d.seats[pl.indexOf(res.win)].score, Math.min(...scores));
	});

test('rummy: cards nobody can choose, see or fake', () => {
	const game = table(2);
	const { turn: seat, start } = game.match().d;
	const other = 1 - seat;
	assert.equal(game.hand(seat).length, 13);
	assert.notDeepEqual(game.hand(seat), game.hand(other));
	assert.ok(!JSON.stringify(game.match()).includes(game.link(seat)), "the secret isn't in the room");
	assert.throws(() => game.act(seat, { drop: game.hand(seat)[0] }), 'before taking one');
	assert.throws(() => game.act(other, { draw: 'closed' }), 'not their turn');
	assert.throws(() => game.send(game.people[seat], { t: 'act', id: game.id, n: 0, draw: 'closed' }, null), 'not before it is sent');
	const before = game.hand(seat);
	game.act(seat, { draw: 'closed' });
	assert.deepEqual(game.hand(seat).slice(0, 13), before);
	assert.throws(() => game.act(seat, { draw: 'closed' }), 'a second one');
	assert.throws(() => game.act(seat, { show: game.link(other), last: game.hand(seat)[13] }), "someone else's secret");
	assert.throws(() => game.act(seat, { show: game.link(seat), last: game.hand(seat)[13] }), 'not everything in groups');
	// Throws away a card they don't have: nobody can tell yet, but they can't win any more.
	const fake = Array.from({ length: 52 }, (_, i) => i).find((each) => !game.hand(seat).includes(each)) ?? 0;
	game.act(seat, { drop: fake });
	assert.equal(rummy.handOf(game.match(), seat, game.link(seat)), null);
	assert.throws(() => game.also(seat, { link: game.link(seat) }), 'before anyone has shown');
	const top = Number(game.match().d.pile.at(-1));
	if (!isWild(top, game.match().d.wild)) {
		game.act(other, { draw: 'open' });
		assert.equal(game.hand(other).at(-1), top);
		assert.throws(() => game.act(other, { drop: top }), 'throwing it straight back');
	} else assert.throws(() => game.act(other, { draw: 'open' }), "a joker can't be taken");
	assert.equal(game.match().d.start, start);
});

test('rummy: dropping, going missing, and coming back', () => {
	const game = table(3, { goal: '201', wait: 5 });
	const first = game.match().d.turn;
	game.act(first, { fold: true });
	assert.deepEqual([game.match().d.seats[first].points, game.match().st], [20, 'on']);
	const second = game.match().d.turn;
	turn(game);
	const third = game.match().d.turn;
	const late = () => game.send(game.people[second], { t: 'late', id: game.id, n: game.match().n });
	assert.throws(late, 'too soon');
	game.wait(301_000);
	late();
	assert.deepEqual([game.match().d.st, game.match().d.winner, game.match().d.seats[third].score], ['over', second, 20]);
	const { points } = game.match().d.seats[third];
	game.also(second, { go: 1 });
	assert.deepEqual([game.match().d.before?.winner, game.match().d.before?.points[third]], [second, points], 'told in the next deal');
	assert.ok(game.match().d.seats[third].dropped, 'not waited for');
	assert.throws(() => game.also(second, { back: true }));
	game.also(third, { back: true });
	game.act(game.match().d.turn, { draw: 'closed' });
	game.act(game.match().d.turn, { drop: game.hand(game.match().d.turn)[0] });
	game.act(game.match().d.turn, { draw: 'closed' });
	game.act(game.match().d.turn, { drop: game.hand(game.match().d.turn)[0] });
	const last = game.match().d.turn;
	game.act(last, { fold: true });
	assert.equal(game.match().d.seats[last].points, 40, 'after having played');
	game.also(second, { go: 2 });
	assert.ok(game.match().d.seats.every((seat) => !seat.dropped));
	for (const user of [first, second]) game.send(game.people[user], { t: 'quit', id: game.id });
	assert.equal(game.match().res?.win, game.people[third]);
});
