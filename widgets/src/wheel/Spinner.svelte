<script lang="ts">
	/* One wheel: spinning it, what came up, adding a choice, and what came up before. */
	import type { Snippet } from 'svelte';
	import Icon from '../lib/Icon.svelte';
	import { newId } from '../lib/check.ts';
	import type { AppProps } from '../lib/types.ts';
	import Disc from './Disc.svelte';
	import { MAX_CHOICES, MAX_TEXT, face, live, type Op, type Spin, type State, type Wheel } from './model.ts';

	interface Props extends Pick<AppProps<State, Op>, 'store'> {
		wheel: Wheel;
		name: (user: string) => string;
		title: Snippet;
		share: Snippet<[spin: Spin]>;
		earlier: Snippet<[spins: Spin[]]>;
	}
	let { store, wheel, name, title, share, earlier }: Props = $props();

	const spin = $derived(wheel.spins.at(0));
	const now = $derived(live(wheel));
	/** Your own spin on its way: nothing to stop at until the server has given it its ID. */
	let sent = $state<string | null>(null);
	const waiting = $derived(!!sent && store.saving && spin?.id !== sent);
	$effect(() => {
		if (!store.saving) sent = null;
	});
	/** The last spin that has been seen to its end: what came up isn't told before. */
	// svelte-ignore state_referenced_locally
	let ended = $state(wheel.spins.at(0)?.id);
	const turning = $derived(waiting || spin?.id !== ended);
	const drawn = $derived(waiting ? { from: now, stop: null } : face(wheel));
	const before = $derived(waiting ? wheel.spins : wheel.spins.slice(1));

	const maySpin = $derived(!store.readOnly && now.length >= 2);
	function start() {
		if (turning || !maySpin) return;
		sent = newId();
		store.dispatch({ t: 'spin', id: wheel.id, s: sent });
	}
	const stopped = () => (ended = spin?.id);

	let more = $state('');
	const added = $derived(more.trim());
	const has = $derived(wheel.from.includes(added));
	function add() {
		if (!added || has) return;
		store.dispatch({ t: 'add', id: wheel.id, o: added });
		more = '';
	}
</script>

<section class="card">
	<div class="title">{@render title()}</div>
	<!-- The wheel can be tapped too: on a phone the button may be further down. -->
	<button type="button" class="disc" disabled={!maySpin} aria-label="Spin the wheel: {drawn.from.join(', ')}" onclick={start}>
		<Disc from={drawn.from} stop={drawn.stop} spin={spin?.id ?? null} {waiting} lit={!turning} onstop={stopped} />
	</button>
	<div class="came" aria-live="polite">
		{#if turning}
			<p class="small">{waiting || spin?.by === undefined ? 'Spinning…' : `${name(spin.by)} spun it…`}</p>
		{:else if spin}
			{#key spin.id}<strong>{spin.o}</strong>{/key}
			<p class="small">{name(spin.by)} spun it, with {spin.n} choices</p>
		{:else}
			<p class="small">{now.length} choices. It hasn't been spun yet.</p>
		{/if}
	</div>
	<div class="chips buttons">
		{#if maySpin}
			<button class="btn filled spin" disabled={turning} onclick={start}><Icon name="attractions" /> {spin ? 'Spin again' : 'Spin'}</button>
		{/if}
		{#if spin && !turning}{#key spin.id}{@render share(spin)}{/key}{/if}
	</div>
	{#if wheel.off.length && !turning}
		<p class="small off">
			<span>{now.length === 1 ? `Only “${now[0]}” is left.` : `Taken off: ${wheel.off.join(', ')}.`}</span>
			{#if !store.readOnly}<button class="btn text" onclick={() => store.dispatch({ t: 'back', id: wheel.id })}>Put {wheel.off.length === 1 ? 'it' : 'them'} back</button>{/if}
		</p>
	{/if}
	{#if !store.readOnly && wheel.from.length < MAX_CHOICES}
		<form onsubmit={(event) => { event.preventDefault(); add(); }}>
			<input class="field" maxlength={MAX_TEXT} placeholder="Add a choice" aria-label="Add a choice" disabled={turning} bind:value={more} />
			<button class="btn quiet" disabled={turning || !added || has}>{has ? "It's on there" : 'Add'}</button>
		</form>
	{/if}
</section>

{#if before.length}
	<section class="earlier">{@render earlier(before)}</section>
{/if}

<style>
	.card {
		display: flex;
		flex-direction: column;
		gap: 1rem;
	}
	.title {
		display: flex;
		align-items: center;
		min-height: 2.75rem;
	}
	.disc {
		width: min(100%, 26rem);
		margin-inline: auto;
		padding: 0;
		border-radius: 50%;
	}
	/* As high with a result as without, so the button stays where it is. */
	.came {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 0.25rem;
		min-height: 4.5rem;
		text-align: center;
		overflow-wrap: anywhere;
	}
	strong {
		max-width: 100%;
		font-size: 2rem;
		line-height: 1.2;
		animation: land 0.5s var(--spring);
	}
	.buttons {
		justify-content: center;
	}
	.off {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: center;
		text-align: center;
		overflow-wrap: anywhere;
	}
	form {
		display: flex;
		gap: 0.5rem;
	}
	form .field {
		flex: 1;
		min-width: 0;
	}
	form .btn {
		flex: none;
		min-height: 3rem;
	}
	.earlier {
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
	}
	@keyframes land {
		from {
			opacity: 0;
			transform: translateY(-1rem) scale(0.8);
		}
	}
</style>
