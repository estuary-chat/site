import type { Room } from './room.svelte.ts';
import type { Store } from './store.svelte.ts';

/** What comes from the room, before anything about it is checked (check.ts). */
export type Raw = Record<string, unknown>;

/** An event of the room, as far as the widgets look at one. Its content can be anything. */
export interface RoomEvent {
	type: string;
	event_id: string;
	sender: string;
	state_key?: string;
	content?: Raw;
	origin_server_ts: number;
	unsigned?: Raw;
	prev_content?: Raw;
}

/** What a change comes with: who made it and when, by the server. */
export interface Meta {
	sender: string;
	/** The event's ID; null while it's still being sent. */
	id: string | null;
	ts: number;
	moderator: boolean;
}

/** A widget's data and rules. `reduce` changes `state` in place, or throws to refuse the change. */
export interface Model<State> {
	initial(): State;
	reduce(state: State, op: Raw, meta: Meta): void;
}

/** A chat message (message.ts). */
export interface Message {
	msgtype: 'm.text';
	body: string;
	'm.mentions': { user_ids?: string[] };
	format?: 'org.matrix.custom.html';
	formatted_body?: string;
}

/** The room, as the widgets see it: through the client (host.ts) or pretended (demo.ts). */
export interface Host {
	me: string;
	widgetId: string;
	/** Sends an event of the widget's type; its ID. */
	send(content: Raw): Promise<string>;
	sendState(content: Raw): Promise<void>;
	/** Whether the user lets the widget post in the chat. */
	canSay(): boolean;
	say(message: Message): Promise<void>;
	/** One page of what relates to an event, newest first. */
	relations(eventId: string, relation: string, from?: string, limit?: number): Promise<{ events: RoomEvent[]; next?: string }>;
	state(kind: string, key?: string): Promise<RoomEvent[]>;
	onEvent(listener: (event: RoomEvent) => void): void;
	onState(listener: (event: RoomEvent) => void): void;
	onTheme(listener: (data: Raw) => void): void;
}

/** What a widget's App.svelte gets. `Op` is what it may dispatch. */
export interface AppProps<State, Op extends object> {
	store: Store<State, Op>;
	room: Room;
	me: string;
}
