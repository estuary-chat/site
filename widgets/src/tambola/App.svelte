<script lang="ts">
	import Avatar from '../lib/Avatar.svelte';
	import Dialog from '../lib/Dialog.svelte';
	import Icon from '../lib/Icon.svelte';
	import Share from '../lib/Share.svelte';
	import Switch from '../lib/Switch.svelte';
	import Ticket from './Ticket.svelte';
	import { newId } from '../lib/check.ts';
	import { keep, recall } from '../lib/local.ts';
	import { listed, message, type Tag } from '../lib/message.ts';
	import type { AppProps } from '../lib/types.ts';
	import { NUMBERS, PRIZES, has, isOpen, mayCall, mayClaim, ticketsOf, type Game, type Op, type Options, type Prize, type State } from './model.ts';

	let { store, room, me }: AppProps<State, Op> = $props();
	const game = $derived<Game | undefined>(store.view.games[0]);
	const player = $derived(game?.pl.find((other) => other.user === me));
	const tickets = $derived(game && player ? ticketsOf(player, game.o.each) : []);
	const called = $derived(game?.called ?? []);
	const latest = $derived(called.at(-1));
	const name = (user: string) => (user === me ? 'You' : room.name(user));

	let now = $state(Date.now());
	$effect(() => {
		const timer = setInterval(() => (now = Date.now()), 1000);
		return () => clearInterval(timer);
	});

	/* Marked by itself, or by hand; then what's marked is only on this device. */
	let byHand = $state(recall('tambola by hand') === 'yes');
	let marks = $state.raw<number[]>([]);
	const key = $derived(`tambola ${game?.id}`);
	$effect(() => {
		marks = (recall(key) ?? '').split(',').filter(Boolean).map(Number);
	});
	function mark(number: number) {
		marks = marks.includes(number) ? marks.filter((other) => other !== number) : [...marks, number];
		keep(key, marks.join());
	}
	const marked = (number: number) => (byHand ? marks : called).includes(number);

	/* The numbers read out, where the browser can. */
	const canSpeak = 'speechSynthesis' in window;
	let aloud = $state(canSpeak && recall('tambola aloud') === 'yes');
	// svelte-ignore state_referenced_locally
	let spoken = called.length;
	$effect(() => {
		if (aloud && latest && called.length > spoken) speechSynthesis.speak(new SpeechSynthesisUtterance(latest < 10 ? `Single number ${latest}` : `${String(latest).split('').join(' ')}. ${latest}`));
		spoken = called.length;
	});

	/* Calling: by hand, or every few seconds while the caller has this open. */
	let every = $state(0);
	const calls = $derived(!!game && !store.readOnly && mayCall(game, me, now));
	const call = () => game && store.dispatch({ t: 'call', id: game.id, n: game.called.length });
	$effect(() => {
		if (every && calls && game && game.st === 'on' && !store.saving && now - game.last >= every * 1000) call();
	});

	let note = $state('');
	function claim(prize: Prize) {
		if (!game || !player) return;
		if (mayClaim(game, prize, player)) {
			note = '';
			store.dispatch({ t: 'claim', id: game.id, p: prize });
		} else note = `${PRIZES[prize]}: not yet.`;
	}
	$effect(() => {
		void called.length;
		note = '';
	});

	let creating = $state(false);
	let showingRules = $state(false);
	let ending = $state(false);
	let prizes = $state<Prize[]>(['five', 'top', 'middle', 'bottom', 'corners', 'full']);
	let each = $state(1);
	let caller = $state<Options['caller']>('host');
	const toggle = (prize: Prize) => (prizes = prizes.includes(prize) ? prizes.filter((other) => other !== prize) : [...prizes, prize]);
	const all = Object.keys(PRIZES).filter((prize): prize is Prize => prize in PRIZES);

	/** The winners, for the chat. */
	function results(game: Game) {
		const parts: (string | Tag)[] = ['Tambola results:'];
		for (const prize of game.o.prizes) {
			const users = game.won[prize]?.users ?? [];
			parts.push(`\n${PRIZES[prize]}: `, ...(users.length ? users.flatMap((user, i) => [i ? ', ' : '', user === me ? 'me' : room.tag(user)]) : ['nobody']));
		}
		return message(...parts.filter((part) => part !== ''));
	}
</script>

<div class="page">
	<header class="top">
		<h1>Tambola</h1>
		{#if canSpeak && game}
			<button class="icon" aria-label="Read the numbers out" aria-pressed={aloud} onclick={() => { aloud = !aloud; keep('tambola aloud', aloud ? 'yes' : null); }}><Icon name={aloud ? 'volume_up' : 'volume_off'} size={24} /></button>
		{/if}
		<button class="icon" aria-label="How to play" onclick={() => (showingRules = true)}><Icon name="info" size={24} /></button>
		{#if game && game.st !== 'done' && !store.readOnly && (game.by === me || room.isModerator(me))}
			<button class="icon" aria-label="End the game" onclick={() => (ending = true)}><Icon name="close" size={24} /></button>
		{/if}
	</header>

	{#if !game}
		<div class="note">
			<div class="badge"><Icon name="confirmation_number" size={36} /></div>
			<h2>No game yet</h2>
			<p>Start one, and everyone in the room can take a ticket.</p>
			<button class="btn filled" disabled={store.readOnly} onclick={() => (creating = true)}><Icon name="add" /> New game</button>
		</div>
	{:else}
		{#if game.st === 'open'}
			<section class="card waiting">
				<h2>{game.pl.length} {game.pl.length === 1 ? 'player' : 'players'} so far</h2>
				<div class="chips">
					{#each game.pl as { user } (user)}<span class="chip person"><Avatar {room} {user} size={24} /> {name(user)}</span>{/each}
				</div>
				<div class="chips">
					{#if !player}
						<button class="btn filled" disabled={store.readOnly || store.saving} onclick={() => store.dispatch({ t: 'join', id: game.id })}><Icon name="confirmation_number" /> Take a ticket</button>
					{:else if calls}
						<button class="btn filled" disabled={store.saving} onclick={call}><Icon name="play_arrow" /> Call the first number</button>
					{:else}
						<p class="small">{game.pl.length < 2 ? 'It takes at least two.' : `Waiting for ${room.name(game.by)} to call the first number.`}</p>
					{/if}
					{#key game.id}<Share {store} label="Invite the chat" message={() => message('Tambola time! Take a ticket in the widget here before the first number.')} />{/key}
					{#if player && game.by !== me}<button class="btn text" onclick={() => store.dispatch({ t: 'leave', id: game.id })}>Leave</button>{/if}
				</div>
			</section>
		{:else}
			<section class="caller" aria-live="polite">
				{#key latest}<strong>{latest}</strong>{/key}
				<div class="grow">
					<div class="before">{#each called.slice(-6, -1).reverse() as number (number)}<span>{number}</span>{/each}</div>
					<p class="small">{called.length} of {NUMBERS} called</p>
				</div>
				{#if calls}
					<div class="calling">
						<button class="btn filled" disabled={store.saving} onclick={call}>Next</button>
						<select class="field" aria-label="Call by itself" bind:value={every}>
							<option value={0}>By hand</option>
							{#each [4, 7, 10, 15] as seconds}<option value={seconds}>Every {seconds} s</option>{/each}
						</select>
					</div>
				{/if}
			</section>
		{/if}

		{#each tickets as ticket, i}
			<Ticket {ticket} {marked} {latest} mark={byHand && game.st !== 'open' ? mark : undefined} label="Your ticket{tickets.length > 1 ? ` ${i + 1}` : ''}" />
		{/each}
		{#if game.st !== 'open'}
			{#if !player}<p class="small">You're watching: this game had begun already.</p>{/if}
			<ul class="prizes">
				{#each game.o.prizes as prize (prize)}
					{@const users = game.won[prize]?.users ?? []}
					{@const ready = !!player && mayClaim(game, prize, player) && (!byHand || tickets.some((ticket) => has(ticket, prize, marks)))}
					<li class:won={users.length}>
						<span class="grow"><b>{PRIZES[prize]}</b>{#if users.length}<br /><span class="small">{listed(users.map(name))}</span>{/if}</span>
						{#if player && !users.includes(me) && isOpen(game, prize) && !store.readOnly && (byHand || ready || !users.length)}
							<button class="btn {ready ? 'filled ready' : 'quiet'}" disabled={!byHand && !ready} onclick={() => claim(prize)}>Claim</button>
						{:else if users.length}<Icon name="trophy" />{/if}
					</li>
				{/each}
			</ul>
			{#if note}<p role="status">{note}</p>{/if}
			{#if game.st === 'done'}
				<div class="chips">
					<button class="btn filled" disabled={store.readOnly} onclick={() => (creating = true)}><Icon name="add" /> New game</button>
					{#key game.id}<Share {store} message={() => results(game)} />{/key}
				</div>
			{/if}
			<details class="card">
				<summary>All the numbers</summary>
				<div class="all">{#each { length: NUMBERS } as _, i}<span class:on={called.includes(i + 1)}>{i + 1}</span>{/each}</div>
			</details>
		{/if}
		{#if player && game.st !== 'done'}
			<Switch label="Mark my ticket for me" about="Off: tap the numbers yourself, as on paper." bind:on={() => !byHand, (on) => { byHand = !on; keep('tambola by hand', on ? null : 'yes'); }} />
		{/if}
	{/if}
</div>

{#if creating}
	<Dialog title="New game" action="Open the game" disabled={!prizes.length || (prizes.includes('second') && !prizes.includes('full'))} onsubmit={() => store.dispatch({ t: 'new', id: newId(), o: { prizes, each, caller } })} onclose={() => (creating = false)}>
		<div>
			<p class="small label">Prizes</p>
			<div class="chips" role="group" aria-label="Prizes">
				{#each all as prize (prize)}
					{@const on = prizes.includes(prize)}
					<button type="button" class="chip" aria-pressed={on} onclick={() => toggle(prize)}>{#if on}<Icon name="check" size={16} />{/if}{PRIZES[prize]}</button>
				{/each}
			</div>
		</div>
		<div>
			<p class="small label">Tickets each</p>
			<div class="seg">{#each [1, 2, 3] as count}<button type="button" aria-pressed={each === count} onclick={() => (each = count)}>{count}</button>{/each}</div>
		</div>
		<div>
			<p class="small label">Who calls the numbers</p>
			<div class="seg">
				<button type="button" aria-pressed={caller === 'host'} onclick={() => (caller = 'host')}>You</button>
				<button type="button" aria-pressed={caller === 'anyone'} onclick={() => (caller = 'anyone')}>Any player</button>
			</div>
		</div>
	</Dialog>
{/if}
{#if ending && game}
	<Dialog title="End the game?" action="End it" danger onsubmit={() => store.dispatch({ t: 'del', id: game.id })} onclose={() => (ending = false)}><p>It's gone for everyone, with the prizes won so far.</p></Dialog>
{/if}
{#if showingRules}
	<Dialog title="How to play" onclose={() => (showingRules = false)}>
		<p>Everyone gets a ticket with 15 numbers. Numbers from 1 to 90 are called one by one, and the ones on your ticket are marked. When you have what a prize takes, press Claim before someone else does.</p>
		<p>Early five is any five numbers, a line is all five in a row, four corners are the first and last numbers of the top and bottom rows, and full house is everything. If two people claim on the same number, they share the prize.</p>
		<p class="small">Tickets and numbers follow from IDs the server gives, so nobody can choose them, and everyone's app checks every claim. If the caller's been away for five minutes, or hasn't begun after half an hour, anyone playing can call.</p>
	</Dialog>
{/if}

<style>
	.waiting {
		display: flex;
		flex-direction: column;
		gap: 1rem;
	}
	.person {
		padding-inline-start: 0.375rem;
	}
	.grow {
		flex: 1;
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.caller {
		display: flex;
		align-items: center;
		gap: 0.75rem;
	}
	strong {
		display: grid;
		place-items: center;
		flex: none;
		width: 4.75rem;
		height: 4.75rem;
		border-radius: 50%;
		background: var(--primary);
		color: var(--on-primary);
		font-size: 2.25rem;
		font-variant-numeric: tabular-nums;
		animation: land 0.5s var(--spring);
	}
	/* One line: those that don't fit aren't shown. */
	.before {
		display: flex;
		flex-wrap: wrap;
		gap: 0.25rem;
		height: 1.875rem;
		margin-bottom: 0.25rem;
		overflow: hidden;
	}
	.before span {
		display: grid;
		place-items: center;
		flex: none;
		width: 1.875rem;
		height: 1.875rem;
		border-radius: 50%;
		background: var(--surface-container-highest);
		font-size: 0.875rem;
		font-weight: 700;
	}
	.calling {
		display: grid;
		gap: 0.375rem;
		width: 6.75rem;
	}
	.calling .field {
		min-height: 2.25rem;
		padding: 0.25rem 0.5rem;
		font-size: 0.875rem;
	}
	.prizes {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 13.5rem), 1fr));
		gap: 0.375rem;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.prizes li {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		min-height: 3.25rem;
		padding: 0.25rem 0.375rem 0.25rem 1rem;
		border-radius: var(--radius-m);
		background: var(--surface-container-low);
		line-height: 1.2;
	}
	.prizes .won {
		padding-inline-end: 1rem;
		background: var(--secondary-container);
		color: var(--on-secondary-container);
	}
	.prizes .won .small {
		color: inherit;
	}
	.prizes .btn {
		min-height: 2.5rem;
	}
	.ready {
		animation: ask 0.8s ease-in-out infinite alternate;
	}
	summary {
		font-weight: 700;
		cursor: pointer;
	}
	.all {
		display: grid;
		grid-template-columns: repeat(10, 1fr);
		gap: 2px;
		margin-top: 0.75rem;
	}
	.all span {
		padding: 0.25rem 0;
		border-radius: 6px;
		color: var(--on-surface-variant);
		font-size: 0.875rem;
		text-align: center;
	}
	.all .on {
		background: var(--primary);
		color: var(--on-primary);
		font-weight: 700;
	}
	.label {
		margin-bottom: 0.375rem;
	}
	@keyframes land {
		from {
			opacity: 0;
			transform: scale(0.4) rotate(-90deg);
		}
	}
	@keyframes ask {
		to {
			box-shadow: 0 0 0 5px color-mix(in srgb, transparent, var(--primary) 30%);
		}
	}
</style>
