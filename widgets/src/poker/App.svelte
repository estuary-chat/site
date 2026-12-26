<script lang="ts">
	import Card from '../lib/Card.svelte';
	import Lobby from '../lib/Lobby.svelte';
	import Icon from '../lib/Icon.svelte';
	import Players from '../lib/Players.svelte';
	import { best, called, pairOrHigh } from '../lib/cards.ts';
	import { peek } from '../lib/deck.ts';
	import { doDuties } from '../lib/duties.svelte.ts';
	import { secretOf } from '../lib/local.ts';
	import type { Seat } from '../lib/matches.ts';
	import type { AppProps } from '../lib/types.ts';
	import * as model from './model.ts';

	let { store, room, me }: AppProps<model.State, model.Op> = $props();
	const name = (user: string) => (user === me ? 'You' : room.name(user));

	const secretFor = (id: string) => secretOf('poker', id, me);
	/** Whether the user plays on this device: the one they joined with. */
	const isHere = (match: model.Playing) => match.k?.[me] === model.promiseOf(secretFor(match.id));

	/* What this app has to do by itself, in every game: shuffling, and handing over keys. */
	// svelte-ignore state_referenced_locally
	doDuties(store, () => me, (match: model.Playing) => model.duty(match, me, secretFor(match.id)));

	/** What the user is about to raise to, and in which turn. */
	let raising = $state<{ to: number; when: string } | null>(null);
	const hole = (match: model.Playing) => {
		const seat = match.pl.indexOf(me);
		return seat < 0 || match.d.st === 'deck' || !isHere(match) ? null : (match.d.seats[seat].cards ?? peek(match.d.deck, me, secretFor(match.id), model.placesOf(match, seat)));
	};

	/** The next hand comes by itself: the first player here deals it, and the others if they don't. */
	function goOn(match: model.Playing) {
		const { d } = match;
		const seat = match.pl.indexOf(me);
		if (match.st !== 'on' || d.st !== 'over' || seat < 0 || store.readOnly || d.seats[seat].away || d.seats[seat].out) return;
		const timer = setTimeout(() => store.dispatch({ t: 'also', id: match.id, go: d.hand }), 6000 + 2500 * seat);
		return () => clearTimeout(timer);
	}

	function heading(match: model.Playing) {
		const { d } = match;
		if (match.res) return null;
		if (d.st === 'over') return d.ended ? won(match) : 'Waiting for players';
		if (d.st === 'bet' && model.awaited(match)[0] === match.pl[d.turn]) return null;
		if (d.st === 'deck') return 'Shuffling';
		return d.st === 'show' ? 'Showing hands' : 'Next card';
	}
	function won({ d, pl }: model.Playing) {
		if (!d.ended) return '';
		if (d.ended.void) return 'Hand taken back';
		const [first, ...others] = model.winners(d.ended);
		const most = d.ended.won[first];
		return others.some((seat) => d.ended?.won[seat] === most) ? 'Split pot' : `${name(pl[first])} won ${most}`;
	}
	function told(match: model.Playing) {
		const { d, pl } = match;
		if (d.st === 'over') {
			if (!d.ended) return 'It goes on when someone is back.';
			const { won, hands, gone } = d.ended;
			if (d.ended.void) return gone?.length ? `${gone.map((seat) => name(pl[seat])).join(', ')} left. Their bet was shared out, and the others went back.` : "Someone's card was missing, so the bets went back.";
			const [first, ...others] = model.winners(d.ended);
			const hand = hands[first];
			if (!hand) return 'Everyone else folded.';
			return [called(hand), ...others.map((seat) => `${name(pl[seat])} won ${won[seat]}`)].join(' · ');
		}
		const late = model.awaited(match).filter((user) => user !== me);
		if (d.st !== 'bet' || model.awaited(match)[0] !== match.pl[d.turn]) return late.length ? `Waiting for ${name(late[0])}'s app` : 'One moment';
		const { before } = d;
		if (before && d.street === 0) return `Last hand: ${before.seats.map((seat) => name(pl[seat])).join(' and ')} won ${before.won}${before.seats.length > 1 ? ' each' : ''}${before.hand ? ` (${called(before.hand).toLowerCase()})` : ''}`;
		return `Hand ${d.hand} · blinds ${d.big / 2} and ${d.big}`;
	}
</script>

{#snippet rules()}
	<p>Everyone gets two cards of their own, and five shared ones come up on the table: three, then one, then one more. After each step there's a round of betting. The best five cards of the seven win the pot.</p>
	<p><b>Check</b> if nobody has bet, <b>call</b> to match a bet, <b>raise</b> to ask for more, or <b>fold</b> to give up the hand. Two players start each hand with a bet, the blinds. Whoever ends up with all the chips wins.</p>
	<p>From the best: straight flush, four of a kind, full house, flush, straight, three of a kind, two pair, pair, high card.</p>
	<p class="small">The chips are only for playing. Everyone's app shuffles the deck and locks each card, and a card opens only with everyone's key, so nobody can look: not whoever opened the game, and not us. That needs everyone's app open while you play. If someone goes missing mid-hand, what they bet goes to the others. You play on the device you joined with.</p>
{/snippet}

{#snippet choice(title: string, values: number[], value: number, set: (value: number) => void, label: (value: number) => string)}
	<div>
		<p class="small label">{title}</p>
		<div class="seg">{#each values as each}<button type="button" aria-pressed={each === value} onclick={() => set(each)}>{label(each)}</button>{/each}</div>
	</div>
{/snippet}

{#snippet options(chosen: Partial<model.Options>)}
	{@render choice('Chips each', model.CHIPS, chosen.chips ?? 1000, (chips) => (chosen.chips = chips), String)}
	{@render choice('Big blind', model.BLINDS, chosen.blind ?? 20, (blind) => (chosen.blind = blind), String)}
	{@render choice('Blinds double after so many hands', [0, 5, 10, 20], chosen.up ?? 10, (up) => (chosen.up = up), (up) => (up ? String(up) : 'Never'))}
	{@render choice('Time to think', model.WAITS, chosen.wait ?? 3, (wait) => (chosen.wait = wait), (wait) => (wait < 60 ? `${wait} min` : `${wait / 60} h`))}
{/snippet}

{#snippet status(match: model.Playing)}{told(match)}{/snippet}

{#snippet board(match: model.Playing, { act, also, mine, turn }: Seat<model.Move>)}
	{@const { d } = match}
	{@const seat = match.pl.indexOf(me)}
	{@const self = d.seats[seat]}
	{@const own = hole(match)}
	{@const winning = d.ended?.hands.some(Boolean) ? d.seats.flatMap(({ cards }, i) => (d.ended?.won[i] && d.ended.hands[i] && cards ? best([...cards, ...d.board]).cards : [])) : []}
	{@const waiting = match.st === 'on' ? model.awaited(match)[0] : null}
	<Players {room} users={match.pl.filter((user) => user !== me)} turn={d.st === 'bet' ? waiting : null} gone={(user) => { const each = d.seats[match.pl.indexOf(user)]; return each.out || (!each.in && d.st !== 'over' && d.st !== 'deck'); }} did={(user) => { const each = d.seats[match.pl.indexOf(user)]; return each.out || each.cards ? '' : `${each.did}${each.bet && ['Blind', 'Call', 'All in'].includes(each.did) ? ` ${each.bet}` : ''}`; }} faces={(user) => !d.seats[match.pl.indexOf(user)].cards}>
		{#snippet about(user)}
			{@const i = match.pl.indexOf(user)}
			{d.seats[i].out ? d.seats[i].did || 'Out' : d.seats[i].chips}{#if i === d.button && !d.seats[i].out}<span class="button" title="Dealer">D</span>{/if}
		{/snippet}
		{#snippet cards(user)}
			{@const each = d.seats[match.pl.indexOf(user)]}
			{#if each.cards}
				<span class="pair">{#each each.cards as card}<Card {card} width="1.875rem" lit={winning.includes(card)} />{/each}</span>
			{:else if each.in}
				<span class="pair backs"><Card width="1.25rem" /><Card width="1.25rem" /></span>
			{/if}
		{/snippet}
	</Players>

	<div class="felt" {@attach () => goOn(match)}>
		<div class="shared">
			{#each { length: 5 } as _, i}
				{#if i < d.board.length}<span class="in" style:animation-delay="{(i % 3) * 120}ms"><Card card={d.board[i]} width="var(--shared)" lit={winning.includes(d.board[i])} /></span>{:else}<span class="slot"></span>{/if}
			{/each}
		</div>
		<p>Pot <b>{d.ended && d.st === 'over' ? d.ended.won.reduce((a, b) => a + b) : model.pot(d)}</b></p>
	</div>

	{#if mine && self && !self.out && !isHere(match)}
		<p class="banner"><Icon name="visibility_off" /> Your cards are on the device you joined with. Play there.</p>
	{:else if self}
		{@const when = `${match.id} ${match.n}`}
		{@const range = model.raises(d, seat)}
		{@const more = model.toCall(d, seat)}
		<div class="mine" class:folded={!self.in && d.st !== 'over'}>
			<span class="hand">
				{#if own && !(d.st === 'over' && !self.cards && !own.length)}
					{#each own as card}<span class="in"><Card {card} width="4rem" lit={winning.includes(card)} dim={!self.in && d.st !== 'over'} /></span>{/each}
				{:else}<Card width="4rem" dim /><Card width="4rem" dim />{/if}
			</span>
			<span class="grow">
				<b class="chips-left">{self.chips}</b> <span class="small">chips{#if seat === d.button}<span class="button" title="You're the dealer">D</span>{/if}</span><br />
				<span class="small">{self.out ? "You're out" : self.away ? "You're sitting out" : own ? (d.board.length ? called(best([...own, ...d.board]).value) : pairOrHigh(own)) : d.st === 'deck' ? 'Cards are coming' : '…'}{self.bet ? ` · bet ${self.bet}` : ''}</span>
			</span>
		</div>
		{#if mine && self.away && !self.out}
			<button class="btn filled" onclick={() => also({ back: true })}>I'm back</button>
		{:else if d.st === 'over' && match.st === 'on' && mine && !self.out}
			<button class="btn tonal" disabled={store.saving} onclick={() => also({ go: d.hand })}><Icon name="skip_next" /> Next hand</button>
		{:else if turn && d.st === 'bet' && match.pl[d.turn] === me}
			{#if raising?.when === when && range}
				{@const to = Math.min(Math.max(raising.to, range[0]), range[1])}
				{@const top = model.highest(d)}
				{@const pot = model.pot(d) + more}
				{@const choose = (value: number) => (raising = { to: Math.min(Math.max(value, range[0]), range[1]), when })}
				<div class="raise">
					<div class="chips">
						{#each [['Lowest', range[0]], ['½ pot', top + Math.round(pot / 2)], ['Pot', top + pot], ['All in', range[1]]] as const as [label, value]}
							<button class="chip" aria-pressed={to === value} disabled={value < range[0] || value > range[1]} onclick={() => choose(value)}>{label}</button>
						{/each}
					</div>
					<div class="amount">
						<button class="btn quiet" aria-label="{d.big} less" disabled={to === range[0]} onclick={() => choose(to - d.big)}>−</button>
						<input type="range" min={range[0]} max={range[1]} step={1} aria-label="How much" bind:value={() => to, (value) => choose(value === range[1] ? value : Math.round(value / (d.big / 2)) * (d.big / 2))} />
						<button class="btn quiet" aria-label="{d.big} more" disabled={to === range[1]} onclick={() => choose(to + d.big)}>+</button>
					</div>
					{#if top}<p class="small">{to - top} more than the bet of {top}</p>{/if}
				</div>
				<div class="moves">
					<button class="btn quiet" onclick={() => (raising = null)}>Back</button>
					<button class="btn filled" onclick={() => act({ raise: to })}>{to === range[1] ? 'All in' : top ? 'Raise to' : 'Bet'} {to}</button>
				</div>
			{:else}
				<div class="moves">
					<button class="btn quiet" onclick={() => act({ fold: true, keys: model.partingKeys(match, me, secretFor(match.id)) })}>Fold</button>
					<button class="btn {more && range ? 'tonal' : 'filled'}" onclick={() => act({ call: true })}>{more === 0 ? 'Check' : more === self.chips ? `All in ${more}` : `Call ${more}`}</button>
					{#if range}<button class="btn filled" onclick={() => (raising = { to: range[0], when })}>{model.highest(d) ? 'Raise' : 'Bet'}</button>{/if}
				</div>
			{/if}
		{/if}
	{/if}
{/snippet}

<Lobby
	{store}
	{room}
	{me}
	{model}
	title="Poker"
	icon="playing_cards"
	lateLabel="Go on without them"
	seated
	promise={(id) => model.promiseOf(secretFor(id))}
	{heading}
	{rules}
	{options}
	{status}
	{board}
/>

<style>
	.label {
		margin-bottom: 0.375rem;
	}
	.button {
		display: inline-grid;
		place-items: center;
		width: 1.125rem;
		height: 1.125rem;
		margin-inline-start: 0.375rem;
		border-radius: 50%;
		background: var(--inverse-surface);
		color: var(--inverse-on-surface);
		font-size: 0.6875rem;
		font-weight: 700;
		vertical-align: middle;
	}
	.pair {
		display: flex;
		gap: 2px;
	}
	.backs > :global(:last-child) {
		margin-inline-start: -0.75rem;
	}
	.felt {
		--shared: clamp(2.75rem, 15cqi, 4.25rem);
		display: grid;
		justify-items: center;
		gap: 0.5rem;
		padding: 1rem 0.5rem 0.75rem;
		border-radius: var(--radius-xl);
		background: #1d6b48;
		color: #fff;
	}
	.shared {
		display: flex;
		gap: 0.375rem;
	}
	.slot {
		width: var(--shared);
		height: calc(var(--shared) * 1.4);
		border: 2px dashed rgb(255 255 255 / 0.3);
		border-radius: calc(var(--shared) * 0.16);
	}
	.in {
		display: inline-flex;
		animation: deal 0.4s var(--spring) backwards;
	}
	.mine {
		display: flex;
		align-items: center;
		gap: 1rem;
	}
	.hand {
		display: flex;
		gap: 0.375rem;
	}
	.grow {
		flex: 1;
		min-width: 0;
	}
	.chips-left {
		font-size: 1.5rem;
		font-variant-numeric: tabular-nums;
	}
	.moves {
		display: flex;
		gap: 0.5rem;
	}
	.moves .btn {
		flex: 1;
		min-height: 3.25rem;
		padding: 0 0.5rem;
		white-space: nowrap;
	}
	.raise {
		display: grid;
		gap: 0.75rem;
	}
	.raise .chip:disabled {
		opacity: 0.4;
	}
	.raise p {
		text-align: center;
	}
	.amount {
		display: flex;
		align-items: center;
		gap: 0.75rem;
	}
	.amount .btn {
		flex: none;
		width: 3rem;
		min-height: 3rem;
		padding: 0;
		font-size: 1.375rem;
	}
	input[type='range'] {
		flex: 1;
		min-width: 0;
		height: 2rem;
		accent-color: var(--primary);
	}
	@keyframes deal {
		from {
			opacity: 0;
			transform: translateY(-1.5rem) rotate(-8deg);
		}
	}
</style>
