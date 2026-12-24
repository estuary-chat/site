import assert from 'node:assert/strict';
import test from 'node:test';
import * as availability from '../src/availability/model.js';
import * as checklist from '../src/checklist/model.js';
import * as chess from '../src/chess/model.js';
import * as connect4 from '../src/connect4/model.js';
import * as expenses from '../src/expenses/model.js';
import * as ludo from '../src/ludo/model.js';

const A = '@a:x';
const B = '@b:x';
const C = '@c:x';
const uid = (n) => n.toString(16).padStart(16, '0');

/** Plays changes as the store does: one that's refused leaves everything alone. */
function play(model) {
	let state = model.initial();
	let count = 0;
	return {
		get state() {
			return state;
		},
		/** Whether the change was taken. */
		do(sender, op, meta = {}) {
			const next = structuredClone(state);
			try {
				model.reduce(next, op, { sender, id: `$e${count++}`, ts: 1000 + count, moderator: false, ...meta });
			} catch {
				return false;
			}
			state = next;
			return true;
		}
	};
}

test('availability: answers replace, best times, who may choose', () => {
	const room = play(availability);
	const poll = { t: 'new', id: uid(1), title: 'Dinner', starts: [600, 2040], len: 4, step: 30 };
	assert.ok(room.do(A, poll));
	assert.ok(!room.do(A, poll), 'the same id again');
	assert.ok(!room.do(A, { ...poll, id: uid(2), starts: [2040, 600] }), 'days out of order');
	assert.ok(room.do(A, { t: 'ans', id: uid(1), b: 'ff' }));
	assert.ok(room.do(A, { t: 'ans', id: uid(1), b: '6f' }));
	assert.ok(room.do(B, { t: 'ans', id: uid(1), b: '30' }));
	assert.ok(!room.do(B, { t: 'ans', id: uid(1), b: '300' }));
	const best = availability.best(room.state.polls[0]);
	assert.deepEqual([best[0].at, best[0].n, best[0].users], [2, 1, [A, B]]);
	assert.ok(!room.do(B, { t: 'pick', id: uid(1), at: 2, n: 1 }));
	assert.ok(!room.do(A, { t: 'pick', id: uid(1), at: 3, n: 2 }), 'past the end of the day');
	assert.ok(room.do(A, { t: 'pick', id: uid(1), at: 2, n: 2 }));
	assert.ok(!room.do(B, { t: 'del', id: uid(1) }));
	assert.ok(room.do(B, { t: 'del', id: uid(1) }, { moderator: true }));
	const bits = [true, false, true, true, false, true];
	assert.deepEqual(availability.fromHex(availability.toHex(bits), 6), bits);
});

test('checklist: order, limits, clearing', () => {
	const room = play(checklist);
	for (const n of [1, 2, 3]) assert.ok(room.do(A, { t: 'add', id: uid(n), v: `item ${n}` }));
	assert.ok(!room.do(A, { t: 'add', id: uid(4), v: '  ' }));
	assert.ok(!room.do(A, { t: 'add', id: '<b>', v: 'x' }));
	const others = room.state.items.filter((item) => item.id !== uid(3));
	assert.ok(room.do(B, { t: 'move', id: uid(3), o: checklist.orderAt(others, 1) }));
	assert.deepEqual(room.state.items.map((item) => item.id), [uid(1), uid(3), uid(2)]);
	assert.ok(room.do(B, { t: 'done', id: uid(3), v: true }));
	assert.equal(room.state.items[1].done, B);
	assert.ok(room.do(A, { t: 'clear' }));
	assert.equal(room.state.items.length, 2);
	let added = 0;
	for (let n = 10; n < 400; n++) added += room.do(B, { t: 'add', id: uid(n), v: 'spam' });
	assert.equal(added, 150);
});

test('expenses: nothing lost to rounding, balances settle', () => {
	const shares = expenses.splitEqually(10000, [A, B, C]);
	assert.equal(Object.values(shares).reduce((a, b) => a + b), 10000);
	const room = play(expenses);
	const dinner = { t: 'put', id: uid(1), v: 'Dinner', a: 10000, p: A, s: shares, eq: true };
	assert.ok(room.do(A, dinner));
	assert.ok(!room.do(B, { ...dinner, a: 1, s: { [B]: 1 } }), "someone else's");
	assert.ok(!room.do(A, { ...dinner, id: uid(2), a: 9999 }), "shares that don't add up");
	assert.ok(!room.do(A, { ...dinner, id: uid(2), a: 1.5, s: { [A]: 1.5 } }));
	assert.ok(!room.do(A, { t: 'cur', v: 'USD' }), 'the currency, once there are amounts');
	assert.ok(!room.do(C, { t: 'pay', id: uid(3), a: 100, p: B, to: A }), 'a payment between others');
	const payments = expenses.settle(expenses.balances(room.state.items));
	payments.forEach((payment, i) => assert.ok(room.do(payment.from, { t: 'pay', id: uid(10 + i), a: payment.a, p: payment.from, to: payment.to })));
	assert.ok([...expenses.balances(room.state.items).values()].every((sum) => sum === 0));
});

test('matches: joining, turns, repeats, absence', () => {
	const room = play(connect4);
	const id = uid(1);
	assert.ok(room.do(A, { t: 'new', id }));
	assert.ok(!room.do(A, { t: 'join', id }));
	assert.ok(room.do(B, { t: 'join', id }));
	assert.ok(!room.do(C, { t: 'join', id }));
	const match = () => room.state.games[0];
	const [first, second] = match().d.order;
	assert.ok(!room.do(second, { t: 'act', id, n: 0, c: 0 }));
	assert.ok(room.do(first, { t: 'act', id, n: 0, c: 0 }));
	assert.ok(!room.do(first, { t: 'act', id, n: 0, c: 1 }), 'another try at an old turn');
	for (const [player, n, c] of [[second, 1, 1], [first, 2, 0], [second, 3, 1], [first, 4, 0], [second, 5, 1]])
		assert.ok(room.do(player, { t: 'act', id, n, c }));
	assert.ok(!room.do(second, { t: 'late', id, n: 6 }));
	assert.ok(room.do(first, { t: 'act', id, n: 6, c: 0 }));
	assert.deepEqual([match().st, match().res.win, match().res.line.length], ['done', first, 4]);
	assert.ok(!room.do(second, { t: 'act', id, n: 7, c: 1 }));

	assert.ok(room.do(A, { t: 'new', id: uid(2) }));
	assert.ok(room.do(B, { t: 'join', id: uid(2) }));
	const waiting = match().pl.find((user) => user !== connect4.game.turn(match()));
	assert.ok(room.do(waiting, { t: 'late', id: uid(2), n: 0 }, { ts: 4 * 86_400_000 }));
	assert.equal(match().res.win, waiting);
});

test('connect 4: a row on each diagonal, and not around the edge', () => {
	const wins = (columns) => {
		const room = play(connect4);
		room.do(A, { t: 'new', id: uid(1) });
		room.do(B, { t: 'join', id: uid(1) });
		columns.forEach((c, n) => assert.ok(room.do(connect4.game.turn(room.state.games[0]), { t: 'act', id: uid(1), n, c })));
		return room.state.games[0].res !== null;
	};
	assert.ok(wins([0, 1, 1, 2, 2, 3, 2, 3, 3, 6, 3]));
	assert.ok(wins([6, 5, 5, 4, 4, 3, 4, 3, 3, 0, 3]));
	assert.ok(!wins([4, 4, 5, 5, 6, 6, 0]));
});

test('chess: rules, mate, repetition, agreed draws', () => {
	const start = () => {
		const room = play(chess);
		room.do(A, { t: 'new', id: uid(1), o: { side: 'white' } });
		room.do(B, { t: 'join', id: uid(1) });
		let n = 0;
		return { room, match: () => room.state.games[0], move: (user, m) => room.do(user, { t: 'act', id: uid(1), n, ...m }) && ++n > 0 };
	};
	let game = start();
	assert.deepEqual(game.match().d.side, [A, B]);
	assert.ok(!game.move(A, { m: 'e2e5' }));
	assert.ok(!game.move(B, { m: 'e7e5' }));
	assert.ok(game.move(A, { m: 'f2f3' }) && game.move(B, { m: 'e7e5' }) && game.move(A, { m: 'g2g4' }) && game.move(B, { m: 'd8h4' }));
	assert.deepEqual(game.match().res, { win: B, why: 'mate' });
	game = start();
	for (let i = 0; i < 2; i++) for (const [user, m] of [[A, 'g1f3'], [B, 'g8f6'], [A, 'f3g1'], [B, 'f6g8']]) assert.ok(game.move(user, { m }));
	assert.equal(game.match().res.why, 'repetition');
	game = start();
	assert.ok(game.move(A, { draw: true }));
	assert.ok(!game.move(A, { draw: true }), 'agreeing with oneself');
	assert.ok(game.move(A, { m: 'e2e4' }));
	assert.ok(game.move(B, { draw: true }));
	assert.deepEqual(game.match().res, { win: null, why: 'agreed' });
});

test('ludo: whole games of 2 to 6 end, with every token accounted for', () => {
	for (let players = 2; players <= 6; players++) {
		const room = play(ludo);
		const people = Array.from({ length: players }, (_, i) => `@p${i}:x`);
		const id = uid(1);
		assert.ok(room.do(people[0], { t: 'new', id }));
		people.slice(1).forEach((user) => assert.ok(room.do(user, { t: 'join', id })));
		assert.ok(!room.do(people[1], { t: 'start', id }));
		assert.ok(room.do(people[0], { t: 'start', id }));
		let steps = 0;
		while (room.state.games[0].st === 'on') {
			const match = room.state.games[0];
			const { d } = match;
			const op = d.die === null ? { roll: true } : { token: ludo.movable(d, d.turn, d.die).at(-1) };
			assert.ok(room.do(match.pl[d.turn], { t: 'act', id, n: match.n, ...op }, { id: `$${players}-${steps}` }));
			assert.ok(++steps < 5000);
		}
		const { d, res } = room.state.games[0];
		assert.equal(res.order.length, players);
		const winner = d.tok[people.indexOf(res.win)];
		assert.ok(winner.every((place) => place === ludo.homeOf(d.arms)));
	}
});

test('ludo: captures, safe squares, and choosing no die', () => {
	const room = play(ludo);
	room.do(A, { t: 'new', id: uid(1) });
	room.do(B, { t: 'join', id: uid(1) });
	room.do(A, { t: 'start', id: uid(1) });
	const match = room.state.games[0];
	assert.ok(!room.do(match.pl[match.d.turn], { t: 'act', id: uid(1), n: 0, roll: true }, { id: null }), 'not before it is sent');
	// B, opposite, is 26 squares on: A's 27th square is B's first after its start.
	Object.assign(match.d, { turn: 0, die: 2, tok: [[25, 5, -1, -1], [1, 0, -1, -1]] });
	ludo.game.act(match, { token: 0 }, { sender: A });
	assert.deepEqual(match.d.tok[1], [-1, 0, -1, -1]);
	assert.equal(match.d.turn, 0, 'another turn');
	Object.assign(match.d, { die: 1, tok: [[25, 5, -1, -1], [1, 0, -1, -1]] });
	ludo.game.act(match, { token: 0 }, { sender: A });
	assert.deepEqual(match.d.tok[1], [1, 0, -1, -1], 'safe on its start');
});
