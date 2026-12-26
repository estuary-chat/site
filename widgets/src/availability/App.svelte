<script lang="ts">
	import Dialog from '../lib/Dialog.svelte';
	import Icon from '../lib/Icon.svelte';
	import Share from '../lib/Share.svelte';
	import { message } from '../lib/message.ts';
	import Grid from './Grid.svelte';
	import NewPoll from './NewPoll.svelte';
	import type { AppProps } from '../lib/types.ts';
	import { best, mayAdd, slotStart, type Op, type Poll, type State } from './model.ts';
	import { range, zone } from './times.ts';

	let { store, room, me }: AppProps<State, Op> = $props();
	const polls = $derived(store.view.polls);
	// svelte-ignore state_referenced_locally
	let openId = $state<string | null>(polls.length === 1 ? polls[0].id : null);
	const poll = $derived(polls.find((item) => item.id === openId));
	let creating = $state(false);
	let removing = $state(false);
	let tab = $state<'mine' | 'all'>('mine');

	const answered = $derived(poll ? Object.keys(poll.ans) : []);
	const times = $derived(poll ? best(poll) : []);
	const span = (item: Poll, at: number, n: number) => range(slotStart(item, at), slotStart(item, at) + n * item.step);
	const names = (users: string[]) => users.map((user) => (user === me ? 'you' : room.name(user))).join(', ');
	const open = (id: string) => {
		openId = id;
		tab = polls.find((item) => item.id === id)?.ans[me] ? 'all' : 'mine';
	};
	const isPick = (time: { at: number; n: number }) => poll?.pick?.[0] === time.at && poll.pick[1] === time.n;
</script>

<div class="page">
	{#if !poll}
		<header class="top">
			<h1>Find a time</h1>
			{#if polls.length && !store.readOnly}<button class="btn filled" disabled={!mayAdd(store.view, me)} onclick={() => (creating = true)}><Icon name="add" /> New</button>{/if}
		</header>
		{#if polls.length && !store.readOnly && !mayAdd(store.view, me)}<p class="small">There's no room for another. Delete one that's over first.</p>{/if}
		{#if polls.length}
			<ul class="list">
				{#each polls as item (item.id)}
					{@const count = Object.keys(item.ans).length}
					<li>
						<button class="item" onclick={() => open(item.id)}>
							<span class="kind"><Icon name={item.pick ? 'event_available' : 'schedule'} size={24} /></span>
							<span class="grow"><b>{item.title}</b><br /><span class="small">{item.pick ? span(item, ...item.pick) : `${count} ${count === 1 ? 'answer' : 'answers'}${item.ans[me] ? '' : ' · yours is missing'}`}</span></span>
						</button>
					</li>
				{/each}
			</ul>
		{:else}
			<div class="note">
				<div class="badge"><Icon name="event_available" size={36} /></div>
				<h2>When can everyone make it?</h2>
				<p>Pick some days. Everyone marks when they're free, and the best times show up by themselves.</p>
				<button class="btn filled" disabled={store.readOnly} onclick={() => (creating = true)}><Icon name="add" /> Ask the room</button>
			</div>
		{/if}
	{:else}
		<header class="top">
			<button class="icon" aria-label="All polls" onclick={() => (openId = null)}><Icon name="arrow_back" size={24} /></button>
			<h1>{poll.title}</h1>
			{#if !store.readOnly && (poll.by === me || room.isModerator(me))}
				<button class="icon" aria-label="Delete" onclick={() => (removing = true)}><Icon name="delete" size={22} /></button>
			{/if}
		</header>

		{#if poll.pick}
			{@const when = span(poll, ...poll.pick)}
			<div class="card picked">
				<Icon name="event_available" size={28} />
				<p class="grow"><b>{when}</b><br />Chosen by {poll.by === me ? 'you' : room.name(poll.by)}</p>
				{#if poll.by === me}<button class="btn text" onclick={() => store.dispatch({ t: 'pick', id: poll.id, at: null })}>Undo</button>{/if}
			</div>
			{#key poll.pick.join()}<Share {store} message={() => message(`“${poll.title}” is on ${when} (${zone()} time).`)} />{/key}
		{:else if poll.by === me}
			{#key poll.id}<Share {store} label="Ask in the chat" message={() => message(`When can you make it to “${poll.title}”? Mark your times in the “Find a time” widget here.`)} />{/key}
		{/if}

		<div class="seg">
			<button aria-pressed={tab === 'mine'} onclick={() => (tab = 'mine')}>My times</button>
			<button aria-pressed={tab === 'all'} onclick={() => (tab = 'all')}>Everyone ({answered.length})</button>
		</div>

		{#key poll.id}
			<Grid {poll} {me} {room} editing={tab === 'mine' && !store.readOnly} onanswer={(b) => store.dispatch({ t: 'ans', id: poll.id, b })} />
		{/key}

		{#if tab === 'all'}
			<section>
				<h2>Best times</h2>
				{#if times.length}
					<ol class="list">
						{#each times as time (time.at)}
							{@const missing = answered.filter((user) => !time.users.includes(user))}
							<li class="item">
								<span class="count" class:full={!missing.length}>{time.users.length}/{answered.length}</span>
								<span class="grow"><b>{span(poll, time.at, time.n)}</b><br /><span class="small">{missing.length ? `Not ${names(missing)}` : 'Everyone who answered'}</span></span>
								{#if poll.by === me && !store.readOnly && !isPick(time)}
									<button class="btn tonal" onclick={() => store.dispatch({ t: 'pick', id: poll.id, at: time.at, n: time.n })}>Choose</button>
								{/if}
							</li>
						{/each}
					</ol>
				{:else}
					<p class="small">Nobody has marked any times yet.</p>
				{/if}
			</section>
		{/if}
	{/if}
</div>

{#if creating}
	<NewPoll
		oncreate={(op) => {
			store.dispatch(op);
			openId = op.id;
			tab = 'mine';
		}}
		onclose={() => (creating = false)}
	/>
{/if}
{#if removing && poll}
	<Dialog title="Delete “{poll.title}”?" action="Delete" danger onsubmit={() => store.dispatch({ t: 'del', id: poll.id })} onclose={() => (removing = false)}>
		<p>Everyone's answers go with it.</p>
	</Dialog>
{/if}

<style>
	section {
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
	}
	.kind {
		display: grid;
		place-items: center;
		width: 2.75rem;
		height: 2.75rem;
		border-radius: var(--radius-m);
		background: var(--secondary-container);
		color: var(--on-secondary-container);
	}
	.picked {
		display: flex;
		align-items: center;
		gap: 0.875rem;
		background: var(--tertiary-container);
		color: var(--on-tertiary-container);
	}
	.picked .btn {
		--ink: currentColor;
	}
	.grow {
		flex: 1;
		min-width: 0;
	}
	.count {
		min-width: 3rem;
		padding: 0.375rem 0.5rem;
		border-radius: var(--radius-s);
		background: var(--surface-container-highest);
		font-weight: 700;
		text-align: center;
	}
	.count.full {
		background: var(--primary);
		color: var(--on-primary);
	}
</style>
