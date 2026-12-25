<script lang="ts">
	import Avatar from '../lib/Avatar.svelte';
	import Dialog from '../lib/Dialog.svelte';
	import Icon from '../lib/Icon.svelte';
	import Share from '../lib/Share.svelte';
	import Switch from '../lib/Switch.svelte';
	import Tell from '../lib/Tell.svelte';
	import { newId } from '../lib/check.ts';
	import { message } from '../lib/message.ts';
	import type { AppProps } from '../lib/types.ts';
	import { MAX_SPOTS, isFull, mayJoin, missing, runs, type Op, type Settings, type Slot, type State } from './model.ts';

	let { store, room, me }: AppProps<State, Op> = $props();
	const sheet = $derived(store.view);
	const running = $derived(!store.readOnly && runs(sheet, me, room.isModerator(me)));
	const mayAdd = $derived(!store.readOnly && (running || sheet.open));
	const left = $derived(missing(sheet));
	const name = (user: string) => (user === me ? 'You' : room.name(user));

	/* Signing up, or changing what one said. */
	let joining = $state<{ slot: Slot; note: string; already: boolean } | null>(null);
	let tell = $state(false);
	const told = $derived.by(() => {
		if (!joining || joining.already) return null;
		const note = joining.note.trim();
		return message(`I'm in for “${joining.slot.v}”${note ? `: ${note}` : ''} (${sheet.title}).`);
	});
	function join() {
		if (joining) store.dispatch({ t: 'in', id: joining.slot.id, note: joining.note.trim() }, tell ? told : null);
	}

	let adding = $state<{ v: string; limited: boolean; n: number } | null>(null);
	let editing = $state<{ slot: Slot; v: string; limited: boolean; n: number } | null>(null);
	let settings = $state<Settings | null>(null);
	let removing = $state<{ slot: Slot; user: string } | null>(null);
	let clearing = $state(false);
	const count = (form: { limited: boolean; n: number }) => (form.limited ? form.n : null);
	const right = (form: { v: string; limited: boolean; n: number }, least = 1) => !!form.v.trim() && (!form.limited || (Number.isInteger(form.n) && form.n >= least && form.n <= MAX_SPOTS));

	/* Times one after another. */
	const today = new Date(Date.now() - new Date().getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
	let times = $state<{ day: string; from: string; to: string; every: number; n: number } | null>(null);
	const slots = $derived.by(() => {
		if (!times?.day || !times.from || !times.to) return [];
		const { day, every } = times;
		const start = new Date(`${day}T${times.from}`).getTime();
		const end = new Date(`${day}T${times.to}`).getTime();
		const date = new Intl.DateTimeFormat(undefined, { weekday: 'short', day: 'numeric', month: 'short' }).format(start);
		const clock = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });
		const all: string[] = [];
		for (let at = start; at + every * 60_000 <= end && all.length <= 50; at += every * 60_000) all.push(`${date}, ${clock.format(at)} – ${clock.format(at + every * 60_000)}`);
		return all;
	});
	const add = (all: { v: string; n: number | null }[]) => store.dispatch({ t: 'add', slots: all.map((slot) => ({ id: newId(), ...slot })) });
	function potluck() {
		store.dispatch({ t: 'set', title: 'Who brings what', about: '', one: false, open: true });
		add([{ v: 'Main dish', n: 2 }, { v: 'Snacks', n: 3 }, { v: 'Dessert', n: 2 }, { v: 'Drinks', n: 2 }, { v: 'Plates and cups', n: 1 }]);
	}
	function addTimes() {
		if (!times) return;
		if (!sheet.slots.length) store.dispatch({ t: 'set', title: 'Pick a time', about: '', one: true, open: false });
		add(slots.map((v) => ({ v, n: times?.n ?? 1 })));
	}
	const startTimes = () => (times = { day: today, from: '10:00', to: '13:00', every: 30, n: 1 });

	const asking = () => {
		const open = sheet.slots.filter((slot) => slot.n !== null && !isFull(slot));
		return message(`${sheet.title}: we still need\n${open.map((slot) => `• ${slot.v} (${(slot.n ?? 0) - slot.who.length} more)`).join('\n')}\nSign up in the widget here.`);
	};
</script>

{#snippet amount(form: { limited: boolean; n: number }, least: number)}
	<Switch label="Only so many people" about="Off: as many as like can sign up." bind:on={form.limited} />
	{#if form.limited}<label class="stack">How many<input class="field" type="number" min={least} max={MAX_SPOTS} step="1" required bind:value={form.n} /></label>{/if}
{/snippet}

<div class="page">
	<header class="top">
		<h1>{sheet.title}</h1>
		{#if running && sheet.slots.length}<button class="icon" aria-label="Edit the sheet" onclick={() => (settings = { title: sheet.title, about: sheet.about, one: sheet.one, open: sheet.open })}><Icon name="edit" /></button>{/if}
	</header>
	{#if sheet.about}<p class="about">{sheet.about}</p>{/if}

	{#if !sheet.slots.length}
		<div class="note">
			<div class="badge"><Icon name="how_to_reg" size={36} /></div>
			<h2>Nothing to sign up for yet</h2>
			<p>{mayAdd ? 'Start from one of these, and change it as you like.' : 'It appears here once someone sets it up.'}</p>
			{#if mayAdd}
				<div class="chips starts">
					<button class="btn tonal" onclick={potluck}>Who brings what</button>
					<button class="btn tonal" onclick={startTimes}>Time slots</button>
					<button class="btn filled" onclick={() => (adding = { v: '', limited: true, n: 1 })}><Icon name="add" /> My own</button>
				</div>
			{/if}
		</div>
	{:else}
		<p class="small">{left ? `${left} more needed` : 'Nothing is missing'}{sheet.one ? ' · one for each person' : ''}</p>
		<ul class="list">
			{#each sheet.slots as slot (slot.id)}
				{@const mine = slot.who.find((other) => other.user === me)}
				<li class="slot">
					<div class="head">
						<span class="grow"><b>{slot.v}</b><br /><span class="small">{slot.n === null ? `${slot.who.length} in` : isFull(slot) ? 'Full' : `${slot.who.length} of ${slot.n}`}</span></span>
						{#if !store.readOnly && (running || slot.by === me)}
							<button class="icon" aria-label="Edit {slot.v}" onclick={() => (editing = { slot, v: slot.v, limited: slot.n !== null, n: slot.n ?? Math.max(1, slot.who.length) })}><Icon name="edit" /></button>
						{/if}
						{#if !store.readOnly && mayJoin(sheet, slot, me)}
							<button class="btn filled" onclick={() => (joining = { slot, note: '', already: false })}>Sign up</button>
						{/if}
					</div>
					{#if slot.n !== null && slot.n <= 20}
						<span class="spots" aria-hidden="true">{#each { length: slot.n } as _, i}<span class:taken={i < slot.who.length}></span>{/each}</span>
					{/if}
					{#if slot.who.length}
						<div class="chips">
							{#each slot.who as { user, note } (user)}
								{@const label = `${name(user)}${note ? `: ${note}` : ''}`}
								{#if user === me && !store.readOnly}
									<button class="chip person me" aria-label="{label}, change" onclick={() => (joining = { slot, note: mine?.note ?? '', already: true })}><Avatar {room} {user} size={24} /><span>{label}</span><Icon name="edit" size={16} /></button>
								{:else if running}
									<button class="chip person" aria-label="{label}, take off" onclick={() => (removing = { slot, user })}><Avatar {room} {user} size={24} /><span>{label}</span></button>
								{:else}
									<span class="chip person"><Avatar {room} {user} size={24} /><span>{label}</span></span>
								{/if}
							{/each}
						</div>
					{/if}
				</li>
			{/each}
		</ul>
		<div class="chips">
			{#if mayAdd}
				<button class="btn tonal" onclick={() => (adding = { v: '', limited: true, n: 1 })}><Icon name="add" /> Add</button>
				<button class="btn text" onclick={startTimes}><Icon name="schedule" /> Add times</button>
			{/if}
			{#if left}{#key left}<Share {store} label="Ask the chat" kind="text" message={asking} />{/key}{/if}
		</div>
	{/if}
</div>

{#if joining}
	{@const { slot, already } = joining}
	<Dialog title={slot.v} action={already ? 'Save' : 'Sign up'} onsubmit={join} onclose={() => (joining = null)}>
		<label class="stack">Add a note (optional)<input class="field" maxlength="100" placeholder="Paneer tikka, for 6" bind:value={joining.note} /></label>
		{#if told}<Tell {store} message={told} bind:on={tell} />{/if}
		{#snippet extra(close)}
			{#if already}<button type="button" class="btn text out" onclick={() => { store.dispatch({ t: 'out', id: slot.id, user: me }); close(); }}>I'm out</button>{/if}
		{/snippet}
	</Dialog>
{/if}
{#if adding}
	<Dialog title="Add to the sheet" action="Add" disabled={!right(adding)} onsubmit={() => adding && add([{ v: adding.v.trim(), n: count(adding) }])} onclose={() => (adding = null)}>
		<label class="stack">What<input class="field" maxlength="120" placeholder="Snacks" bind:value={adding.v} /></label>
		{@render amount(adding, 1)}
	</Dialog>
{/if}
{#if editing}
	{@const { slot } = editing}
	{@const least = Math.max(1, slot.who.length)}
	<Dialog title="Edit" action="Save" disabled={!right(editing, least)} onsubmit={() => editing && store.dispatch({ t: 'edit', id: slot.id, v: editing.v.trim(), n: count(editing) })} onclose={() => (editing = null)}>
		<label class="stack">What<input class="field" maxlength="120" bind:value={editing.v} /></label>
		{@render amount(editing, least)}
		{#snippet extra(close)}
			<button type="button" class="btn text out" onclick={() => { store.dispatch({ t: 'del', id: slot.id }); close(); }}><Icon name="delete" /> Delete</button>
		{/snippet}
	</Dialog>
{/if}
{#if times}
	<Dialog title="Time slots" action={slots.length ? `Add ${slots.length}` : 'Add'} disabled={!slots.length || slots.length > 50 || !(times.n >= 1 && times.n <= MAX_SPOTS)} onsubmit={addTimes} onclose={() => (times = null)}>
		<label class="stack">Day<input class="field" type="date" required bind:value={times.day} /></label>
		<div class="row">
			<label class="stack">From<input class="field" type="time" required bind:value={times.from} /></label>
			<label class="stack">To<input class="field" type="time" required bind:value={times.to} /></label>
		</div>
		<div class="row">
			<label class="stack">Each is<select class="field" bind:value={times.every}>{#each [10, 15, 20, 30, 45, 60, 90, 120] as minutes}<option value={minutes}>{minutes < 60 ? `${minutes} min` : minutes === 90 ? '1½ hours' : minutes === 60 ? '1 hour' : '2 hours'}</option>{/each}</select></label>
			<label class="stack">People in each<input class="field" type="number" min="1" max={MAX_SPOTS} step="1" required bind:value={times.n} /></label>
		</div>
		<p class="small">{slots.length > 50 ? 'At most 50 at once.' : slots.length ? `${slots[0]}${slots.length > 1 ? `, and ${slots.length - 1} more` : ''}` : 'The end has to be after the start.'}</p>
	</Dialog>
{/if}
{#if settings}
	<Dialog title="Edit the sheet" action="Save" disabled={!settings.title.trim()} onsubmit={() => settings && store.dispatch({ t: 'set', ...settings, title: settings.title.trim(), about: settings.about.trim() })} onclose={() => (settings = null)}>
		<label class="stack">Name<input class="field" maxlength="80" bind:value={settings.title} /></label>
		<label class="stack">Details (optional)<textarea class="field" rows="2" maxlength="500" placeholder="Saturday, 7 pm, at Zoya's" bind:value={settings.about}></textarea></label>
		<Switch label="One for each person" about="Nobody can take two." bind:on={settings.one} />
		<Switch label="Everyone can add to it" bind:on={settings.open} />
		{#snippet extra(close)}
			<button type="button" class="btn text out" onclick={() => { clearing = true; close(); }}><Icon name="delete" /> Start over</button>
		{/snippet}
	</Dialog>
{/if}
{#if removing}
	{@const { slot, user } = removing}
	<Dialog title="Take {room.name(user)} off?" action="Take off" danger onsubmit={() => store.dispatch({ t: 'out', id: slot.id, user })} onclose={() => (removing = null)}><p>From “{slot.v}”.</p></Dialog>
{/if}
{#if clearing}
	<Dialog title="Start over?" action="Delete everything" danger onsubmit={() => store.dispatch({ t: 'clear' })} onclose={() => (clearing = false)}><p>The sheet and everyone's sign-ups are deleted, for everyone.</p></Dialog>
{/if}

<style>
	.about {
		white-space: pre-line;
		overflow-wrap: anywhere;
	}
	.starts {
		justify-content: center;
	}
	.slot {
		display: grid;
		gap: 0.625rem;
		padding: 0.75rem 1rem;
	}
	.head {
		display: flex;
		align-items: center;
		gap: 0.25rem;
	}
	.grow {
		flex: 1;
		min-width: 0;
		overflow-wrap: anywhere;
		line-height: 1.3;
	}
	.spots {
		display: flex;
		gap: 3px;
	}
	.spots span {
		flex: 1;
		max-width: 3rem;
		height: 6px;
		border-radius: 3px;
		background: var(--surface-container-highest);
	}
	.spots .taken {
		background: var(--primary);
	}
	.person {
		min-width: 0;
		padding-inline-start: 0.375rem;
	}
	.person > :global(span:not(.avatar)) {
		min-width: 0;
		padding-block: 0.25rem;
		overflow-wrap: anywhere;
		text-align: start;
	}
	.slot .me {
		border-color: transparent;
		background: var(--secondary-container);
		color: var(--on-secondary-container);
	}
	.out {
		--ink: var(--error);
	}
	textarea {
		resize: vertical;
	}
</style>
