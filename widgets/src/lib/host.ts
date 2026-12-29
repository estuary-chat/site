import { UnstableApiVersion, WidgetApi, type IWidgetApiRequest } from 'matrix-widget-api';
import { isRaw } from './check.ts';
import type { Host, Raw, RoomEvent } from './types.ts';

/** The widgets' event types: `chat.estuary.widget.<name>`, for messages and the pointer state. */
export const typeOf = (name: string) => `chat.estuary.widget.${name}`;

export interface Address {
	widgetId: string | null;
	parentUrl: string | null;
	user: string | null;
	theme: string | null;
	colors: string | null;
}

/**
 * What the client put in the address. Who the user is and the theme are in the fragment, which
 * browsers never send to the server; the client adds `widgetId` and `parentUrl` to the query.
 * A placeholder the client doesn't know stays as `$name` and counts as absent.
 */
export function readAddress(href = location.href): Address {
	const url = new URL(href);
	const fragment = new URLSearchParams(url.hash.replace(/^#\/?\??/, ''));
	const known = (value: string | null) => (value && !value.startsWith('$') ? value : null);
	return {
		widgetId: url.searchParams.get('widgetId'),
		parentUrl: url.searchParams.get('parentUrl'),
		user: known(fragment.get('user')),
		theme: known(fragment.get('theme')),
		colors: known(fragment.get('colors'))
	};
}

function originOf(address: string) {
	const url = new URL(address);
	// Element Desktop's page is at vector://vector, whose `origin` reads "null".
	return url.origin === 'null' ? `${url.protocol}//${url.host}` : url.origin;
}

const isEvent = (value: unknown): value is RoomEvent => isRaw(value) && typeof value.type === 'string' && typeof value.sender === 'string';

/** The room, through the client's widget API. */
export async function connect({ type, widgetId, parentUrl, user }: { type: string; widgetId: string; parentUrl: string; user: string }): Promise<Host> {
	const api = new WidgetApi(widgetId, originOf(parentUrl));
	api.requestCapabilityToSendEvent(type);
	api.requestCapabilityToReceiveEvent(type);
	api.requestCapabilityToSendState(type, widgetId);
	api.requestCapabilityToReceiveState(type, widgetId);
	// Names, and who may change the room's settings.
	api.requestCapabilityToReceiveState('m.room.member');
	api.requestCapabilityToReceiveState('m.room.power_levels', '');
	api.requestCapabilityToReceiveState('m.room.create', '');
	// Messages in the chat, as the user (message.ts). Whoever says no just doesn't get the buttons.
	api.requestCapabilityToSendMessage('m.text');

	const eventListeners: ((event: RoomEvent) => void)[] = [];
	const stateListeners: ((event: RoomEvent) => void)[] = [];
	const themeListeners: ((data: Raw) => void)[] = [];
	const answer = (action: string, handle: (data: Raw) => void) =>
		api.on(`action:${action}`, (request: CustomEvent<IWidgetApiRequest>) => {
			request.preventDefault();
			api.transport.reply(request.detail, {});
			handle(request.detail.data);
		});
	/*
	 * The room's current state is what the client pushes (`update_state`): all the widget may see
	 * at first, then each change. Asking for state (`read_events`) isn't the same: it looks through
	 * the timeline the client has, which with sliding sync may well not reach back to it. Only
	 * older clients, without `update_state`, answer that from the current state.
	 *
	 * A change also comes as an event of the timeline (`send_event`), and Estuary up to 0.11.1 says it
	 * only that way for state its sync doesn't ask for, such as the widgets' own. So that counts, too,
	 * if it's newer: a client may show a widget old events again.
	 */
	const current = new Map<string, RoomEvent>();
	const { promise: firstPush, resolve: pushed } = Promise.withResolvers<void>();
	const isNews = (event: RoomEvent) => event.origin_server_ts > (current.get(`${event.type} ${event.state_key}`)?.origin_server_ts ?? 0);
	const takeState = (event: RoomEvent) => {
		current.set(`${event.type} ${event.state_key}`, event);
		stateListeners.forEach((listener) => listener(event));
	};
	answer('send_event', (event) => {
		if (!isEvent(event)) return;
		if (event.state_key === undefined) eventListeners.forEach((listener) => listener(event));
		else if (!pushes || isNews(event)) takeState(event);
	});
	answer('update_state', (data) => {
		if (Array.isArray(data.state)) data.state.filter(isEvent).forEach(takeState);
		pushed();
	});
	answer('theme_change', (data) => themeListeners.forEach((listener) => listener(data)));

	const ready = new Promise((resolve) => api.once('ready', resolve));
	let pushes = true;
	api.start();
	await ready;
	pushes = (await api.getClientVersions()).includes(UnstableApiVersion.MSC2762_UPDATE_STATE);
	// Estuary waits up to 8 seconds for the room's state before it pushes it.
	if (pushes) await Promise.race([firstPush, new Promise((resolve) => setTimeout(resolve, 12_000))]);

	return {
		me: user,
		widgetId,
		async send(content) {
			const { event_id: id } = await api.sendRoomEvent(type, content);
			if (!id) throw new Error("The client didn't say which event it sent");
			return id;
		},
		async sendState(content) {
			await api.sendStateEvent(type, widgetId, content);
		},
		canSay: () => api.hasCapability('org.matrix.msc2762.send.event:m.room.message#m.text'),
		async say(message) {
			await api.sendRoomEvent('m.room.message', message);
		},
		async relations(eventId, relation, from, limit = 100) {
			const page = await api.readEventRelations(eventId, undefined, relation, type, limit, from, undefined, 'b');
			return { events: page.chunk, next: page.next_batch };
		},
		async state(kind, key) {
			const known = [...current.values()].filter((event) => event.type === kind && (key === undefined || event.state_key === key));
			return pushes || known.length ? known : api.readStateEvents(kind, undefined, key);
		},
		onEvent: (listener) => void eventListeners.push(listener),
		onState: (listener) => void stateListeners.push(listener),
		onTheme: (listener) => void themeListeners.push(listener)
	};
}
