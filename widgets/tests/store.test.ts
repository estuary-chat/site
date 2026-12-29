import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks, stripTypeScriptTypes } from 'node:module';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { compileModule } from 'svelte/compiler';
import { must } from '../src/lib/check.ts';
import type { Room } from '../src/lib/room.svelte.ts';
import type { Host, Message, Model, Raw, RoomEvent } from '../src/lib/types.ts';

// Node can't read Svelte's own files by itself.
registerHooks({
	load(url, context, next) {
		if (!url.endsWith('.svelte.ts')) return next(url, context);
		const source = stripTypeScriptTypes(readFileSync(fileURLToPath(url), 'utf8'));
		return { format: 'module', source: compileModule(source, { filename: fileURLToPath(url) }).js.code, shortCircuit: true };
	}
});
const { Store } = await import('../src/lib/store.svelte.ts');

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const TYPE = 'chat.estuary.widget.test';

/** The data: one list everyone adds to, but only while it's shorter than four. */
interface State {
	list: string[];
}
const model: Model<State> = {
	initial: () => ({ list: [] }),
	reduce(state, op) {
		must(typeof op.v === 'string' && state.list.length < 4);
		state.list.push(op.v);
	}
};

/** The same, but each says which place it's for: what's missing before it makes it not fit. */
const numbered: Model<State> = {
	initial: () => ({ list: [] }),
	reduce(state, op) {
		must(typeof op.v === 'string' && op.n === state.list.length);
		state.list.push(op.v);
	}
};

/** A room on a server: who sends what waits `up` ms to get there, and what's there `down` ms to reach someone. */
function server() {
	const events: RoomEvent[] = [];
	const listeners: { user: string; down: number; hear: (event: RoomEvent) => void }[] = [];
	const tellers: ((event: RoomEvent) => void)[] = [];
	const state: RoomEvent[] = [];
	const said: string[] = [];
	const add = (sender: string, content: Raw) => {
		const event: RoomEvent = { type: TYPE, event_id: `$${events.length}`, sender, content, origin_server_ts: Date.now() };
		events.push(event);
		return event;
	};
	/**
	 * `echo`: whether the client gives someone their own events, too. `tells`: whether it says that the
	 * room's state has changed; if not, the widget knows it as it was at first. `misses`: what gets lost on the way.
	 */
	const host = (user: string, { up = 0, down = 0, back = 0, echo = true, tells = true, fails = (): boolean => false, misses = (_: RoomEvent): boolean => false } = {}): Host => {
		const first = state.slice(-1);
		return {
			me: user,
			widgetId: 'w',
			async send(content) {
				await sleep(up);
				if (fails()) throw new Error('no connection');
				const event = add(user, content);
				for (const each of listeners) if (echo || each.user !== user) setTimeout(() => each.hear(event), each.down);
				await sleep(back);
				return event.event_id;
			},
			async sendState(content) {
				const event = { type: TYPE, event_id: `$s${state.length}`, sender: user, state_key: 'w', content, origin_server_ts: Date.now() };
				state.push(event);
				for (const tell of tellers) setTimeout(() => tell(event));
			},
			canSay: () => true,
			say: async (message: Message) => void said.push(message.body),
			relations: async (id, _relation, _from, limit = Infinity) => ({ events: events.filter((event) => event.content?.r === id).toReversed().slice(0, limit) }),
			state: async (kind) => (tells ? state : first).filter((event) => event.type === kind).slice(-1),
			onEvent: (hear) => void listeners.push({ user, down, hear: (event) => misses(event) || hear(event) }),
			onState: (tell) => void (tells && tellers.push(tell)),
			onTheme() {}
		};
	};
	/** How often the data has been moved. */
	const moves = () => state.length - 1;
	return { host, said, events, moves };
}
let joined = 0;
// Only what the store asks of it. The A's may set it up.
const room = { members: new Map(), canWrite: () => true, canSetUp: (user: string) => user.startsWith('@a'), canTalk: () => true, isModerator: () => false, lastJoin: () => joined } as unknown as Room;
async function opened(host: Host, rules = model) {
	const store = new Store<State, { v: string; n?: number }>(host, room, rules, TYPE);
	await store.load();
	assert.equal(store.status, 'ready');
	return store;
}
const message = (body: string): Message => ({ msgtype: 'm.text', body, 'm.mentions': {} });

test('store: changes that cross end up in the same order for everyone', async () => {
	const { host } = server();
	// A's arrives first, but B hears of it only after their own was sent.
	const a = await opened(host('@a:x', { up: 10, down: 20 }));
	const b = await opened(host('@b:x', { up: 20, down: 60 }));
	a.dispatch({ v: 'from a' });
	b.dispatch({ v: 'from b' });
	assert.deepEqual([a.view.list, b.view.list], [['from a'], ['from b']], 'their own shows at once');
	assert.ok(b.saving);
	await sleep(150);
	assert.deepEqual([a.view.list, b.view.list], [['from a', 'from b'], ['from a', 'from b']]);
	assert.ok(!a.saving && !b.saving);
});

test('store: a message is posted only for a change that counted', async () => {
	const { host, said } = server();
	const a = await opened(host('@a:x', { up: 5 }));
	const b = await opened(host('@b:x', { up: 20, down: 40 }));
	for (const v of ['1', '2', '3']) a.dispatch({ v });
	await sleep(80);
	// One place left, and both want it.
	a.dispatch({ v: 'a' }, message('a is in'));
	b.dispatch({ v: 'b' }, message('b is in'));
	await sleep(150);
	assert.deepEqual([a.view.list.at(-1), b.view.list.at(-1)], ['a', 'a']);
	assert.deepEqual(said, ['a is in']);
});

test("store: works with a client that doesn't give widgets their own events", async (t) => {
	const { host } = server();
	const a = await opened(host('@a:x', { echo: false }));
	const b = await opened(host('@b:x'));
	t.mock.timers.enable({ apis: ['setTimeout'] });
	const pass = async (ms: number) => {
		for (let i = 0; i < 20; i++) await Promise.resolve();
		t.mock.timers.tick(ms);
		for (let i = 0; i < 20; i++) await Promise.resolve();
	};
	a.dispatch({ v: '1' });
	await pass(1);
	await pass(1);
	await pass(1);
	assert.ok(a.saving, 'waits for it at first');
	await pass(8000);
	assert.ok(!a.saving && b.view.list.length === 1);
	a.dispatch({ v: '2' });
	await pass(1);
	await pass(1);
	await pass(1);
	assert.ok(!a.saving, 'and then no more');
	assert.deepEqual(a.view.list, ['1', '2']);
});

test("store: what the widget does by itself doesn't count as the user's, nor ask them to try again", async (t) => {
	const { host } = server();
	let down = false;
	const a = await opened(host('@a:x', { fails: () => down }));
	a.dispatch({ v: 'x' }, null, true);
	assert.deepEqual([a.saving, a.busy], [false, true]);
	await sleep(20);
	assert.ok(!a.busy);
	down = true;
	t.mock.timers.enable({ apis: ['setTimeout'] });
	t.mock.method(console, 'error', () => {});
	for (const byItself of [true, false]) {
		a.dispatch({ v: 'y' }, null, byItself);
		for (let i = 0; i < 12; i++) {
			for (let j = 0; j < 20; j++) await Promise.resolve();
			t.mock.timers.tick(9000);
		}
		for (let j = 0; j < 20; j++) await Promise.resolve();
		assert.ok(!a.busy);
		assert.equal(a.failed.length, byItself ? 0 : 1);
	}
});

/** Someone joined the room: whoever may moves the data, for them to read it. At once, not some seconds later. */
async function someoneJoins(t: test.TestContext, ...stores: Awaited<ReturnType<typeof opened>>[]) {
	t.mock.method(Math, 'random', () => 0);
	joined = Date.now() + 1;
	await sleep(5);
	await Promise.all(stores.map((store) => store.load()));
	await sleep(1300);
}
const lists = (...stores: Awaited<ReturnType<typeof opened>>[]) => stores.map((store) => store.view.list.join(''));

test("store: nobody goes back when the data was moved and their client doesn't say so", async (t) => {
	const { host, moves } = server();
	const a = await opened(host('@a:x'));
	// Both have to be set up before the clients that never say what changes.
	const b = await opened(host('@a2:x', { tells: false }), numbered);
	const c = await opened(host('@c:x', { tells: false }), numbered);
	const d = await opened(host('@d:x'), numbered);
	const all = [b, c, d];
	b.dispatch({ v: '1', n: 0 });
	await sleep(40);
	await someoneJoins(t, b);
	assert.equal(moves(), 1);
	d.dispatch({ v: '2', n: 1 });
	await sleep(40);
	c.dispatch({ v: '3', n: 2 });
	await sleep(400);
	assert.deepEqual(lists(...all), ['123', '123', '123']);
	// Read again, as when someone comes back to the app.
	await Promise.all(all.map((store) => store.load()));
	await sleep(1300);
	assert.deepEqual(lists(...all), ['123', '123', '123']);
	assert.equal(moves(), 1, "and it isn't moved again for the same reason");
	assert.equal(a.status, 'ready');
	// Someone new finds it, too.
	assert.deepEqual(lists(await opened(host('@e:x'), numbered)), ['123']);
});

test('store: when two move the data at once, everyone ends up in the same place', async (t) => {
	const { host, moves, events } = server();
	const a = await opened(host('@a:x', { up: 5, down: 15 }), numbered);
	const b = await opened(host('@a2:x', { up: 5, down: 15 }), numbered);
	const c = await opened(host('@c:x', { down: 5 }), numbered);
	a.dispatch({ v: '1', n: 0 });
	await sleep(60);
	await someoneJoins(t, a, b);
	await sleep(500);
	assert.equal(events.filter((event) => event.content?.k === 'moved').length, 2, 'both did');
	assert.equal(moves(), 1, 'and one counts');
	b.dispatch({ v: '2', n: 1 });
	await sleep(60);
	c.dispatch({ v: '3', n: 2 });
	await sleep(60);
	a.dispatch({ v: '4', n: 3 });
	await sleep(60);
	assert.deepEqual(lists(a, b, c), ['1234', '1234', '1234']);
	await Promise.all([a, b, c].map((store) => store.load()));
	assert.deepEqual(lists(a, b, c, await opened(host('@e:x'), numbered)), ['1234', '1234', '1234', '1234']);
});

test('store: a change that got lost is read again, also before the data is moved', async (t) => {
	const { host, moves } = server();
	let losing = false;
	const a = await opened(host('@a:x', { misses: () => losing }), numbered);
	const b = await opened(host('@b:x'), numbered);
	const say = async (v: string) => {
		b.dispatch({ v, n: b.view.list.length });
		await sleep(30);
	};
	await say('1');
	losing = true;
	await say('2');
	losing = false;
	await say('3');
	assert.deepEqual(lists(a, b), ['1', '123'], "3 doesn't fit without 2");
	await sleep(1200);
	assert.deepEqual(lists(a, b), ['123', '123']);
	losing = true;
	await say('4');
	losing = false;
	await someoneJoins(t, a);
	assert.equal(moves(), 1);
	assert.deepEqual(lists(a, b, await opened(host('@e:x'), numbered)), ['1234', '1234', '1234']);
});

test("store: what can't be read is never moved, as it would be gone for everyone", async (t) => {
	const { host, moves } = server();
	const real = host('@a:x');
	const b = await opened({ ...real }, numbered);
	// A can't decrypt the second change.
	const blind = (events: RoomEvent[]) => events.filter((event) => !String(event.content?.d).includes('"2"'));
	const a = await opened({ ...host('@a2:x', { misses: (event) => !blind([event]).length }), relations: async (...asked) => ({ events: blind((await real.relations(...asked)).events) }) }, numbered);
	t.mock.method(console, 'error', () => {});
	for (const v of ['1', '2', '3', '4', '5']) {
		b.dispatch({ v, n: b.view.list.length });
		await sleep(20);
	}
	assert.deepEqual(lists(a, b), ['1', '12345']);
	await someoneJoins(t, a);
	assert.equal(moves(), 0);
	assert.deepEqual(lists(a, b), ['1', '12345']);
});

test('store: a note counts only from someone who may move the data', async () => {
	const { host, events } = server();
	const a = await opened(host('@a:x'), numbered);
	const b = host('@b:x');
	a.dispatch({ v: '1', n: 0 });
	await sleep(30);
	const root = events.find((event) => event.content?.k === 'root')!.event_id;
	const fake = await b.send({ v: 1, k: 'root' });
	const snap = await b.send({ v: 1, k: 'snap', r: fake, d: '{"state":{"list":["fake"]},"seen":[]}' });
	await b.send({ v: 1, k: 'moved', r: root, root: fake, snap: [snap], prev: root, joined: 0 });
	await sleep(400);
	await a.load();
	assert.deepEqual(lists(a, await opened(host('@c:x'), numbered)), ['1', '1']);
});
