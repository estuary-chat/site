<script lang="ts">
	import Dialog from '../lib/Dialog.svelte';
	import Icon from '../lib/Icon.svelte';
	import Share from '../lib/Share.svelte';
	import Switch from '../lib/Switch.svelte';
	import { message } from '../lib/message.ts';
	import { newId } from '../lib/check.ts';
	import type { AppProps } from '../lib/types.ts';
	import Spinner from './Spinner.svelte';
	import { MAX_CHOICES, MAX_TEXT, latest, type Op, type Spin, type State, type Wheel } from './model.ts';

	let { store, room, me }: AppProps<State, Op> = $props();
	const wheels = $derived(store.view.wheels);
	// Stays on the one you're looking at, whatever the others spin.
	// svelte-ignore state_referenced_locally
	let chosen = $state(latest(store.view.wheels)?.id);
	const wheel = $derived(wheels.find(({ id }) => id === chosen) ?? latest(wheels));

	interface Form {
		id: string;
		/** Whether it's there already. */
		old: boolean;
		v: string;
		words: string;
		once: boolean;
	}
	let form = $state<Form | null>(null);
	const open = (old?: Wheel) => (form = { id: old?.id ?? newId(), old: !!old, v: old?.v ?? '', words: old?.from.join('\n') ?? '', once: old?.once ?? false });
	const lines = $derived([...new Set((form?.words ?? '').split('\n').map((line) => line.trim().slice(0, MAX_TEXT).trim()).filter(Boolean))]);
	const valid = $derived(!!form?.v.trim() && lines.length >= 2 && lines.length <= MAX_CHOICES);
	const people = $derived(room.joined.map((user) => room.name(user)));
	function save() {
		if (!form) return;
		store.dispatch({ t: 'put', id: form.id, v: form.v.trim(), from: lines, once: form.once });
		chosen = form.id;
	}
	const mayEdit = (item: Wheel) => !store.readOnly && (item.by === me || room.isModerator(me));
	const name = (user: string) => (user === me ? 'You' : room.name(user));
	const when = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
	const told = ({ v }: Wheel, { o, n }: Spin) => message(`I spun the wheel for “${v}”, with ${n} choices on it: ${o}`);
</script>

<div class="page">
	<header class="top">
		<h1>Spin the wheel</h1>
		{#if wheels.length && !store.readOnly}<button class="btn tonal" onclick={() => open()}><Icon name="add" /> New wheel</button>{/if}
	</header>

	{#if wheels.length > 1}
		<div class="chips" role="group" aria-label="Wheels">
			{#each wheels as { id, v } (id)}
				<button class="chip" aria-pressed={id === wheel?.id} onclick={() => (chosen = id)}>{v}</button>
			{/each}
		</div>
	{/if}

	{#if wheel}
		{#key wheel.id}
			<Spinner {store} {wheel} {name}>
				{#snippet title()}
					<h2>{wheel.v}</h2>
					{#if mayEdit(wheel)}<button class="icon" aria-label="Change this wheel" onclick={() => open(wheel)}><Icon name="edit" /></button>{/if}
				{/snippet}
				{#snippet share(spin: Spin)}<Share {store} message={() => told(wheel, spin)} />{/snippet}
				{#snippet earlier(spins: Spin[])}
					<h3>Earlier</h3>
					<ul class="list">
						{#each spins as { id, by, ts, o, n } (id)}
							<li class="item"><span class="grow"><b>{o}</b><br /><span class="small">{name(by)}, {when.format(ts)} · {n} choices</span></span></li>
						{/each}
					</ul>
				{/snippet}
			</Spinner>
		{/key}
		<p class="small">Nobody can choose where it stops: it follows from an ID the server gives each spin. Everyone sees every spin, also the ones done again.</p>
	{:else}
		<div class="note">
			<div class="badge"><Icon name="attractions" size={32} /></div>
			<h2>{store.readOnly ? 'No wheels yet' : 'Make the first wheel'}</h2>
			<p>Put some choices on it and let it decide: dinner, a film, whose turn it is.</p>
			{#if !store.readOnly}<button class="btn filled" onclick={() => open()}><Icon name="add" /> New wheel</button>{/if}
		</div>
	{/if}
</div>

{#if form}
	{@const { id, old } = form}
	<Dialog title={old ? 'Change the wheel' : 'New wheel'} action={old ? 'Save' : 'Make it'} disabled={!valid} onsubmit={save} onclose={() => (form = null)}>
		<label class="stack">What for<input class="field" maxlength="80" placeholder="Dinner tonight" required bind:value={form.v} /></label>
		<label class="stack">Choices, one on each line<textarea class="field" rows="6" placeholder={'Pizza\nBiryani\nDosa'} bind:value={form.words}></textarea></label>
		<div class="chips">
			{#if people.length >= 2 && people.length <= MAX_CHOICES}
				<button type="button" class="chip" onclick={() => form && (form.words = people.join('\n'))}><Icon name="group" size={16} /> Everyone here</button>
			{/if}
			<button type="button" class="chip" onclick={() => form && (form.words = 'Yes\nNo')}>Yes or No</button>
		</div>
		<p class="small" role="status">{lines.length > MAX_CHOICES ? `At most ${MAX_CHOICES} choices: these are ${lines.length}.` : lines.length < 2 ? 'At least two choices.' : `${lines.length} choices`}</p>
		<Switch label="Take off what comes up" about="So nothing comes up twice. You can put them all back." bind:on={form.once} />
		{#snippet extra(close)}
			{#if old}<button type="button" class="btn text remove" onclick={() => { store.dispatch({ t: 'del', id }); close(); }}><Icon name="delete" /> Delete</button>{/if}
		{/snippet}
	</Dialog>
{/if}

<style>
	h2 {
		flex: 1;
		min-width: 0;
		overflow-wrap: anywhere;
	}
	h3 {
		color: var(--on-surface-variant);
		font-size: 0.9375rem;
	}
	.note h2 {
		flex: none;
	}
	.chip {
		max-width: 100%;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	textarea {
		resize: vertical;
	}
	.remove {
		--ink: var(--error);
	}
</style>
