import { WidgetApi } from 'matrix-widget-api';

/** The widgets' event types: `chat.estuary.widget.<name>`, for messages and the pointer state. */
export const typeOf = (name) => `chat.estuary.widget.${name}`;

/**
 * What the client put in the address. Who the user is and the theme are in the fragment, which
 * browsers never send to the server; the client adds `widgetId` and `parentUrl` to the query.
 * A placeholder the client doesn't know stays as `$name` and counts as absent.
 */
export function readAddress(href = location.href) {
	const url = new URL(href);
	const fragment = new URLSearchParams(url.hash.replace(/^#\/?\??/, ''));
	const known = (value) => (value && !value.startsWith('$') ? value : null);
	return {
		widgetId: url.searchParams.get('widgetId'),
		parentUrl: url.searchParams.get('parentUrl'),
		user: known(fragment.get('user')),
		theme: known(fragment.get('theme')),
		colors: known(fragment.get('colors'))
	};
}

/** The address to add to a room, with the client's placeholders. */
export const addressFor = (name, origin = location.origin) =>
	`${origin}/widget/${name}#?user=$matrix_user_id&theme=$org.matrix.msc2873.client_theme&colors=$chat.estuary.client_colors`;

function originOf(address) {
	const url = new URL(address);
	// Element Desktop's page is at vector://vector, whose `origin` reads "null".
	return url.origin === 'null' ? `${url.protocol}//${url.host}` : url.origin;
}

/**
 * The room, through the client's widget API. Everything else uses only this shape:
 * send, sendState, relations, state, onEvent, onState, onTheme (tests and the demo have their own).
 */
export async function connect({ name, widgetId, parentUrl, user }) {
	const type = typeOf(name);
	const api = new WidgetApi(widgetId, originOf(parentUrl));
	api.requestCapabilityToSendEvent(type);
	api.requestCapabilityToReceiveEvent(type);
	api.requestCapabilityToSendState(type, widgetId);
	api.requestCapabilityToReceiveState(type, widgetId);
	// Names, and who may change the room's settings.
	api.requestCapabilityToReceiveState('m.room.member');
	api.requestCapabilityToReceiveState('m.room.power_levels', '');
	api.requestCapabilityToReceiveState('m.room.create', '');

	const eventListeners = [];
	const stateListeners = [];
	const themeListeners = [];
	const answer = (action, handle) =>
		api.on(`action:${action}`, (request) => {
			request.preventDefault();
			api.transport.reply(request.detail, {});
			handle(request.detail.data);
		});
	/*
	 * The room's current state is what the client pushes (`update_state`): all the widget may see
	 * at first, then each change. Asking for state (`read_events`) isn't the same: it looks through
	 * the timeline the client has, which with sliding sync may well not reach back to it. Only
	 * older clients, without `update_state`, answer that from the current state.
	 */
	const current = new Map();
	let pushed;
	const firstPush = new Promise((resolve) => (pushed = resolve));
	const takeState = (event) => {
		current.set(`${event.type} ${event.state_key}`, event);
		stateListeners.forEach((listener) => listener(event));
	};
	answer('send_event', (event) => {
		if (event.state_key === undefined) eventListeners.forEach((listener) => listener(event));
		else if (!pushes) takeState(event);
	});
	answer('update_state', (data) => {
		data.state?.forEach(takeState);
		pushed();
	});
	answer('theme_change', (data) => themeListeners.forEach((listener) => listener(data)));

	const ready = new Promise((resolve) => api.once('ready', resolve));
	let pushes = true;
	api.start();
	await ready;
	pushes = (await api.getClientVersions()).includes('org.matrix.msc2762_update_state');
	// Estuary waits up to 8 seconds for the room's state before it pushes it.
	if (pushes) await Promise.race([firstPush, new Promise((resolve) => setTimeout(resolve, 12_000))]);

	return {
		me: user,
		widgetId,
		send: async (content) => (await api.sendRoomEvent(type, content)).event_id,
		sendState: async (content) => (await api.sendStateEvent(type, widgetId, content)).event_id,
		/** One page of what relates to an event, newest first. */
		relations: async (eventId, relation, from, limit = 100) => {
			const page = await api.readEventRelations(eventId, undefined, relation, type, limit, from, undefined, 'b');
			return { events: page.chunk, next: page.next_batch };
		},
		state: async (kind, key) => {
			const known = [...current.values()].filter((event) => event.type === kind && (key === undefined || event.state_key === key));
			return pushes || known.length ? known : api.readStateEvents(kind, undefined, key);
		},
		onEvent: (listener) => eventListeners.push(listener),
		onState: (listener) => stateListeners.push(listener),
		onTheme: (listener) => themeListeners.push(listener)
	};
}
