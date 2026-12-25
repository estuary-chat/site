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
import icons from '../src/lib/icons.ts';
import type { Match } from '../src/lib/matches.ts';
import { listed, message } from '../src/lib/message.ts';
import { COLORS, ROLES, parseColors } from '../src/lib/theme.ts';
import type { Meta, Model, Raw } from '../src/lib/types.ts';
import * as ludo from '../src/ludo/model.ts';
import * as random from '../src/random/model.ts';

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
	for (let i = 0; i < 6000; i++) counts[random.draw(`$${i}`, 6, 1)[0]]++;
	assert.ok(counts.every((count) => count > 850 && count < 1150), counts.join());
	assert.deepEqual(random.draw('$x', 50, 50).sort((a, b) => a - b), Array.from({ length: 50 }, (_, i) => i));
	assert.ok(room.do(A, { t: 'pick', id: uid(2), kind: 'number', lo: -3, hi: 3, n: 7 }));
	assert.deepEqual(room.state.picks[0].out.map(Number).sort((a, b) => a - b), [-3, -2, -1, 0, 1, 2, 3]);
	for (let n = 10; n < 40; n++) assert.ok(room.do(B, { ...people, id: uid(n) }));
	assert.equal(room.state.picks.length, 20, 'the last ones');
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
