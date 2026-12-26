<script lang="ts" generics="D, O extends object, R extends Result, A extends object">
	/* The games' table of matches, and around each one: who plays, whose turn, resigning. */
	import Avatar from './Avatar.svelte';
	import Dialog from './Dialog.svelte';
	import Icon from './Icon.svelte';
	import Share from './Share.svelte';
	import { untrack, type Snippet } from 'svelte';
	import { newId } from './check.ts';
	import type { IconName } from './icons.ts';
	import type { GameModel, GameOp, Games, Match, Result, Seat, Started } from './matches.ts';
	import { message } from './message.ts';
	import type { AppProps } from './types.ts';

	type Playing = Started<D, O, R>;
	interface Props extends AppProps<Games<D, O, R>, GameOp<O, A>> {
		title: string;
		icon: IconName;
		model: GameModel<D, O, R>;
		rules: Snippet;
		/** What the others can do when someone's been away. */
		lateLabel: string;
		/** Choices for a new game, which it puts in the object it's given. */
		options?: Snippet<[chosen: Partial<O>]>;
		board: Snippet<[match: Playing, seat: Seat<A>]>;
		/** The players in the order they're shown. */
		order?: (match: Playing) => string[];
		badge?: Snippet<[match: Playing, user: string]>;
		/** The board shows who plays, so they aren't listed over it. */
		seated?: boolean;
		/** With hidden cards: makes the secret for a game, and gives what to promise (matches.ts). */
		promise?: (id: string) => string;
		/** In place of whose turn it is. */
		heading?: (match: Playing) => string | null;
		/** A line under whose turn it is: what happened last. */
		status?: Snippet<[match: Playing]>;
	}
	let { store, room, me, title, icon, model, rules, lateLabel, options, board, order = (match) => match.pl, badge, seated = false, promise, heading, status }: Props = $props();
	const { game, isLate } = $derived(model);
	const mayOpen = $derived(!store.readOnly && model.hasRoom(store.view, me));

	const games = $derived(store.view.games);
	const mine = (item: Match<D, O, R>) => item.pl.includes(me);
	const turnOf = (item: Match<D, O, R>) => (item.st === 'on' ? game.turn(item) : null);

	// svelte-ignore state_referenced_locally
	const playing = store.view.games.filter((match) => match.st === 'on' && mine(match));
	let openId = $state<string | null>(playing.find((match) => turnOf(match) === me)?.id ?? (playing.length === 1 ? playing[0].id : null));
	const match = $derived(games.find((other) => other.id === openId));

	let creating = $state(false);
	let quitting = $state(false);
	let showingRules = $state(false);
	let chosen = $state<Partial<O>>({});

	const QUIET = 20_000;
	let now = $state(Date.now());
	$effect(() => {
		const timer = setInterval(() => (now = Date.now()), 10_000);
		return () => clearInterval(timer);
	});

	/* Nothing has happened for a while: the client may have missed something, so it's read again, ever less often. */
	let quiet = { since: 0, next: 0, wait: QUIET };
	$effect(() => {
		if (match?.st !== 'on' || turnOf(match) === me) return;
		if (quiet.since !== match.last) quiet = { since: match.last, next: now + QUIET, wait: QUIET };
		if (now < quiet.next || document.visibilityState !== 'visible') return;
		quiet.wait *= 2;
		quiet.next = now + quiet.wait;
		untrack(() => store.refresh());
	});

	const send = (t: 'leave' | 'start' | 'del' | 'quit') => match && store.dispatch({ t, id: match.id });
	const act = (move: A) => match && store.dispatch({ t: 'act', id: match.id, n: match.n, ...move });
	const also = (move: A) => match && store.dispatch({ t: 'also', id: match.id, ...move });
	const seatOf = (item: Match<D, O, R>): Seat<A> => ({ act, also, mine: mine(item) && !store.readOnly, turn: turnOf(item) === me && !store.readOnly });
	function join(item: Match<D, O, R>) {
		openId = item.id;
		store.dispatch({ t: 'join', id: item.id, k: promise?.(item.id) });
	}

	function create() {
		const id = newId();
		store.dispatch({ t: 'new', id, o: $state.snapshot(chosen) as Partial<O>, k: promise?.(id) });
		openId = id;
	}
	function startNew() {
		if (options) creating = true;
		else create();
	}

	const names = (users: string[]) => users.map((user) => (user === me ? 'You' : room.name(user))).join(', ');
	const mayJoin = (item: Match<D, O, R>) => item.st === 'open' && !mine(item) && item.pl.length < game.max && !store.readOnly;

	const sections = $derived.by(() => {
		const all: [name: string, items: Match<D, O, R>[]][] = [
			['Your games', games.filter((item) => item.st !== 'done' && mine(item))],
			['Open to join', games.filter((item) => item.st === 'open' && !mine(item))],
			['Others playing', games.filter((item) => item.st === 'on' && !mine(item))],
			['Finished', games.filter((item) => item.st === 'done')]
		];
		return all.filter(([, items]) => items.length);
	});

	function summary(item: Match<D, O, R>) {
		if (item.st === 'open') return item.pl.length < game.min ? 'Waiting for players' : `${item.pl.length} of ${game.max} players`;
		if (item.st === 'on') return turning(game.turn(item));
		return result(item);
	}
	const turning = (user: string) => (user === me ? 'Your turn' : `${room.name(user)}'s turn`);
	function result(item: Match<D, O, R>) {
		const win = item.res?.win;
		return win ? (win === me ? 'You won' : `${room.name(win)} won`) : 'Draw';
	}
	const reasons: Record<NonNullable<Result['why']>, string> = {
		mate: 'by checkmate',
		quit: 'by resignation',
		late: 'as the other player was away',
		agreed: 'by agreement',
		stalemate: 'by stalemate',
		material: 'with too few pieces to win',
		repetition: 'as the position came up three times',
		fifty: 'after fifty moves without progress',
		full: 'as the board is full'
	};
</script>

<div class="page">
	{#if !match}
		<header class="top">
			<h1>{title}</h1>
			<button class="icon" aria-label="How to play" onclick={() => (showingRules = true)}><Icon name="info" size={24} /></button>
			{#if games.length}
				<button class="btn filled" disabled={!mayOpen} onclick={startNew}><Icon name="add" /> New game</button>
			{/if}
		</header>
		{#if !mayOpen && !store.readOnly}<p class="small">You can open another game once one of these is over.</p>{/if}
		{#each sections as [name, items] (name)}
			<section>
				<h2>{name}</h2>
				<ul class="list">
					{#each items as item (item.id)}
						<li class="entry">
							<button class="item" onclick={() => (openId = item.id)}>
								<span class="faces">{#each item.pl.slice(0, 3) as user (user)}<Avatar {room} {user} size={36} />{/each}</span>
								<span class="grow"><b>{names(item.pl)}</b><br /><span class="small" class:turn={turnOf(item) === me}>{summary(item)}</span></span>
							</button>
							{#if mayJoin(item)}
								<button class="btn tonal" onclick={() => join(item)}>Join</button>
							{/if}
						</li>
					{/each}
				</ul>
			</section>
		{:else}
			<div class="note">
				<div class="badge"><Icon name={icon} size={36} /></div>
				<h2>No games yet</h2>
				<p>Start one, and anyone in the room can join.</p>
				<button class="btn filled" disabled={store.readOnly} onclick={startNew}><Icon name="add" /> New game</button>
			</div>
		{/each}
	{:else}
		{@const turn = turnOf(match)}
		<header class="top">
			<button class="icon" aria-label="All games" onclick={() => (openId = null)}><Icon name="arrow_back" size={24} /></button>
			<div class="heading" aria-live="polite">
				<h1>{#if match.st === 'open'}{title}{:else if turn}{heading?.(match) ?? turning(turn)}{:else}{result(match)}{/if}</h1>
				{#if status && match.st !== 'open'}<p class="small">{@render status(match)}</p>{/if}
			</div>
			{#if match.st === 'on' && mine(match) && !store.readOnly}
				<button class="icon" aria-label="Leave the game" title="Leave the game" onclick={() => (quitting = true)}><Icon name="flag" size={24} /></button>
			{/if}
		</header>

		{#if match.st === 'open'}
			<div class="card waiting">
				<h2>{match.pl.length < game.min ? 'Waiting for someone to join' : 'Ready when you are'}</h2>
				<div class="chips">
					{#each match.pl as user (user)}
						<span class="chip person"><Avatar {room} {user} size={24} /> {user === me ? 'You' : room.name(user)}</span>
					{/each}
				</div>
				<div class="chips">
					{#if match.by === me}
						{#if game.max > game.min}
							<button class="btn filled" disabled={match.pl.length < game.min} onclick={() => send('start')}><Icon name="play_arrow" /> Start</button>
						{/if}
						{#if match.pl.length < game.max}
							{#key match.id}<Share {store} label="Invite the chat" message={() => message(`Who's up for ${title}? I've opened a game, join in the widget here.`)} />{/key}
						{/if}
						<button class="btn text" onclick={() => send('del')}>Cancel game</button>
					{:else if mine(match)}
						<button class="btn text" onclick={() => send('leave')}>Leave</button>
					{:else if mayJoin(match)}
						<button class="btn filled" onclick={() => join(match)}>Join</button>
					{/if}
					{#if match.by !== me && !store.readOnly && room.isModerator(me)}<button class="btn text" onclick={() => send('del')}>Cancel game</button>{/if}
				</div>
			</div>
		{:else}
			{#if match.res}
				<div class="card over">
					<Icon name={match.res.win ? 'trophy' : 'handshake'} size={32} />
					<p class="grow">
						<b>{result(match)}</b>
						{match.res.why ? reasons[match.res.why] : ''}
					</p>
					<button class="btn filled" disabled={!mayOpen} onclick={startNew}>New game</button>
				</div>
			{/if}
			{#if !seated}
				<ul class="players">
					{#each order(match) as user (user)}
						<li class:turn={turn === user}>
							{#if badge}{@render badge(match, user)}{/if}
							<span class="grow">{user === me ? 'You' : room.name(user)}</span>
						</li>
					{/each}
				</ul>
			{/if}
			{@render board(match, seatOf(match))}
			{#if turn && mine(match) && turn !== me}
				<div class="chips">
					<!-- Not while they may just be thinking; once for each of their turns. -->
					{#if now - match.last > 60_000}{#key `${match.id} ${match.n}`}<Share {store} label="Remind them" icon="notifications" kind="quiet" message={() => message(room.tag(turn), `, it's your turn in ${title}.`)} />{/key}{/if}
					{#if isLate(match, now)}<button class="btn tonal" onclick={() => store.dispatch({ t: 'late', id: match.id, n: match.n })}><Icon name="skip_next" /> {lateLabel}</button>{/if}
				</div>
			{/if}
		{/if}
	{/if}
</div>

{#if creating && options}
	<Dialog title="New game" action="Create" onsubmit={create} onclose={() => (creating = false)}>
		{@render options(chosen)}
	</Dialog>
{/if}
{#if quitting && match}
	<Dialog title="Leave the game?" action="Leave" danger onsubmit={() => send('quit')} onclose={() => (quitting = false)}>
		<p>{match.pl.length > 2 ? 'The others play on without you.' : 'The other player wins.'}</p>
	</Dialog>
{/if}
{#if showingRules}
	<Dialog title="How to play" onclose={() => (showingRules = false)}>{@render rules()}</Dialog>
{/if}

<style>
	section {
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
	}
	.heading {
		flex: 1;
		min-width: 0;
		overflow-wrap: anywhere;
	}
	h2 {
		color: var(--on-surface-variant);
		font-size: 0.9375rem;
	}
	.note h2,
	.card h2 {
		color: var(--on-surface);
		font-size: 1.125rem;
	}
	.entry {
		display: flex;
		align-items: center;
	}
	.entry .btn {
		margin-inline-end: 1rem;
	}
	.faces {
		display: flex;
	}
	.faces > :global(* + *) {
		margin-inline-start: -0.75rem;
		box-shadow: 0 0 0 2px var(--surface-container-low);
	}
	.small.turn {
		color: var(--primary);
		font-weight: 700;
	}
	.waiting {
		display: flex;
		flex-direction: column;
		gap: 1rem;
		padding: 1.5rem;
	}
	.person {
		padding-inline-start: 0.375rem;
	}
	.over {
		display: flex;
		align-items: center;
		gap: 0.875rem;
		background: var(--secondary-container);
		color: var(--on-secondary-container);
	}
	.grow {
		flex: 1;
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.players {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(8.5rem, 1fr));
		gap: 0.5rem;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.players li {
		display: flex;
		align-items: center;
		gap: 0.625rem;
		padding: 0.5rem 0.875rem 0.5rem 0.5rem;
		border-radius: 999px;
		background: var(--surface-container-low);
		font-weight: 600;
		font-size: 0.9375rem;
		line-height: 1.2;
		transition: background-color 0.3s;
	}
	.players li.turn {
		background: var(--surface-container-highest);
		box-shadow: inset 0 0 0 2px var(--primary);
	}
</style>
