/** Who's in the room and what they may do, from its state. */
export class Room {
	members = $state.raw(new Map());
	levels = $state.raw({});
	create = $state.raw(null);
	#host;
	#type;

	constructor(host, type) {
		this.#host = host;
		this.#type = type;
		host.onState((event) => this.#take([event]));
	}

	async load() {
		const kinds = [['m.room.member'], ['m.room.power_levels', ''], ['m.room.create', '']];
		const found = await Promise.all(kinds.map(([kind, key]) => this.#host.state(kind, key).catch(() => [])));
		this.#take(found.flat());
	}

	#take(events) {
		let members = null;
		for (const event of events) {
			if (event.type === 'm.room.member') {
				members ??= new Map(this.members);
				members.set(event.state_key, event);
			} else if (event.type === 'm.room.power_levels') this.levels = event.content ?? {};
			else if (event.type === 'm.room.create') this.create = event;
		}
		if (members) this.members = members;
	}

	/** People in the room, by name. */
	joined = $derived(
		[...this.members.values()]
			.filter((member) => member.content?.membership === 'join')
			.map((member) => member.state_key)
			.sort((a, b) => this.name(a).localeCompare(this.name(b)))
	);

	/** Names more than one person uses, which get the user ID next to them. */
	#shared = $derived.by(() => {
		const seen = new Set();
		const twice = new Set();
		for (const member of this.members.values()) {
			const name = member.content?.displayname?.trim();
			if (seen.has(name)) twice.add(name);
			seen.add(name);
		}
		return twice;
	});

	name(user) {
		const name = this.members.get(user)?.content?.displayname?.trim();
		if (!name) return user?.replace(/^@/, '').split(':')[0] || 'Someone';
		return this.#shared.has(name) ? `${name} (${user})` : name;
	}

	/** When someone last joined, as far as the state says. */
	lastJoin() {
		let last = 0;
		for (const member of this.members.values()) {
			const before = member.unsigned?.prev_content ?? member.prev_content;
			if (member.content?.membership === 'join' && before?.membership !== 'join')
				last = Math.max(last, member.origin_server_ts ?? 0);
		}
		return last;
	}

	power(user) {
		// From room version 12 the creators outrank everyone and aren't in the levels.
		const version = Number(this.create?.content?.room_version);
		if (version >= 12) {
			const creators = [this.create.sender, ...(this.create.content.additional_creators ?? [])];
			if (creators.includes(user)) return Infinity;
		}
		return this.levels.users?.[user] ?? this.levels.users_default ?? 0;
	}

	isModerator = (user) => this.power(user) >= (this.levels.redact ?? 50);
	canSetUp = (user) => this.power(user) >= (this.levels.events?.[this.#type] ?? this.levels.state_default ?? 50);
	canWrite = (user) => this.power(user) >= (this.levels.events?.[this.#type] ?? this.levels.events_default ?? 0);
}
