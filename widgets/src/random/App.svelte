<script lang="ts">
	import Avatar from '../lib/Avatar.svelte';
	import Icon from '../lib/Icon.svelte';
	import Share from '../lib/Share.svelte';
	import { message } from '../lib/message.ts';
	import { newId } from '../lib/check.ts';
	import type { AppProps } from '../lib/types.ts';
	import { LIMIT, MAX_FROM, MAX_OUT, type Choice, type Op, type Pick, type State } from './model.ts';

	let { store, room, me }: AppProps<State, Op> = $props();
	const picks = $derived(store.view.picks);
	const latest = $derived(picks[0]);

	let kind = $state<Pick['kind']>('people');
	const kinds: [Pick['kind'], label: string][] = [['people', 'People'], ['list', 'List'], ['number', 'Number']];
	let question = $state('');
	let words = $state('');
	let lo = $state(1);
	let hi = $state(6);
	let many = $state(1);
	// Everyone, in a room small enough; otherwise chosen one by one.
	// svelte-ignore state_referenced_locally
	let users = $state.raw<string[]>(room.joined.length <= 12 ? room.joined : []);

	const people = $derived(room.joined.slice(0, 200));
	const toggle = (user: string) => (users = users.includes(user) ? users.filter((other) => other !== user) : [...users, user]);
	const lines = $derived([...new Set(words.split('\n').map((line) => line.trim().slice(0, 60)).filter(Boolean))]);
	const numbers = $derived(Number.isInteger(lo) && Number.isInteger(hi) && lo < hi && lo >= -LIMIT && hi <= LIMIT);
	const count = $derived(kind === 'people' ? users.length : kind === 'list' ? lines.length : numbers ? hi - lo + 1 : 0);
	const most = $derived(Math.min(count, MAX_OUT));
	const valid = $derived(count >= 2 && (kind === 'number' || count <= MAX_FROM) && Number.isInteger(many) && many >= 1 && many <= most);

	let waiting = $state(false);
	// Nothing to show until the server has given it its ID.
	const busy = $derived(waiting && store.saving);
	function pick(choice: Choice) {
		waiting = true;
		store.dispatch({ t: 'pick', id: newId(), ...choice });
	}
	function start() {
		const common = { q: question.trim(), n: many };
		pick(kind === 'number' ? { ...common, kind, lo, hi } : { ...common, kind, from: kind === 'people' ? users : lines });
	}
	function again(item: Pick) {
		const common = { q: item.q, n: item.out.length };
		pick(item.kind === 'number' ? { ...common, kind: item.kind, lo: item.lo, hi: item.hi } : { ...common, kind: item.kind, from: item.from });
	}

	const name = (user: string) => (user === me ? 'You' : room.name(user));
	/** What came out, as shown; `user` if they're people. */
	const results = (item: Pick) => (item.kind === 'people' ? item.out.map((user) => ({ user, text: name(user) })) : item.out.map((value) => ({ user: null, text: String(value) })));
	const source = (item: Pick) => (item.kind === 'number' ? `${item.lo} to ${item.hi}` : `${item.from.length} ${item.kind === 'people' ? 'people' : 'choices'}`);
	const when = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
	const told = (item: Pick) => {
		const out = results(item).flatMap(({ user, text }, i) => [
			item.out.length > 1 ? `\n${i + 1}. ` : ' ',
			user === null ? text : user === me ? 'me' : room.tag(user)
		]);
		return message(`Picked at random${item.q ? ` for “${item.q}”` : ''}, from ${source(item)}:`, ...out);
	};
</script>

<div class="page">
	<header class="top"><h1>Pick at random</h1></header>

	<div aria-live="polite">
		{#if busy}
			<section class="result"><div class="spinner" role="status" aria-label="Picking"></div></section>
		{:else if latest}
			{@const out = results(latest)}
			{#key latest.id}
				<section class="result">
					{#if latest.q}<p class="for">{latest.q}</p>{/if}
					{#if out.length === 1}
						<p class="one">{#if out[0].user}<Avatar {room} user={out[0].user} size={48} />{/if}<strong>{out[0].text}</strong></p>
					{:else}
						<ol>{#each out as { text }, i}<li style:animation-delay="{Math.min(i, 10) * 90}ms">{text}</li>{/each}</ol>
					{/if}
					<p class="by">From {source(latest)}, by {latest.by === me ? 'you' : room.name(latest.by)}</p>
				</section>
			{/key}
		{/if}
	</div>
	{#if latest && !busy}
		<div class="chips">
			{#key latest.id}<Share {store} message={() => told(latest)} />{/key}
			{#if !store.readOnly}<button class="btn text" onclick={() => again(latest)}><Icon name="shuffle" /> Again</button>{/if}
		</div>
	{/if}

	{#if !store.readOnly}
		<form class="card" onsubmit={(event) => { event.preventDefault(); if (valid && !busy) start(); }}>
			<div class="seg">
				{#each kinds as [value, label]}
					<button type="button" aria-pressed={kind === value} onclick={() => { kind = value; many = 1; }}>{label}</button>
				{/each}
			</div>
			{#if kind === 'people'}
				<div class="chips" role="group" aria-label="Pick from">
					{#each people as user (user)}
						{@const on = users.includes(user)}
						<button type="button" class="chip" aria-pressed={on} onclick={() => toggle(user)}>{#if on}<Icon name="check" size={16} />{/if}{name(user)}</button>
					{/each}
				</div>
				{#if users.length > MAX_FROM}<p class="small">At most {MAX_FROM} people.</p>{/if}
			{:else if kind === 'list'}
				<label class="stack">One on each line<textarea class="field" rows="4" placeholder={'Pizza\nBiryani\nDosa'} bind:value={words}></textarea></label>
				<div class="chips">
					{#each [['Heads', 'Tails'], ['Yes', 'No']] as pair}<button type="button" class="chip" onclick={() => (words = pair.join('\n'))}>{pair.join(' or ')}</button>{/each}
				</div>
				{#if lines.length > MAX_FROM}<p class="small">At most {MAX_FROM} lines.</p>{/if}
			{:else}
				<div class="row">
					<label class="stack">From<input class="field" type="number" step="1" required bind:value={lo} /></label>
					<label class="stack">To<input class="field" type="number" step="1" required bind:value={hi} /></label>
				</div>
			{/if}
			<div class="row">
				<label class="stack wide">What for (optional)<input class="field" maxlength="100" placeholder="Who brings snacks" bind:value={question} /></label>
				<label class="stack">How many<input class="field" type="number" step="1" min="1" max={Math.max(most, 1)} required bind:value={many} /></label>
			</div>
			<div class="chips">
				<button class="btn filled" disabled={!valid || busy}><Icon name="casino" /> Pick</button>
				{#if kind !== 'number' && count >= 2 && count <= MAX_OUT && many !== count}
					<button type="button" class="btn text" onclick={() => (many = count)}>All of them, in random order</button>
				{/if}
			</div>
		</form>
	{/if}

	{#if picks.length > 1}
		<section>
			<h2>Earlier</h2>
			<ul class="list">
				{#each picks.slice(1) as item (item.id)}
					<li class="item">
						<span class="grow">
							<b>{results(item).map(({ text }) => text).join(', ')}</b><br />
							<span class="small">{item.q ? `${item.q} · ` : ''}{source(item)} · {name(item.by)}, {when.format(item.ts)}</span>
						</span>
					</li>
				{/each}
			</ul>
		</section>
	{/if}
	<p class="small">Nobody can choose what comes up: it follows from an ID the server gives each pick. Everyone sees every pick, also the ones done again.</p>
</div>

<style>
	section:not(.result) {
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
	}
	h2 {
		color: var(--on-surface-variant);
		font-size: 0.9375rem;
	}
	form {
		display: flex;
		flex-direction: column;
		gap: 1rem;
	}
	textarea {
		resize: vertical;
	}
	.wide {
		flex: 2;
	}
	.result {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 0.5rem;
		min-height: 11rem;
		padding: 1.5rem;
		border-radius: var(--radius-xl);
		background: var(--tertiary-container);
		color: var(--on-tertiary-container);
		text-align: center;
		overflow-wrap: anywhere;
	}
	.for {
		font-weight: 700;
	}
	.one {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: center;
		gap: 0.75rem;
		min-width: 0;
		animation: land 0.5s var(--spring);
	}
	strong {
		min-width: 0;
		font-size: 2.25rem;
		line-height: 1.2;
	}
	ol {
		margin: 0;
		padding-inline-start: 1.75rem;
		font-size: 1.25rem;
		font-weight: 700;
		text-align: start;
	}
	ol li {
		animation: land 0.4s var(--spring) backwards;
	}
	.by {
		font-size: 0.875rem;
	}
	@keyframes land {
		from {
			opacity: 0;
			transform: translateY(-1rem) scale(0.8);
		}
	}
</style>
