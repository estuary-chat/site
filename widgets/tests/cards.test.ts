import assert from 'node:assert/strict';
import test from 'node:test';
import { RANKS, best, called, compare, pairOrHigh } from '../src/lib/cards.ts';
import { isRaw, must } from '../src/lib/check.ts';
import { CARDS, keysTo, lacking, newDeck, newSecret, open, peek, shuffler, takeKeys, takeTurn, turnAt, type Deck } from '../src/lib/deck.ts';
import * as poker from '../src/poker/model.ts';

const A = '@a:x';
const B = '@b:x';
const C = '@c:x';
const all = () => true;

/** A deck everyone has had their turns at. */
function readied(id: string, who: string[], secrets: Record<string, string>, need: number) {
	const deck = newDeck(id, who, need);
	for (let user = shuffler(deck), turn = 0; user; user = shuffler(deck), turn++) takeTurn(deck, user, turnAt(deck, secrets[user]), `$${id}${turn}`);
	return deck;
}

test('deck: every card is a different one, and opens only with every key', () => {
	const secrets: Record<string, string> = { [A]: newSecret(), [B]: newSecret(), [C]: newSecret() };
	const deck = readied('one', [A, B, C], secrets, CARDS);
	const places = Array.from({ length: CARDS }, (_, i) => i);
	// A's: B and C give theirs, and only A can look.
	for (const user of [B, C]) takeKeys(deck, user, keysTo(deck, secrets[user], [0, 1]), all);
	assert.deepEqual(lacking(deck, [0, 1]), [A]);
	const mine = peek(deck, A, secrets[A], [0, 1]);
	assert.ok(mine && mine.every((card) => card >= 0 && card < CARDS));
	assert.equal(peek(deck, B, secrets[B], [0, 1]), null, "someone else's");
	assert.equal(peek(deck, A, secrets[A], [2]), null, 'before the others give their keys');
	assert.equal(peek(deck, A, newSecret(), [0]), null, 'with another secret');
	for (const user of [A, B, C]) takeKeys(deck, user, keysTo(deck, secrets[user], places), all);
	const cards = places.map((place) => open(deck, place));
	assert.deepEqual([cards[0], cards[1]], mine, 'the same once everyone can see');
	assert.deepEqual(cards.map(Number).sort((a, b) => a - b), places);
	assert.notDeepEqual(cards, places);
});

test('deck: turns and keys that are wrong are refused', () => {
	const secrets: Record<string, string> = { [A]: newSecret(), [B]: newSecret() };
	const deck = newDeck('two', [A, B], 9);
	const first = turnAt(deck, secrets[A]);
	assert.throws(() => takeTurn(deck, B, first, '$x'), 'not their turn');
	const card = first.slice(0, 64);
	for (const wrong of [null, '', first.slice(64), first.toUpperCase(), card + card + first.slice(128), '00'.repeat(32) + first.slice(64), 'ff'.repeat(32) + first.slice(64)]) assert.throws(() => takeTurn(deck, A, wrong, '$x'), String(wrong).slice(0, 20));
	assert.equal(deck.pass, 0);
	const ready = readied('three', [A, B], secrets, 9);
	const keys = keysTo(ready, secrets[A], [3]);
	assert.throws(() => takeKeys(ready, C, keys, all), 'not playing');
	assert.throws(() => takeKeys(ready, A, keys, (place) => place !== 3), "a card that isn't due");
	for (const wrong of [null, { 3: 'x' }, { 9: keys[3] }, { 3: '00'.repeat(32) }, { 3: 'ff'.repeat(32) }]) assert.throws(() => takeKeys(ready, A, wrong, all), JSON.stringify(wrong));
	takeKeys(ready, A, keys, all);
	assert.throws(() => takeKeys(ready, B, keysTo(ready, newSecret(), [3]), all), "a key that doesn't fit");
	takeKeys(ready, B, keysTo(ready, secrets[B], [3]), all);
	assert.ok(open(ready, 3) !== null);
	// B locks the cards with other locks than they say.
	const spoiled = newDeck('four', [A, B], 9);
	for (const user of [A, B, A]) takeTurn(spoiled, user, turnAt(spoiled, secrets[user]), '$x');
	const [honest, other] = [secrets[B], newSecret()].map((secret) => turnAt(spoiled, secret));
	takeTurn(spoiled, B, other.slice(0, 9 * 64) + honest.slice(9 * 64), '$y');
	for (const user of [A, B]) takeKeys(spoiled, user, keysTo(spoiled, secrets[user], [0]), all);
	assert.equal(open(spoiled, 0), null, 'a card that was tampered with');
});

test('deck: where a card goes is as good as random', () => {
	const secrets: Record<string, string> = { [A]: newSecret(), [B]: newSecret() };
	const counts = Array<number>(4).fill(0);
	const decks: Deck[] = Array.from({ length: 16 }, (_, i) => readied(`r${i}`, [A, B], secrets, 9));
	for (const deck of decks) {
		for (const user of [A, B]) takeKeys(deck, user, keysTo(deck, secrets[user], [0, 1, 2, 3, 4, 5, 6, 7, 8]), all);
		for (let place = 0; place < 9; place++) counts[Math.floor(Number(open(deck, place)) / 13)]++;
	}
	assert.equal(counts.reduce((a, b) => a + b), 144);
	assert.ok(counts.every((count) => count > 14 && count < 60), counts.join());
});

/** A card by its name: "As" is the ace of spades. */
const card = (name: string) => RANKS.indexOf(name.slice(0, -1).replace('T', '10')) + 13 * 'cdhs'.indexOf(name.slice(-1));
const cards = (names: string) => names.split(' ').map(card);

test('poker: which hand is better, and what it is called', () => {
	const hands = ['As Ks Qs Js Ts', '5d 4d 3d 2d Ad', '9c 9d 9h 9s 2c', '3c 3d 3h Ks Kc', 'Kd 9d 7d 4d 2d', 'Ah Kc Qd Js Th', '6h 5c 4d 3s 2h', '5h 4c 3d 2s Ah', '7c 7d 7h Ks 2d', 'Kc Kd 4h 4s Ad', 'Kc Kd 4h 4s Qd', '2c 2d Ah Ks Qd', 'Ah Kc Qd Js 9h'];
	const values = hands.map((hand) => best(cards(hand)).value);
	for (let i = 1; i < values.length; i++) assert.ok(compare(values[i - 1], values[i]) > 0, `${hands[i - 1]} over ${hands[i]}`);
	assert.deepEqual(values.map(called), ['Royal flush', 'Straight flush', 'Four nines', 'Full house, threes and kings', 'Flush', 'Straight to the ace', 'Straight to the six', 'Straight to the five', 'Three sevens', 'Two pair, kings and fours', 'Two pair, kings and fours', 'Pair of twos', 'Ace high']);
	assert.equal(called(best(cards('2c 9d As Ks Qs Js Ts')).value), 'Royal flush', 'the best five of seven');
	assert.equal(compare(best(cards('Ah Kc 2d 3s 4h')).value, best(cards('Ad Ks 2c 3h 4c')).value), 0, 'suits are all alike');
	assert.deepEqual([pairOrHigh(cards('6c 6d')), pairOrHigh(cards('2c Kd'))], ['Pair of sixes', 'King high']);
});

/** A poker game among `players`, whose apps do what they have to. */
function table(players: number, o: Partial<poker.Options> = {}) {
	const people = Array.from({ length: players }, (_, i) => `@p${i}:x`);
	const secrets = Object.fromEntries(people.map((user) => [user, newSecret()]));
	const state = poker.initial();
	let count = 0;
	let ts = 0;
	const id = '00000000000000aa';
	const send = (sender: string, op: unknown) => {
		must(isRaw(op));
		const next = structuredClone(state);
		poker.reduce(next, op, { sender, id: `$${players} ${count++}`, ts: (ts += 1000), moderator: false });
		Object.assign(state, next);
	};
	const match = () => {
		const [found] = state.games;
		assert.ok(found.st !== 'open');
		return found;
	};
	/** Everything the apps of those `here` do by themselves. */
	const settle = (here = people) => {
		for (let steps = 0; ; steps++) {
			assert.ok(steps < 200, 'it comes to an end');
			const [user, move] = here.map((user) => [user, poker.duty(match(), user, secrets[user])] as const).find(([, move]) => move) ?? [];
			if (!user || !move) return;
			send(user, { t: 'also', id, ...move });
		}
	};
	const act = (user: string, move: poker.Move) => send(user, { t: 'act', id, n: match().n, ...move });
	const fold = (user: string) => act(user, { fold: true, keys: poker.partingKeys(match(), user, secrets[user]) });
	const look = (seat: number) => peek(match().d.deck, people[seat], secrets[people[seat]], poker.placesOf(match(), seat));
	people.forEach((user, seat) => send(user, { t: seat ? 'join' : 'new', id, o, k: poker.promiseOf(secrets[user]) }));
	send(people[0], { t: 'start', id });
	return { people, secrets, id, send, match, settle, act, fold, look, wait: (ms: number) => (ts += ms), total: () => match().d.seats.reduce((sum, seat) => sum + seat.chips + seat.put, 0) };
}

for (const players of [2, 3, 4])
	test(`poker: whole games of ${players} end with one having it all, and no chip lost`, () => {
		const game = table(players, { chips: 500, blind: 100, up: 5 });
		const { match, act, people } = game;
		let shown = 0;
		for (let steps = 0; match().st === 'on'; steps++) {
			assert.ok(steps < 1500);
			game.settle();
			assert.equal(game.total(), 500 * players);
			const { d, pl } = match();
			if (match().st !== 'on') break;
			if (d.st === 'over') {
				if (d.ended?.hands.some(Boolean)) shown++;
				assert.ok(!d.ended?.void);
				game.send(people[0], { t: 'also', id: game.id, go: d.hand });
				continue;
			}
			assert.equal(d.st, 'bet');
			const user = pl[d.turn];
			const range = poker.raises(d, d.turn);
			const luck = Math.random();
			assert.throws(() => act(pl[(d.turn + 1) % players], { call: true }), 'not their turn');
			if (range) assert.throws(() => act(user, { raise: range[1] + 1 }), 'more than they have');
			if (luck < 0.12 && poker.toCall(d, d.turn) > 0) game.fold(user);
			else if (luck < 0.5 && range) act(user, { raise: range[Math.random() < 0.85 ? 0 : 1] });
			else act(user, { call: true });
		}
		const { d, res, pl } = match();
		assert.equal(d.seats[pl.indexOf(String(res?.win))].chips, 500 * players);
		assert.ok(shown > 0 || d.ended?.hands.some(Boolean), 'some hands were shown');
	});

test('poker: blinds, turns, and nobody sees what they may not', () => {
	const game = table(3);
	const { match, people } = game;
	game.settle();
	const { d } = match();
	const [small, big] = [(d.button + 1) % 3, (d.button + 2) % 3];
	assert.deepEqual([d.seats[small].bet, d.seats[big].bet, d.seats[d.button].bet, d.turn], [10, 20, 0, d.button]);
	const hole = people.map((_, seat) => game.look(seat));
	assert.equal(new Set(hole.flat()).size, 6, 'all different');
	// Whatever is in the room opens none of the cards.
	for (let place = 0; place < 11; place++) assert.ok(lacking(d.deck, [place]).length > 0, `place ${place}`);
	assert.throws(() => game.act(people[d.button], { raise: 39 }), 'less than a full raise');
	const early = keysTo(d.deck, 'x', [6]);
	assert.throws(() => game.send(people[0], { t: 'also', id: game.id, deck: d.deck.id, keys: early }), 'a shared card before its time');
	game.act(people[d.button], { raise: 60 });
	game.fold(people[small]);
	assert.throws(() => game.act(people[big], { raise: 99 }));
	game.act(people[big], { call: true });
	assert.deepEqual([match().d.st, match().d.street], ['turn', 1]);
	assert.ok(!lacking(match().d.deck, [6, 7, 8]).includes(people[small]), 'who folded is not needed');
	game.settle([people[d.button]]);
	assert.equal(match().d.board.length, 0, 'one key short');
	game.settle();
	assert.deepEqual([match().d.board.length, match().d.st, match().d.turn], [3, 'bet', big]);
	assert.equal(new Set([...match().d.board, ...hole.flat()]).size, 9);
	assert.equal(poker.pot(match().d), 130);
	game.act(people[big], { call: true });
	game.act(people[d.button], { raise: 20 });
	game.fold(people[big]);
	assert.deepEqual(match().d.seats.map((seat) => seat.chips).sort(), [1070, 940, 990].sort());
	assert.ok(match().d.seats.every((seat) => !seat.cards), 'nobody has to show');
});

test('poker: when someone disappears, their chips stay and the others go on', () => {
	const game = table(3, { wait: 1 });
	const { match, people } = game;
	game.settle();
	const start = match().d;
	const gone = people[start.button];
	const others = people.filter((user) => user !== gone);
	game.act(gone, { raise: 200 });
	game.act(people[match().d.turn], { call: true });
	game.act(people[match().d.turn], { call: true });
	game.settle(others);
	assert.deepEqual(poker.awaited(match()), [gone]);
	const late = () => game.send(others[0], { t: 'late', id: game.id, n: match().n });
	assert.throws(late, 'too soon');
	game.wait(61_000);
	late();
	assert.deepEqual([match().d.st, match().d.ended?.void, match().d.seats[start.button].chips], ['over', true, 800]);
	assert.deepEqual(others.map((user) => match().d.seats[people.indexOf(user)].chips), [1100, 1100]);
	game.send(others[0], { t: 'also', id: game.id, go: 1 });
	game.settle(others);
	assert.deepEqual([match().d.st, match().d.deck.who], ['bet', others], 'dealt without them');
	game.send(gone, { t: 'also', id: game.id, back: true });
	game.fold(people[match().d.turn]);
	game.send(others[1], { t: 'also', id: game.id, go: 2 });
	game.settle();
	assert.equal(match().d.deck.who.length, 3, "they're back");
	game.send(others[0], { t: 'quit', id: game.id });
	assert.equal(match().st, 'on');
	game.send(others[1], { t: 'quit', id: game.id });
	assert.equal(match().res?.win, gone);
});

test('poker: side pots', () => {
	let chips: number[] = [];
	const share = (put: number[], holes: (string | null)[], board = '2c 7d 9h Js Kd') => {
		const game = table(put.length);
		const match = game.match();
		Object.assign(match.d, { st: 'show', board: cards(board), button: 0 });
		match.d.seats.forEach((seat, i) => Object.assign(seat, { chips: 0, put: put[i], in: holes[i] !== null, cards: holes[i] === null ? null : cards(String(holes[i])) }));
		poker.settle(match);
		chips = match.d.seats.map((seat) => seat.chips);
		return match.d.ended?.won;
	};
	assert.deepEqual(share([100, 300, 300], ['Ks Kh', 'As Ad', '3c 4c']), [300, 400, 0], 'the best hand was all in for less');
	assert.deepEqual(share([100, 100, 100], ['Ah Qh', 'Ac Qc', '3c 4c']), [150, 150, 0], 'split');
	assert.deepEqual(share([50, 101, 101], [null, 'Ah Qh', 'Ac Qc']), [0, 126, 126]);
	assert.deepEqual(share([51, 100, 100], [null, 'Ah Qh', 'Ac Qc']), [0, 126, 125], 'the odd chip');
	assert.deepEqual([share([500, 200], ['3c 4c', 'As Ad']), chips], [[0, 400], [300, 400]], 'what nobody matched comes back, and is not won');
	assert.deepEqual([share([500, 200], ['As Ad', '3c 4c']), chips], [[400, 0], [700, 0]]);
	assert.deepEqual(share([300, 100, 200], [null, '3c 4c', 'As Ad']), [0, 0, 600], 'more than anyone left put in');
	const ended = (won: number[], back = false) => poker.winners({ won, hands: [], void: back });
	assert.deepEqual([ended([0, 400]), ended([100, 0, 600]), ended([50, 50], true)], [[1], [2, 0], []]);
});

test('poker: a raise is for as much as was asked, and what nobody called is not won', () => {
	const game = table(3);
	const { match, people } = game;
	game.settle();
	const { button } = match().d;
	const [small, big] = [(button + 1) % 3, (button + 2) % 3];
	assert.deepEqual(match().d.seats.map((seat) => seat.did), [0, 1, 2].map((seat) => (seat === button ? '' : 'Blind')));
	assert.equal(match().d.before, null);
	assert.deepEqual(poker.raises(match().d, button), [40, 1000]);
	game.act(people[button], { raise: 100 });
	assert.deepEqual([match().d.seats[button].bet, match().d.seats[button].chips, match().d.seats[button].did], [100, 900, 'Raise to 100']);
	assert.deepEqual([poker.toCall(match().d, small), poker.raises(match().d, small)], [90, [180, 1000]]);
	game.act(people[small], { call: true });
	game.act(people[big], { call: true });
	game.settle();
	assert.ok(match().d.seats.every((seat) => seat.did === '' && seat.bet === 0), 'a new street');
	game.act(people[small], { raise: 700 });
	game.fold(people[big]);
	game.fold(people[button]);
	assert.deepEqual([match().d.ended?.won[small], match().d.seats[small].chips], [300, 1200]);
	game.send(people[0], { t: 'also', id: game.id, go: 1 });
	game.settle();
	assert.deepEqual(match().d.before, { seats: [small], won: 300, hand: null });
});

test('poker: when nobody can bet any more, the rest of the cards come at once', () => {
	const game = table(2);
	const { match, people } = game;
	[1600, 400].forEach((chips, seat) => (match().d.seats[seat].chips = chips));
	game.settle();
	const first = match().d.turn;
	const range = poker.raises(match().d, first);
	game.act(people[first], { raise: Number(range?.[1]) });
	game.act(people[1 - first], { call: true });
	assert.deepEqual([match().d.st, match().d.street], ['turn', 3]);
	let changes = 0;
	while (match().d.st !== 'over') {
		const user = people.find((user) => poker.duty(match(), user, game.secrets[user]));
		assert.ok(user && changes++ < 4, 'the shared cards, and then the hands');
		game.send(user, { t: 'also', id: game.id, ...poker.duty(match(), user, game.secrets[user]) });
	}
	const { ended, board } = match().d;
	assert.ok(ended && board.length === 5 && ended.hands.every(Boolean));
	assert.equal(ended.won[0] + ended.won[1], 800, 'what the other could match');
	assert.equal(match().d.seats[0].chips, 1200 + ended.won[0]);
});

test('poker: leaving while the cards are shuffled', () => {
	const game = table(3, { wait: 1 });
	const { match, people, id } = game;
	const [first, second, third] = people;
	game.wait(61_000);
	game.send(second, { t: 'late', id, n: match().n });
	assert.deepEqual([match().d.st, match().d.deck.who], ['deck', [second, third]], 'a new deck, without who is away');
	game.send(second, { t: 'quit', id });
	assert.deepEqual([match().st, match().d.st, match().d.ended], ['on', 'over', null], 'only one there');
	assert.throws(() => game.send(third, { t: 'also', id, go: 1 }));
	game.send(first, { t: 'also', id, back: true });
	game.send(third, { t: 'also', id, go: 1 });
	game.settle([first, third]);
	assert.deepEqual([match().d.st, match().d.deck.who], ['bet', [first, third]]);
	assert.equal(game.total(), 3000);
});
