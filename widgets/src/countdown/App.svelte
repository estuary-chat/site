<script lang="ts">
	import Dialog from '../lib/Dialog.svelte';
	import Icon from '../lib/Icon.svelte';
	import Share from '../lib/Share.svelte';
	import { message } from '../lib/message.ts';
	import { newId } from '../lib/check.ts';
	import type { AppProps } from '../lib/types.ts';
	import { clock, daysUntil, inWords, isPast, momentOf, sorted, type Item, type Op, type State } from './model.ts';

	let { store, room, me }: AppProps<State, Op> = $props();
	const items = $derived(store.view.items);
	let now = $state(Date.now());
	const lists = $derived(sorted(items, now));
	const next = $derived(lists.coming.at(0));

	// Every second only while seconds show.
	const ticking = $derived(next?.at !== undefined);
	$effect(() => {
		const timer = setInterval(() => (now = Date.now()), ticking ? 1000 : 20_000);
		return () => clearInterval(timer);
	});

	const dayFormat = new Intl.DateTimeFormat(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
	const timeFormat = new Intl.DateTimeFormat(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });
	const zoneFormat = new Intl.DateTimeFormat(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short' });
	const date = (item: Item, format = timeFormat) => (item.day !== undefined ? dayFormat : format).format(momentOf(item, now));

	interface Form {
		id: string;
		by: string;
		/** Whether it's there already. */
		old: boolean;
		v: string;
		date: string;
		/** Empty for the whole day. */
		time: string;
		y: boolean;
	}
	let form = $state<Form | null>(null);
	const two = (value: number) => String(value).padStart(2, '0');
	function open(item?: Item) {
		const at = item?.at === undefined ? null : new Date(item.at);
		form = {
			id: item?.id ?? newId(),
			by: item?.by ?? me,
			old: !!item,
			v: item?.v ?? '',
			date: item?.day ?? (at ? `${at.getFullYear()}-${two(at.getMonth() + 1)}-${two(at.getDate())}` : ''),
			time: at ? `${two(at.getHours())}:${two(at.getMinutes())}` : '',
			y: item?.y ?? false
		};
	}
	const moment = $derived(form?.date ? new Date(`${form.date}T${form.time || '00:00'}`).getTime() : NaN);
	const valid = $derived(form?.v.trim() && moment >= 0 && moment < 4_102_444_800_000);
	const save = () => form && store.dispatch({ t: 'put', id: form.id, v: form.v.trim(), ...(form.time ? { at: moment } : { day: form.date, y: form.y }) });
	const mayEdit = (item: Item) => !store.readOnly && (item.by === me || room.isModerator(me));
	const told = (item: Item) => message(`“${item.v}” ${isPast(item, now) ? 'was' : 'is'} ${inWords(item, now)}: ${date(item, zoneFormat)}.`);
</script>

{#snippet row(item: Item)}
	<li>
		<button class="item" disabled={!mayEdit(item)} onclick={() => open(item)}>
			<span class="grow"><b>{item.v}</b><br /><span class="small">{date(item)}{item.y ? ', every year' : ''}</span></span>
			<b class="when">{inWords(item, now)}</b>
		</button>
	</li>
{/snippet}

<div class="page">
	<header class="top">
		<h1>Countdown</h1>
		{#if items.length && !store.readOnly}<button class="btn filled" onclick={() => open()}><Icon name="add" /> Add</button>{/if}
	</header>

	{#if next}
		<section class="next">
			<p class="what">{next.v}</p>
			{#if next.day !== undefined}
				{@const days = daysUntil(next, now)}
				{#if days === 0}<strong>Today!</strong>{:else}<strong>{days}</strong><span>{days === 1 ? 'day' : 'days'} to go</span>{/if}
			{:else}
				{@const left = clock(next.at, now)}
				{@const parts = [{ value: left.d, unit: 'days' }, { value: left.h, unit: 'hours' }, { value: left.m, unit: 'min' }, { value: left.s, unit: 'sec' }]}
				<div class="clock" role="timer" aria-label={inWords(next, now)}>
					{#each parts as { value, unit }, i (unit)}
						{#if i > 0 || value > 0}<span aria-hidden="true"><strong>{i > 0 ? two(value) : value}</strong>{unit}</span>{/if}
					{/each}
				</div>
			{/if}
			<p class="on">{date(next)}{next.y ? ', every year' : ''}</p>
		</section>
		<div class="chips">
			{#key next.id}<Share {store} message={() => told(next)} />{/key}
			{#if mayEdit(next)}<button class="btn text" onclick={() => open(next)}><Icon name="edit" /> Edit</button>{/if}
		</div>
	{:else if !items.length}
		<div class="note">
			<div class="badge"><Icon name="timer" size={36} /></div>
			<h2>What are you waiting for?</h2>
			<p>A trip, a birthday, a deadline. The whole room sees how long is left, and afterwards how long it's been.</p>
			<button class="btn filled" disabled={store.readOnly} onclick={() => open()}><Icon name="add" /> Add a date</button>
		</div>
	{/if}

	{#if lists.coming.length > 1}
		<section>
			<h2>After that</h2>
			<ul class="list">{#each lists.coming.slice(1) as item (item.id)}{@render row(item)}{/each}</ul>
		</section>
	{/if}
	{#if lists.been.length}
		<section>
			<h2>Since then</h2>
			<ul class="list">{#each lists.been as item (item.id)}{@render row(item)}{/each}</ul>
		</section>
	{/if}
</div>

{#if form}
	{@const { id, old, by } = form}
	<Dialog title={form.old ? 'Edit' : 'Add a date'} action="Save" disabled={!valid} onsubmit={save} onclose={() => (form = null)}>
		<label class="stack">What<input class="field" maxlength="80" placeholder="Trip to Goa" bind:value={form.v} /></label>
		<div class="row">
			<label class="stack">Day<input class="field" type="date" min="1970-01-02" max="2099-12-30" required bind:value={form.date} /></label>
			<label class="stack">Time (optional)<input class="field" type="time" bind:value={form.time} /></label>
		</div>
		{#if form.time}
			<p class="small">In your time zone. Others see it in theirs.</p>
		{:else}
			<div class="chips"><button type="button" class="chip" aria-pressed={form.y} onclick={() => form && (form.y = !form.y)}>{#if form.y}<Icon name="check" size={16} />{/if}Every year</button></div>
		{/if}
		{#if old}<p class="small">Added by {by === me ? 'you' : room.name(by)}</p>{/if}
		{#snippet extra(close)}
			{#if old}<button type="button" class="btn text delete" onclick={() => { store.dispatch({ t: 'del', id }); close(); }}><Icon name="delete" /> Delete</button>{/if}
		{/snippet}
	</Dialog>
{/if}

<style>
	section:not(.next) {
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
	}
	section h2 {
		color: var(--on-surface-variant);
		font-size: 0.9375rem;
	}
	.next {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.25rem;
		padding: 1.75rem 1.25rem;
		border-radius: var(--radius-xl);
		background: var(--primary-container);
		color: var(--on-primary-container);
		font-weight: 700;
		text-align: center;
		overflow-wrap: anywhere;
	}
	.what {
		font-size: 1.25rem;
	}
	.next strong {
		font-size: 3.5rem;
		line-height: 1.1;
		font-variant-numeric: tabular-nums;
	}
	.clock {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: 0.25rem 1.25rem;
	}
	.clock span {
		display: grid;
		min-width: 3.5rem;
	}
	.clock strong {
		font-size: 2.5rem;
	}
	.on {
		font-size: 0.9375rem;
	}
	.when {
		text-align: end;
	}
	:global(.widget) .btn.delete {
		--ink: var(--error);
	}
</style>
