import assert from 'node:assert/strict';
import test from 'node:test';
import { isRaw } from '../src/lib/check.ts';
import type { Raw, RoomEvent } from '../src/lib/types.ts';

const TYPE = 'chat.estuary.widget.test';

/** The page a widget is in, with a client around it that says what it can do and takes what it's told to send. */
function client(versions: string[]) {
	const hearing: ((event: { data: Raw; origin: string }) => void)[] = [];
	const push = (data: Raw) => hearing.forEach((hear) => hear({ data, origin: 'https://client.example' }));
	const postMessage = (message: unknown) => {
		if (isRaw(message) && message.api === 'fromWidget' && !message.response)
			setTimeout(() => push({ ...message, response: message.action === 'supported_api_versions' ? { supported_versions: versions } : {} }));
	};
	Object.assign(globalThis, { parent: { postMessage }, addEventListener: (_: string, hear: (typeof hearing)[0]) => hearing.push(hear) });
	let sent = 0;
	return (action: string, data: Raw) => push({ api: 'toWidget', widgetId: 'w', requestId: `c${sent++}`, action, data });
}
const pointer = (root: string, ts: number): RoomEvent => ({ type: TYPE, event_id: `$${root}`, sender: '@a:x', state_key: 'w', content: { root }, origin_server_ts: ts });

test('host: hears that the data was moved, whichever way the client says it', async (t) => {
	t.mock.method(console, 'log', () => {});
	const { connect } = await import('../src/lib/host.ts');
	const tell = client(['org.matrix.msc2762_update_state']);
	const connecting = connect({ type: TYPE, widgetId: 'w', parentUrl: 'https://client.example', user: '@a:x' });
	tell('capabilities', {});
	tell('notify_capabilities', { requested: [], approved: [] });
	setTimeout(() => tell('update_state', { state: [pointer('first', 1000)] }), 20);
	const host = await connecting;
	const heard: unknown[] = [];
	host.onState((event) => heard.push(event.content?.root));
	const now = async () => (await host.state(TYPE, 'w')).map((event) => event.content?.root);
	assert.deepEqual(await now(), ['first']);

	// Estuary up to 0.11.1: as an event of the timeline.
	tell('send_event', { ...pointer('second', 2000) });
	assert.deepEqual(await now(), ['second']);
	// Shown again, as after a break in the sync: old news.
	tell('send_event', { ...pointer('first', 1000) });
	tell('send_event', { ...pointer('second', 2000) });
	assert.deepEqual(await now(), ['second']);
	// Element Web: as the state it now is, which always counts.
	tell('update_state', { state: [pointer('third', 1500)] });
	assert.deepEqual(await now(), ['third']);
	assert.deepEqual(heard, ['second', 'third']);
});
