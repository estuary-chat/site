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

/** A room on a server: who sends what waits `up` ms to get there, and what's there `down` ms to reach someone. */
function server() {
	const events: RoomEvent[] = [];
	const listeners: { user: string; down: number; hear: (event: RoomEvent) => void }[] = [];
	const state: RoomEvent[] = [];
	const said: string[] = [];
	const add = (sender: string, content: Raw) => {
		const event: RoomEvent = { type: TYPE, event_id: `$${events.length}`, sender, content, origin_server_ts: Date.now() };
		events.push(event);
		return event;
	};
	/** `echo`: whether the client gives someone their own events, too. */
	const host = (user: string, { up = 0, down = 0, back = 0, echo = true, fails = (): boolean => false } = {}): Host => ({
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
			state.push({ type: TYPE, event_id: '$s', sender: user, state_key: 'w', content, origin_server_ts: 0 });
		},
		canSay: () => true,
		say: async (message: Message) => void said.push(message.body),
		relations: async (id) => ({ events: events.filter((event) => event.content?.r === id).toReversed() }),
		state: async (kind) => state.filter((event) => event.type === kind).slice(-1),
		onEvent: (hear) => void listeners.push({ user, down, hear }),
		onState() {},
		onTheme() {}
	});
	return { host, said };
}
// Only what the store asks of it.
const room = { members: new Map(), canWrite: () => true, canSetUp: (user: string) => user === '@a:x', canTalk: () => true, isModerator: () => false, lastJoin: () => 0 } as unknown as Room;
async function opened(host: Host) {
	const store = new Store<State, { v: string }>(host, room, model, TYPE);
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
