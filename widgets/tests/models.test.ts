import assert from 'node:assert/strict';
import { globSync, readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';
import ts from 'typescript';
import { GROUPS, addressFor } from '../catalog.ts';
import * as availability from '../src/availability/model.ts';
import * as checklist from '../src/checklist/model.ts';
import * as chess from '../src/chess/model.ts';
import * as connect4 from '../src/connect4/model.ts';
import * as countdown from '../src/countdown/model.ts';
import * as expenses from '../src/expenses/model.ts';
import { draw } from '../src/lib/chance.ts';
import icons from '../src/lib/icons.ts';
import type { Match } from '../src/lib/matches.ts';
import { listed, message } from '../src/lib/message.ts';
import { COLORS, ROLES, parseColors } from '../src/lib/theme.ts';
import type { Meta, Model, Raw } from '../src/lib/types.ts';
import * as ludo from '../src/ludo/model.ts';
import * as random from '../src/random/model.ts';
import * as signup from '../src/signup/model.ts';
import * as snakes from '../src/snakes/model.ts';
import * as tambola from '../src/tambola/model.ts';
import * as wheel from '../src/wheel/model.ts';

const A = '@a:x';
const B = '@b:x';
const C = '@c:x';
const uid = (n: number) => n.toString(16).padStart(16, '0');

/** Plays changes as the store does: one that's refused leaves everything alone. */
function play<State>(model: Model<State>) {
	let state = model.initial();
	let count = 0;
	return {
		get state() {
			return state;
		},
		/** Whether the change was taken. */
		do(sender: string, op: Raw, meta: Partial<Meta> = {}) {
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

/** The newest match, which has begun. */
function begun<D, O, R>(state: { games: Match<D, O, R>[] }) {
	const [match] = state.games;
	assert.ok(match && match.st !== 'open');
	return match;
}

test('catalog: every widget is in the library, with its page, title, icon and pretend room', () => {
	const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
	const widgets = GROUPS.flatMap((group) => group.widgets);
	const names = widgets.map((widget) => widget.name).sort();
	const pages = readdirSync(new URL('../widget', import.meta.url)).map((file) => file.replace(/\.html$/, ''));
	const folders = readdirSync(new URL('../src', import.meta.url)).filter((folder) => folder !== 'lib');
	assert.deepEqual(names, pages.sort());
	assert.deepEqual(names, folders.sort());
	for (const { name, title, icon, about } of widgets) {
		const page = read(`widget/${name}.html`);
		assert.ok(page.includes(`<title>${title} · Estuary</title>`), `${name}: the page's title`);
		assert.ok(page.includes(`src="/src/${name}/main.ts"`), `${name}: the page's script`);
		assert.ok(read(`src/${name}/main.ts`).includes(`name: '${name}', title: '${title}'`), `${name}: main.ts`);
		assert.ok(read(`src/${name}/demo.ts`).includes('export default script'), `${name}: demo.ts`);
		assert.ok(icons[icon], `${name}: the icon`);
		assert.ok(about);
	}
});

test('types: nothing is "any", and no check is switched off', () => {
	const root = new URL('../../', import.meta.url);
	const files = globSync(['src/**/*.{ts,svelte}', 'widgets/**/*.{ts,svelte}', 'static/*.js', '*.ts'], { cwd: root });
	assert.ok(files.length > 50);
	for (const file of files) {
		const text = readFileSync(new URL(file.replaceAll('\\', '/'), root), 'utf8');
		assert.ok(!/@ts-(ignore|nocheck|expect-error)\b/.test(text), `${file}: a check switched off`);
		// Of a component: its script, and the types its snippets' parameters have.
		const code = file.endsWith('.svelte')
			? [...text.matchAll(/<script[^>]*>(.*?)<\/script>/gs)].map((match) => match[1]).join('\n') + [...text.matchAll(/{#snippet (.*)}\s*$/gm)].map((match) => `\nfunction ${match[1]} {}`).join('')
			: text;
		const visit = (node: ts.Node) => {
			assert.notEqual(node.kind, ts.SyntaxKind.AnyKeyword, `${file}: ${node.parent?.getText()}`);
			ts.forEachChild(node, visit);
		};
		visit(ts.createSourceFile(file, code, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS));
	}
});

test('colours: the whole scheme or none of it, asked for in every address', () => {
	assert.equal(ROLES.length, 29);
	const scheme = ROLES.map((_, i) => (i * 4321).toString(16).padStart(6, '0'));
	assert.deepEqual(parseColors(scheme.join('.')), scheme);
	for (const wrong of [null, '', 'red', scheme.slice(1).join('.'), [...scheme, 'ffffff'].join('.'), scheme.join(','), scheme.with(3, 'ff112233').join('.'), scheme.with(3, 'url(x)').join('.')])
		assert.equal(parseColors(wrong), null, String(wrong));
	assert.ok(addressFor('chess', 'https://example.org').endsWith(`&colors=$${COLORS}`));
});

test('messages: people are mentioned, and nobody can write HTML into one', () => {
	assert.deepEqual(message('Dinner on <b>Friday</b>'), { msgtype: 'm.text', body: 'Dinner on <b>Friday</b>', 'm.mentions': {} });
	const sent = message({ user: '@a/b:x', name: '<img src=x> & "co"' }, ', this one\'s yours: <b>milk</b>\nThanks');
	assert.equal(sent.body, '<img src=x> & "co", this one\'s yours: <b>milk</b>\nThanks');
	assert.equal(sent.formatted_body, '<a href="https://matrix.to/#/%40a%2Fb%3Ax">&lt;img src=x&gt; &amp; &quot;co&quot;</a>, this one\'s yours: &lt;b&gt;milk&lt;/b&gt;<br>Thanks');
	const tag = { user: A, name: 'A' };
	assert.deepEqual(message(tag, ' and ', tag)['m.mentions'], { user_ids: [A] });
	assert.deepEqual([listed([]), listed(['A']), listed(['A', 'B']), listed(['A', 'B', 'C'])], ['', 'A', 'A and B', 'A, B and C']);
});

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
	for (let n = 2; n < 7; n++) {
		assert.ok(availability.mayAdd(room.state, A));
		assert.ok(room.do(A, { ...poll, id: uid(n) }));
	}
	assert.ok(!availability.mayAdd(room.state, A) && !room.do(A, { ...poll, id: uid(7) }) && availability.mayAdd(room.state, B));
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
	// The last to the middle, over and over: there's always room left.
	for (let n = 0; n < 101; n++) {
		const [first, second, third] = room.state.items;
		assert.ok(room.do(B, { t: 'move', id: third.id, o: checklist.orderAt([first, second], 1) }));
		assert.deepEqual(room.state.items, [first, { ...third, o: room.state.items[1].o }, { ...second, o: room.state.items[2].o }]);
	}
	assert.deepEqual(room.state.items.map((item) => item.id), [uid(1), uid(2), uid(3)]);
	assert.ok(room.do(B, { t: 'move', id: uid(2), o: checklist.orderAt(room.state.items.filter((item) => item.id !== uid(2)), 2) }));
	assert.ok(room.do(B, { t: 'done', id: uid(3), v: true }));
	assert.equal(room.state.items[1].done, B);
	assert.ok(room.do(A, { t: 'clear' }));
	assert.equal(room.state.items.length, 2);
	let added = 0;
	for (let n = 10; n < 400; n++) if (room.do(B, { t: 'add', id: uid(n), v: 'spam' })) added++;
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
	const match = () => begun(room.state);
	const [first, second] = match().d.order;
	assert.ok(!room.do(second, { t: 'act', id, n: 0, c: 0 }));
	assert.ok(room.do(first, { t: 'act', id, n: 0, c: 0 }));
	assert.ok(!room.do(first, { t: 'act', id, n: 0, c: 1 }), 'another try at an old turn');
	for (let n = 1; n < 6; n++) assert.ok(room.do(n % 2 ? second : first, { t: 'act', id, n, c: n % 2 }));
	assert.ok(!room.do(second, { t: 'late', id, n: 6 }));
	assert.ok(room.do(first, { t: 'act', id, n: 6, c: 0 }));
	assert.deepEqual([match().st, match().res?.win, match().res?.line?.length], ['done', first, 4]);
	assert.ok(!room.do(second, { t: 'act', id, n: 7, c: 1 }));

	assert.ok(room.do(A, { t: 'new', id: uid(2) }));
	assert.ok(room.do(B, { t: 'join', id: uid(2) }));
	const waiting = match().pl.find((user) => user !== connect4.game.turn(match()));
	assert.ok(waiting && room.do(waiting, { t: 'late', id: uid(2), n: 0 }, { ts: 4 * 86_400_000 }));
	assert.equal(match().res?.win, waiting);

	for (const n of [3, 4, 5]) {
		assert.ok(connect4.hasRoom(room.state, A));
		assert.ok(room.do(A, { t: 'new', id: uid(n) }));
	}
	assert.ok(!connect4.hasRoom(room.state, A) && !room.do(A, { t: 'new', id: uid(6) }) && connect4.hasRoom(room.state, B));
	assert.ok(!room.do(B, { t: 'del', id: uid(3) }));
	assert.ok(room.do(B, { t: 'del', id: uid(3) }, { moderator: true }));
	assert.ok(connect4.hasRoom(room.state, A));
});

test('connect 4: a row on each diagonal, and not around the edge', () => {
	const wins = (columns: number[]) => {
		const room = play(connect4);
		room.do(A, { t: 'new', id: uid(1) });
		room.do(B, { t: 'join', id: uid(1) });
		columns.forEach((c, n) => assert.ok(room.do(connect4.game.turn(begun(room.state)), { t: 'act', id: uid(1), n, c })));
		return begun(room.state).res !== null;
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
		return { room, match: () => begun(room.state), move: (user: string, m: chess.Move) => room.do(user, { t: 'act', id: uid(1), n, ...m }) && ++n > 0 };
	};
	let game = start();
	assert.deepEqual(game.match().d.side, [A, B]);
	assert.ok(!game.move(A, { m: 'e2e5' }));
	assert.ok(!game.move(B, { m: 'e7e5' }));
	assert.ok(game.move(A, { m: 'f2f3' }) && game.move(B, { m: 'e7e5' }) && game.move(A, { m: 'g2g4' }) && game.move(B, { m: 'd8h4' }));
	assert.deepEqual(game.match().res, { win: B, why: 'mate' });
	game = start();
	for (let i = 0; i < 2; i++) for (const [user, m] of [[A, 'g1f3'], [B, 'g8f6'], [A, 'f3g1'], [B, 'f6g8']]) assert.ok(game.move(user, { m }));
	assert.equal(game.match().res?.why, 'repetition');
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
			const match = begun(room.state);
			const { d } = match;
			const op = d.die === null ? { roll: true } : { token: ludo.movable(d, d.turn, d.die).at(-1) };
			assert.ok(room.do(match.pl[d.turn], { t: 'act', id, n: match.n, ...op }, { id: `$${players}-${steps}` }));
			assert.ok(++steps < 5000);
		}
		const { d, res } = begun(room.state);
		assert.ok(res?.win);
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
	const match = begun(room.state);
	const meta: Meta = { sender: A, id: '$x', ts: 0, moderator: false };
	assert.ok(!room.do(match.pl[match.d.turn], { t: 'act', id: uid(1), n: 0, roll: true }, { id: null }), 'not before it is sent');
	// B, opposite, is 26 squares on: A's 27th square is B's first after its start.
	Object.assign(match.d, { turn: 0, die: 2, tok: [[25, 5, -1, -1], [1, 0, -1, -1]] });
	ludo.game.act(match, { token: 0 }, meta);
	assert.deepEqual(match.d.tok[1], [-1, 0, -1, -1]);
	assert.equal(match.d.turn, 0, 'another turn');
	Object.assign(match.d, { die: 1, tok: [[25, 5, -1, -1], [1, 0, -1, -1]] });
	ludo.game.act(match, { token: 0 }, meta);
	assert.deepEqual(match.d.tok[1], [1, 0, -1, -1], 'safe on its start');
});

test('expenses: UPI IDs are each person\'s own', () => {
	const room = play(expenses);
	assert.ok(room.do(A, { t: 'upi', v: 'ananya.k-1@okbank' }));
	assert.ok(room.do(B, { t: 'upi', v: 'kabir@upi', user: A }));
	assert.deepEqual(room.state.upi, { [A]: 'ananya.k-1@okbank', [B]: 'kabir@upi' }, "only one's own");
	for (const v of ['ananya', 'ananya@', 'ananya@example.com', 'a b@upi', '<b>x</b>@upi', '@upi', 7, undefined]) assert.ok(!room.do(A, { t: 'upi', v }), String(v));
	assert.ok(room.do(C, { t: 'upi', v: null }, { moderator: true }));
	assert.ok(room.do(A, { t: 'upi', v: 'ananya@new' }));
	assert.ok(room.do(B, { t: 'upi', v: null }));
	assert.deepEqual(room.state.upi, { [A]: 'ananya@new' });
	// Kept before there were UPI IDs.
	const old: expenses.State = { cur: 'INR', items: [] };
	expenses.reduce(old, { t: 'upi', v: 'kabir@upi' }, { sender: B, id: '$x', ts: 0, moderator: false });
	assert.deepEqual(old.upi, { [B]: 'kabir@upi' });
});

test('random: drawn from the event, no repeats, and no taking a pick back', () => {
	const room = play(random);
	const people = { t: 'pick', id: uid(1), kind: 'people', q: 'Who drives', from: [A, B, C], n: 2 };
	assert.ok(!room.do(A, people, { id: null }), 'not before it is sent');
	assert.ok(room.do(A, people, { id: '$one' }));
	const [pick] = room.state.picks;
	assert.equal(new Set<string | number>(pick.out).size, 2);
	const same = play(random);
	same.do(A, people, { id: '$one' });
	assert.deepEqual(same.state.picks[0].out, pick.out, 'the same for everyone');
	assert.ok(!room.do(A, people), 'the same id again');
	assert.ok(!room.do(A, { t: 'del', id: uid(1) }), 'its own maker');
	assert.ok(room.do(B, { t: 'del', id: uid(1) }, { moderator: true }));
	for (const wrong of [{ n: 0 }, { n: 4 }, { from: [A] }, { from: [A, A, B] }, { from: [A, 'B'] }, { kind: 'dice' }, { kind: 'number', lo: 6, hi: 6 }, { kind: 'number', lo: 1, hi: 1e9 }])
		assert.ok(!room.do(A, { ...people, ...wrong }), JSON.stringify(wrong));
	// Every number comes up, about as often as the others.
	const counts = Array<number>(6).fill(0);
	for (let i = 0; i < 6000; i++) counts[draw(`$${i}`, 6, 1)[0]]++;
	assert.ok(counts.every((count) => count > 850 && count < 1150), counts.join());
	assert.deepEqual(draw('$x', 50, 50).sort((a, b) => a - b), Array.from({ length: 50 }, (_, i) => i));
	assert.ok(room.do(A, { t: 'pick', id: uid(2), kind: 'number', lo: -3, hi: 3, n: 7 }));
	assert.deepEqual(room.state.picks[0].out.map(Number).sort((a, b) => a - b), [-3, -2, -1, 0, 1, 2, 3]);
	for (let n = 10; n < 40; n++) assert.ok(room.do(B, { ...people, id: uid(n) }));
	assert.equal(room.state.picks.length, 20, 'the last ones');
});

test('wheel: stops where the event says, the same for everyone, and nobody can take a spin back', () => {
	const room = play(wheel);
	const put = { t: 'put', id: uid(1), v: 'Dinner', from: ['Pizza', 'Dosa', 'Momos'], once: false };
	const spin = (n: number) => ({ t: 'spin', id: uid(1), s: uid(n) });
	const first = () => room.state.wheels[0];
	assert.ok(!room.do(A, spin(1)), 'no wheel yet');
	for (const wrong of [{ v: '' }, { from: ['Pizza'] }, { from: ['Pizza', ' Pizza'] }, { from: ['Pizza', ''] }, { from: ['Pizza', 5] }, { from: 'Pizza' }, { from: Array.from({ length: 41 }, (_, i) => `${i}`) }, { id: 'x' }])
		assert.ok(!room.do(A, { ...put, ...wrong }), JSON.stringify(wrong));
	assert.ok(room.do(A, put));
	assert.ok(!room.do(B, spin(1), { id: null }), 'not before it is sent');
	assert.ok(room.do(B, spin(1), { id: '$one' }), 'anyone may spin');
	assert.ok(!room.do(B, spin(1)), 'the same spin again');
	const same = play(wheel);
	same.do(A, put);
	same.do(B, spin(1), { id: '$one' });
	assert.deepEqual([same.state.wheels[0].stop, same.state.wheels[0].spins[0].o], [first().stop, first().spins[0].o]);
	// Every choice comes up, about as often as the others.
	const counts = [0, 0, 0];
	for (let i = 0; i < 6000; i++) {
		const one = play(wheel);
		one.do(A, put);
		one.do(A, spin(1), { id: `$${i}` });
		const { stop, spins } = one.state.wheels[0];
		assert.ok(stop && stop.at >= 12 && stop.at <= 88 && stop.from[stop.i] === spins[0].o);
		counts[stop.i]++;
	}
	assert.ok(counts.every((count) => count > 1850 && count < 2150), counts.join());
	// Anyone may add; only its maker and moderators change or delete it.
	assert.ok(room.do(C, { t: 'add', id: uid(1), o: 'Idli' }));
	assert.ok(!room.do(C, { t: 'add', id: uid(1), o: ' Idli ' }), 'on there already');
	assert.ok(!room.do(B, { ...put, v: 'Lunch' }));
	assert.ok(!room.do(B, { t: 'del', id: uid(1) }));
	assert.ok(room.do(B, { ...put, v: 'Lunch' }, { moderator: true }));
	assert.deepEqual([first().v, first().by, first().spins.length], ['Lunch', A, 1], 'still its maker and its spins');
	for (let n = 10; n < 40; n++) assert.ok(room.do(B, spin(n)));
	assert.equal(first().spins.length, 10, 'the last ones');
	assert.ok(room.do(A, { t: 'del', id: uid(1) }));
	assert.equal(wheel.latest(room.state.wheels), undefined);
	for (let n = 1; n <= 10; n++) assert.ok(room.do(A, { ...put, id: uid(n) }));
	assert.ok(!room.do(A, { ...put, id: uid(11) }), 'enough for one person');
	room.do(C, { t: 'spin', id: uid(4), s: uid(99) });
	assert.equal(wheel.latest(room.state.wheels)?.id, uid(4));
});

test('wheel: what comes up is taken off, and put back', () => {
	const room = play(wheel);
	const put = { t: 'put', id: uid(1), v: 'Dishes', from: ['A', 'B', 'C'], once: true };
	const first = () => room.state.wheels[0];
	room.do(A, put);
	assert.ok(!room.do(A, { t: 'back', id: uid(1) }), 'nothing to put back');
	room.do(A, { t: 'spin', id: uid(1), s: uid(1) });
	const [{ o }] = first().spins;
	assert.deepEqual(wheel.live(first()), put.from.filter((one) => one !== o));
	assert.deepEqual(wheel.face(first()), { from: put.from, stop: first().stop }, 'still shown as it stopped');
	// Changed by hand: what came up stays off, as long as it's on the wheel.
	room.do(A, { ...put, from: [...put.from, 'D'] });
	assert.deepEqual([first().off, wheel.face(first())], [[o], { from: [...put.from, 'D'].filter((one) => one !== o), stop: null }]);
	room.do(B, { t: 'spin', id: uid(1), s: uid(2) });
	room.do(B, { t: 'spin', id: uid(1), s: uid(3) });
	assert.equal(new Set(first().spins.map((spin) => spin.o)).size, 3, 'nothing twice');
	assert.equal(wheel.live(first()).length, 1);
	assert.ok(!room.do(A, { t: 'spin', id: uid(1), s: uid(4) }), 'only one left');
	room.do(A, { ...put, from: first().off });
	assert.deepEqual(first().off, [], 'never an empty wheel');
	room.do(B, { t: 'spin', id: uid(1), s: uid(5) });
	assert.ok(room.do(C, { t: 'back', id: uid(1) }));
	assert.equal(wheel.live(first()).length, 3);
});

test('wheel: the choice that came up is at the pointer', () => {
	for (const count of [2, 3, 7, 40])
		for (let i = 0; i < count; i++) {
			const part = 360 / count;
			// Where each choice begins and ends once it's turned; the pointer is at 0.
			const begins = i * part + wheel.angleOf({ from: [], i, at: 12 }, count) - 360;
			assert.ok(begins < 0 && begins + part > 0, `${i} of ${count}`);
		}
});

test('countdown: days, years, exact times, and who may change one', () => {
	const room = play(countdown);
	const now = new Date(2026, 11, 25, 15, 30).getTime();
	const put = (n: number, more: Raw) => ({ t: 'put', id: uid(n), v: `moment ${n}`, ...more });
	assert.ok(room.do(A, put(1, { day: '2026-12-26', y: false })));
	assert.ok(room.do(A, put(2, { day: '1996-02-29', y: true })));
	assert.ok(room.do(A, put(3, { at: now + 90 * 60_000 })));
	assert.ok(room.do(B, put(4, { day: '2026-12-15', y: false })));
	assert.ok(room.do(B, put(5, { day: '1990-12-25', y: true })));
	for (const wrong of [{ day: '2026-02-30' }, { day: 'soon' }, { day: 5 }, { at: 'now' }, { at: -1 }, {}]) assert.ok(!room.do(A, put(9, wrong)), JSON.stringify(wrong));
	assert.ok(!room.do(B, put(1, { day: '2027-01-01' })), "someone else's");
	assert.ok(!room.do(B, { t: 'del', id: uid(1) }));
	const words = Object.fromEntries(room.state.items.map((item) => [item.v, countdown.inWords(item, now)]));
	assert.deepEqual(words, { 'moment 1': 'tomorrow', 'moment 2': 'in 66 days', 'moment 3': 'in 1 hour', 'moment 4': '10 days ago', 'moment 5': 'today' });
	const { coming, been } = countdown.sorted(room.state.items, now);
	assert.deepEqual([coming, been].map((items) => items.map((item) => item.v.at(-1)).join('')), ['5312', '4']);
	assert.deepEqual(countdown.clock(now + 90_061_000, now), { d: 1, h: 1, m: 1, s: 1 });
	assert.ok(room.do(C, put(1, { at: now }), { moderator: true }));
	assert.equal(room.state.items[0].by, A, 'still theirs');
	assert.ok(room.do(A, { t: 'del', id: uid(1) }));
});

test('snakes and ladders: every kind of game ends, on the last square', () => {
	const kinds: Partial<snakes.Options>[] = [{}, { board: 'surprise' }, { board: 'surprise', exact: false, again: false }];
	kinds.forEach((o, kind) => {
		const room = play(snakes);
		const people = ['@a:x', '@b:x', '@c:x', '@d:x'];
		const id = uid(1);
		assert.ok(room.do(people[0], { t: 'new', id, o }));
		people.slice(1).forEach((user) => assert.ok(room.do(user, { t: 'join', id })));
		assert.ok(room.do(people[0], { t: 'start', id }, { id: `$start${kind}` }));
		const ends = begun(room.state).d.jumps.flat();
		assert.equal(new Set(ends).size, ends.length, 'no two snakes or ladders touch');
		assert.ok(ends.every((square) => square >= 1 && square <= 100));
		assert.ok(room.do(people[3], { t: 'quit', id }));
		for (let steps = 0; begun(room.state).st === 'on'; steps++) {
			const { d, pl, n } = begun(room.state);
			assert.notEqual(d.turn, 3, 'who left has no turn');
			assert.ok(!room.do(pl[d.turn], { t: 'act', id, n, roll: true }, { id: null }), 'not before it is sent');
			assert.ok(!room.do(pl[(d.turn + 1) % 3], { t: 'act', id, n, roll: true }), 'not their turn');
			assert.ok(room.do(pl[d.turn], { t: 'act', id, n, roll: true }, { id: `$${kind}-${steps}` }));
			const { last } = begun(room.state).d;
			assert.ok(last && last.to <= 100 && last.via - last.from <= last.die);
			assert.ok(steps < 3000);
		}
		const { d, res, pl } = begun(room.state);
		assert.equal(d.at[pl.indexOf(String(res?.win))], 100);
	});
	assert.ok(!play(snakes).do(A, { t: 'new', id: uid(1), o: { board: 'flat' } }));
});

test('snakes and ladders: climbing, sliding, and the exact number', () => {
	const room = play(snakes);
	room.do(A, { t: 'new', id: uid(1) });
	room.do(B, { t: 'join', id: uid(1) });
	room.do(A, { t: 'start', id: uid(1) });
	const match = begun(room.state);
	/** From `at`, with a roll of `die`. */
	const roll = (at: number, die: number, exact = true) => {
		match.o.exact = exact;
		match.res = null;
		Object.assign(match.d, { turn: 0, at: [at, 50] });
		for (let i = 0; ; i++) if (draw(`$r${i}`, 1, 1) && snakesDie(`$r${i}`) === die) return snakes.game.act(match, { roll: true }, { sender: A, id: `$r${i}`, ts: 0, moderator: false }), match.d.at[0];
	};
	const snakesDie = (event: string) => {
		const probe = structuredClone(match);
		Object.assign(probe.d, { turn: 0, at: [30, 50] });
		snakes.game.act(probe, { roll: true }, { sender: A, id: event, ts: 0, moderator: false });
		return probe.d.last?.die;
	};
	assert.equal(roll(3, 1), 14, 'up a ladder');
	assert.equal(roll(14, 2), 6, 'down a snake');
	assert.equal(roll(97, 5), 97, 'too many');
	assert.equal(roll(97, 3), 100);
	assert.deepEqual(match.res, { win: A });
	assert.equal(roll(97, 5, false), 100, 'any number that reaches it');
	assert.equal(roll(30, 6), 44);
	assert.equal(match.d.turn, 0, 'again');
	roll(30, 5);
	assert.equal(match.d.turn, 1);
});

test('tambola: tickets are proper ones', () => {
	for (let i = 0; i < 500; i++) {
		const rows = tambola.ticket(`$${i}`);
		const numbers = rows.flat().filter((number) => number !== null);
		assert.equal(new Set(numbers).size, 15);
		assert.ok(rows.every((row) => row.filter((number) => number !== null).length === 5));
		for (let column = 0; column < 9; column++) {
			const down = rows.map((row) => row[column]).filter((number) => number !== null);
			assert.ok(down.length >= 1 && down.every((number, at) => Math.min(8, Math.floor(number / 10)) === column && (at === 0 || number > down[at - 1])), JSON.stringify(rows));
		}
	}
	assert.deepEqual(tambola.ticket('$same'), tambola.ticket('$same'));
});

test('tambola: calling, claiming, sharing a prize', () => {
	const room = play(tambola);
	const id = uid(1);
	const game = () => room.state.games[0];
	let ts = 0;
	const call = (user: string, meta: Partial<Meta> = {}) => room.do(user, { t: 'call', id, n: game().called.length }, { ts: (ts += 2000), ...meta });
	assert.ok(!room.do(A, { t: 'new', id, o: { prizes: ['second'] } }), 'a second full house without a first');
	assert.ok(!room.do(A, { t: 'new', id, o: { prizes: [] } }));
	assert.ok(room.do(A, { t: 'new', id, o: { prizes: ['full', 'five', 'top', 'second'] } }, { ts }));
	assert.ok(!room.do(B, { t: 'new', id: uid(2), o: {} }), 'one at a time');
	assert.ok(!call(A), 'alone');
	for (const user of [B, C]) assert.ok(room.do(user, { t: 'join', id }));
	assert.ok(!call(B), 'not the host');
	assert.ok(!call(A, { id: null }), 'not before it is sent');
	assert.ok(call(A));
	assert.ok(!call(A, { ts: ts + 500 }), 'too fast');
	assert.ok(!room.do('@late:x', { t: 'join', id }), 'after the first number');
	assert.ok(!room.do(A, { t: 'claim', id, p: 'five' }), 'too early');
	assert.ok(call(B, { ts: (ts += tambola.AWAY + 1) }), 'the host has been away');
	// The same ticket twice, so two people have it all at once.
	game().pl[2].seed = game().pl[1].seed;
	while (game().st === 'on') {
		for (const prize of game().o.prizes)
			for (const player of game().pl) {
				const may = tambola.mayClaim(game(), prize, player);
				assert.equal(room.do(player.user, { t: 'claim', id, p: prize }), may);
				assert.ok(!room.do(player.user, { t: 'claim', id, p: prize }), 'twice');
			}
		if (game().st === 'on') assert.ok(call(A));
	}
	const { won, called } = game();
	assert.equal(new Set(called).size, called.length);
	assert.ok([won.full, won.five, won.top].some((prize) => prize?.users.join() === [B, C].join()), 'shared');
	assert.ok(won.full && won.second && won.second.at > won.full.at && !won.second.users.some((user) => won.full?.users.includes(user)));
	assert.ok(!room.do('@late:x', { t: 'claim', id, p: 'full' }));
	assert.ok(!call(A), 'over');
	assert.ok(room.do(B, { t: 'new', id: uid(2), o: { each: 3, caller: 'anyone' } }));
	assert.ok(!room.do(A, { t: 'del', id: uid(2) }));
	assert.ok(room.do(B, { t: 'del', id: uid(2) }));

	assert.ok(room.do(A, { t: 'new', id: uid(3), o: {} }, { ts }));
	assert.ok(room.do(B, { t: 'join', id: uid(3) }, { ts }));
	const begin = (user: string, after: number) => room.do(user, { t: 'call', id: uid(3), n: 0 }, { ts: ts + after });
	assert.ok(!begin(B, tambola.AWAY + 1), 'people may still be coming');
	assert.ok(!begin(C, tambola.UNBEGUN + 1), 'not playing');
	assert.ok(begin(B, tambola.UNBEGUN + 1), 'the host never began');
	assert.equal(game().st, 'on');
});

test('sign-up sheet: places, limits, and who may change what', () => {
	const room = play(signup);
	const settings = { title: 'Dinner', about: '', one: false, open: true };
	const slot = (n: number) => room.state.slots.find((other) => other.id === uid(n));
	assert.ok(room.do(A, { t: 'set', ...settings }));
	assert.ok(!room.do(B, { t: 'set', ...settings, title: 'Mine now' }));
	assert.ok(room.do(A, { t: 'add', slots: [{ id: uid(1), v: 'Snacks', n: 1 }, { id: uid(2), v: 'Music', n: null }] }));
	assert.ok(!room.do(A, { t: 'add', slots: [{ id: uid(3), v: 'Fine', n: 1 }, { id: uid(1), v: 'Again', n: 1 }] }), 'all or nothing');
	assert.equal(slot(3), undefined);
	for (const wrong of [{ v: '', n: 1 }, { v: 'x', n: 0 }, { v: 'x', n: 100 }, { v: 'x' }, { v: 7, n: 1 }]) assert.ok(!room.do(A, { t: 'add', slots: [{ id: uid(9), ...wrong }] }), JSON.stringify(wrong));
	assert.ok(room.do(B, { t: 'in', id: uid(1), note: 'Samosas' }));
	assert.ok(!room.do(C, { t: 'in', id: uid(1), note: '' }), 'full');
	assert.ok(room.do(B, { t: 'in', id: uid(1), note: 'Kachori' }), 'changing the note');
	assert.deepEqual(slot(1)?.who, [{ user: B, note: 'Kachori' }]);
	assert.ok(!room.do(C, { t: 'out', id: uid(1), user: B }), 'someone else');
	assert.ok(!room.do(B, { t: 'edit', id: uid(1), v: 'Starters', n: 2 }), "someone else's");
	assert.ok(room.do(A, { t: 'edit', id: uid(1), v: 'Starters', n: 2 }));
	assert.ok(room.do(C, { t: 'in', id: uid(1), note: '' }));
	assert.ok(!room.do(A, { t: 'edit', id: uid(1), v: 'Starters', n: 1 }), 'fewer than are in');
	assert.equal(signup.missing(room.state), 0);
	assert.ok(room.do(A, { t: 'set', ...settings, one: true, open: false }));
	assert.ok(!room.do(B, { t: 'in', id: uid(2), note: '' }), 'one each');
	assert.ok(!room.do(B, { t: 'add', slots: [{ id: uid(4), v: 'Mine', n: 1 }] }), 'closed to others');
	assert.ok(room.do(A, { t: 'out', id: uid(1), user: B }), 'whoever runs it');
	assert.ok(room.do(B, { t: 'in', id: uid(2), note: '' }));
	assert.equal(signup.missing(room.state), 1);
	assert.ok(!room.do(B, { t: 'clear' }));
	assert.ok(room.do(C, { t: 'clear' }, { moderator: true }));
	assert.deepEqual(room.state, signup.initial());
});
