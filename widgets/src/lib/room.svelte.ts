import { isRaw } from './check.ts';
import type { Host, Raw, RoomEvent } from './types.ts';

/** `m.room.power_levels`: what each thing takes, and what each person has. */
interface Levels {
	users: Partial<Record<string, number>>;
	events: Partial<Record<string, number>>;
	users_default?: number;
	events_default?: number;
	state_default?: number;
	redact?: number;
}

/** In old rooms a level can be written as text. */
function level(value: unknown): number | undefined {
	const number = typeof value === 'string' && value.trim() ? Number(value) : value;
	return typeof number === 'number' && Number.isFinite(number) ? number : undefined;
}
const levels = (value: unknown) => (isRaw(value) ? Object.fromEntries(Object.entries(value).map(([key, each]) => [key, level(each)])) : {});
const levelsOf = (content: Raw = {}): Levels => ({
	users: levels(content.users),
	events: levels(content.events),
	users_default: level(content.users_default),
	events_default: level(content.events_default),
	state_default: level(content.state_default),
	redact: level(content.redact)
});

const nameIn = (member?: RoomEvent) => {
	const name = member?.content?.displayname;
	return typeof name === 'string' ? name.trim() : '';
};

/** Who's in the room and what they may do, from its state. */
export class Room {
	members = $state.raw(new Map<string, RoomEvent>());
	levels = $state.raw<Levels>(levelsOf());
	create = $state.raw<RoomEvent | null>(null);
	#host: Host;
	#type: string;

	constructor(host: Host, type: string) {
		this.#host = host;
		this.#type = type;
		host.onState((event) => this.#take([event]));
	}

	async load() {
		const kinds: [string, string?][] = [['m.room.member'], ['m.room.power_levels', ''], ['m.room.create', '']];
		const found = await Promise.all(kinds.map(([kind, key]) => this.#host.state(kind, key).catch((): RoomEvent[] => [])));
		this.#take(found.flat());
	}

	#take(events: RoomEvent[]) {
		let members: Map<string, RoomEvent> | null = null;
		for (const event of events) {
			if (event.type === 'm.room.member') {
				if (event.state_key === undefined) continue;
				members ??= new Map(this.members);
				members.set(event.state_key, event);
			} else if (event.type === 'm.room.power_levels') this.levels = levelsOf(event.content);
			else if (event.type === 'm.room.create') this.create = event;
		}
		if (members) this.members = members;
	}

	/** People in the room, by name. */
	joined = $derived(
		[...this.members]
			.filter(([, member]) => member.content?.membership === 'join')
			.map(([user]) => user)
			.sort((a, b) => this.name(a).localeCompare(this.name(b)))
	);

	/** Names more than one person uses, which get the user ID next to them. */
	#shared = $derived.by(() => {
		const seen = new Set<string>();
		const twice = new Set<string>();
		for (const member of this.members.values()) {
			const name = nameIn(member);
			if (seen.has(name)) twice.add(name);
			seen.add(name);
		}
		return twice;
	});

	name(user: string) {
		const name = nameIn(this.members.get(user));
		if (!name) return user.replace(/^@/, '').split(':')[0] || 'Someone';
		return this.#shared.has(name) ? `${name} (${user})` : name;
	}

	/** Someone to mention in a message (message.ts). */
	tag = (user: string) => ({ user, name: nameIn(this.members.get(user)) || this.name(user) });

	/** When someone last joined, as far as the state says. */
	lastJoin() {
		let last = 0;
		for (const member of this.members.values()) {
			const before = member.unsigned?.prev_content ?? member.prev_content;
			if (member.content?.membership === 'join' && !(isRaw(before) && before.membership === 'join'))
				last = Math.max(last, member.origin_server_ts ?? 0);
		}
		return last;
	}

	power(user: string) {
		// From room version 12 the creators outrank everyone and aren't in the levels.
		const { create } = this;
		if (create && Number(create.content?.room_version) >= 12) {
			const more = create.content?.additional_creators;
			const creators: unknown[] = [create.sender, ...(Array.isArray(more) ? more : [])];
			if (creators.includes(user)) return Infinity;
		}
		return this.levels.users[user] ?? this.levels.users_default ?? 0;
	}

	isModerator = (user: string) => this.power(user) >= (this.levels.redact ?? 50);
	canSetUp = (user: string) => this.power(user) >= (this.levels.events[this.#type] ?? this.levels.state_default ?? 50);
	canWrite = (user: string) => this.power(user) >= (this.levels.events[this.#type] ?? this.levels.events_default ?? 0);
	canTalk = (user: string) => this.power(user) >= (this.levels.events['m.room.message'] ?? this.levels.events_default ?? 0);
}
