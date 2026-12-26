<script lang="ts">
	import Card from '../lib/Card.svelte';
	import Icon from '../lib/Icon.svelte';
	import Lobby from '../lib/Lobby.svelte';
	import Players from '../lib/Players.svelte';
	import Switch from '../lib/Switch.svelte';
	import { RANKS, SUITS, JOKER, rankOf, suitOf } from '../lib/cards.ts';
	import { doDuties } from '../lib/duties.svelte.ts';
	import { secretOf } from '../lib/local.ts';
	import type { Seat } from '../lib/matches.ts';
	import type { AppProps } from '../lib/types.ts';
	import Melds, { type Group } from './Melds.svelte';
	import { arrange, isWild, type Arranged, type Kind } from './melds.ts';
	import * as model from './model.ts';

	let { store, room, me }: AppProps<model.State, model.Op> = $props();
	const name = (user: string) => (user === me ? 'You' : room.name(user));
	const secretFor = (id: string) => secretOf('rummy', id, me);
	/** Whether the user's cards can be worked out here: only on the device they joined with. */
	const isHere = (match: model.Playing) => match.k?.[me] === model.promiseOf(secretFor(match.id));

	/* What this app does by itself, in every game: showing the user's cards once someone has won. */
	// svelte-ignore state_referenced_locally
	doDuties(store, () => me, (match: model.Playing) => (isHere(match) ? model.duty(match, me, secretFor(match.id)) : null));

	let bySuit = $state(false);
	/** The chosen card's place in the hand as it's shown, and in which deal and turn. */
	let picked = $state<{ at: number; card: number; when: string } | null>(null);

	const short = (card: number) => (card === JOKER ? 'joker' : `${RANKS[rankOf(card)]}${SUITS[suitOf(card)]}`);
	const NAMES: Record<Kind, string> = { pure: 'Pure sequence', run: 'Sequence', set: 'Set' };
	/** `card`: one too many, last. */
	const grouped = ({ melds, loose, spare }: Arranged): Group[] => {
		const rest = spare === null ? loose : [...loose, spare];
		return [...melds.map(({ kind, cards }) => ({ name: NAMES[kind], cards, good: true })), ...(rest.length ? [{ name: 'Loose', cards: rest }] : [])];
	};
	function suits(hand: number[], wild: number | null): Group[] {
		const of = (fits: (card: number) => boolean) => hand.filter(fits).sort((a, b) => a - b);
		const all = [...['Clubs', 'Diamonds', 'Hearts', 'Spades'].map((name, suit) => ({ name, cards: of((card) => !isWild(card, wild) && suitOf(card) === suit) })), { name: 'Jokers', cards: of((card) => isWild(card, wild)) }];
		return all.filter(({ cards }) => cards.length);
	}

	/** What a hand still needs, and what it costs if someone else wins now. */
	function lacks({ done, melds, points }: Arranged) {
		if (done) return 'Everything fits';
		const runs = melds.filter(({ kind }) => kind !== 'set');
		return `${points} points${!runs.some(({ kind }) => kind === 'pure') ? ', no pure sequence yet' : runs.length < 2 ? ', needs another sequence' : ''}`;
	}

	const handed = (match: model.Playing) => {
		const seat = match.pl.indexOf(me);
		return seat < 0 || !isHere(match) ? null : model.handOf(match, seat, model.linkFor(secretFor(match.id), match.d.deal));
	};

	function heading({ d, pl, res }: model.Playing) {
		if (res || d.st === 'play') return null;
		return d.st === 'over' && d.winner !== null ? `${name(pl[d.winner])} won this deal` : `${d.winner === null ? '' : name(pl[d.winner])} won. Counting`;
	}
	function told({ d, o, pl }: model.Playing) {
		const waiting = d.seats.findIndex((seat) => model.isIn(seat) && seat.points === null);
		if (d.st === 'show') return `Waiting for ${name(pl[waiting])}'s cards`;
		return `${o.goal === 'one' ? '' : `Deal ${d.deal}${o.goal === 'three' ? ' of 3' : ''} · `}${d.wild === null ? 'No jokers' : `Jokers are the ${RANKS[d.wild]}s`}`;
	}
	/** How the deal before went, for those who weren't there at its end. */
	function before({ d, pl }: model.Playing) {
		if (!d.before) return '';
		const points = d.before.points[pl.indexOf(me)];
		return `Last deal: ${name(pl[d.before.winner])} won${points ? `, and you got ${points} points` : ''}.`;
	}
	/** What someone did with the open pile, which the others like to know. */
	function did({ d, pl }: model.Playing, user: string) {
		const seat = d.seats[pl.indexOf(user)];
		if (seat.out) return '';
		if (seat.dropped) return seat.away ? 'Away' : 'Dropped';
		if (d.st === 'over') return '';
		const taken = seat.log.findLast((step) => !('x' in step));
		return taken && 'o' in taken ? `Took ${short(taken.o)}` : '';
	}
	const LIMITS: Partial<Record<model.Options['goal'], string>> = { 101: '101', 201: '201' };
	const GOAL_NAMES = { one: 'One deal', three: 'Three deals', 101: 'Pool 101', 201: 'Pool 201' };
	const GOALS_TOLD = { one: 'Whoever wins the deal wins.', three: 'The fewest points after three deals win.', 101: 'At 101 points you are out. The last one left wins.', 201: 'At 201 points you are out. The last one left wins.' };
</script>

{#snippet rules()}
	<p>You have 13 cards, and want them all in groups:</p>
	<p><b>Sequence:</b> three or more in a row, of one suit. It's <b>pure</b> if no joker stands in for a card.<br /><b>Set:</b> three or four of the same rank, of different suits.</p>
	<p>You need at least two sequences, and one of them pure. Then any groups do.</p>
	<p>On your turn, take a card from the closed pile or the open one, and discard one. When everything fits, <b>declare</b>. The others count what they have left in no group: aces and pictures 10, jokers nothing, the rest their number, and at most 80. Without a pure sequence everything counts.</p>
	<p>With a bad hand you can <b>drop</b> before taking a card: 20 points on your first turn, 40 later.</p>
	<p><b>Jokers</b> stand for any card: the printed ones, and all cards of the rank that's shown.</p>
	<p class="small">Nobody can look at your cards, or choose their own: they follow from a secret on the device you joined with, and are checked at the end. That's why you play on that device. Since no app knows what the others hold, cards are dealt as from many packs. You never get a third copy of a card you have, but more of them can be about than in two real packs.</p>
{/snippet}

{#snippet options(chosen: Partial<model.Options>)}
	<div>
		<p class="small label">Play for</p>
		<div class="chips">{#each model.GOALS as goal}<button type="button" class="chip" aria-pressed={(chosen.goal ?? 'one') === goal} onclick={() => (chosen.goal = goal)}>{GOAL_NAMES[goal]}</button>{/each}</div>
		<p class="small label under">{GOALS_TOLD[chosen.goal ?? 'one']}</p>
	</div>
	<Switch label="Jokers" about="Printed ones, and one rank that's picked for every deal." bind:on={() => chosen.jokers ?? true, (on) => (chosen.jokers = on)} />
	<div>
		<p class="small label">Time for a turn</p>
		<div class="seg">{#each model.WAITS as wait}<button type="button" aria-pressed={(chosen.wait ?? 720) === wait} onclick={() => (chosen.wait = wait)}>{wait < 60 ? `${wait} min` : wait < 1440 ? `${wait / 60} h` : `${wait / 1440} days`}</button>{/each}</div>
	</div>
{/snippet}

{#snippet status(match: model.Playing)}{told(match)}{/snippet}

{#snippet board(match: model.Playing, { act, also, mine, turn }: Seat<model.Move>)}
	{@const { d, o } = match}
	{@const seat = match.pl.indexOf(me)}
	{@const self = d.seats[seat]}
	{@const playing = mine && self && model.isIn(self) && d.st === 'play'}
	{@const myTurn = turn && d.st === 'play'}
	{@const when = `${match.id} ${d.deal} ${match.n}`}
	{@const top = d.pile.at(-1)}
	<Players {room} users={match.pl.filter((user) => user !== me)} turn={match.st === 'on' && d.st === 'play' ? match.pl[d.turn] : null} gone={(user) => !model.isIn(d.seats[match.pl.indexOf(user)])} did={(user) => did(match, user)}>
		{#snippet about(user)}
			{@const each = d.seats[match.pl.indexOf(user)]}
			{each.out ? 'Out' : o.goal === 'one' ? (each.points === null ? '13 cards' : `${each.points} points`) : `${each.score}${LIMITS[o.goal] ? ` of ${LIMITS[o.goal]}` : ''} points`}
		{/snippet}
	</Players>

	{#if d.st === 'play'}
		{#if d.before && !self?.log.length}<p class="small">{before(match)}</p>{/if}
		<div class="felt">
			<button class="pile" class:ready={myTurn && !d.drew} disabled={!myTurn || d.drew || store.saving} onclick={() => act({ draw: 'closed' })}>
				<span class="stack"><Card width="3.5rem" /></span><span>Closed</span>
			</button>
			<button class="pile" class:ready={myTurn && !d.drew && top !== undefined && !isWild(top, d.wild)} disabled={!myTurn || d.drew || store.saving || top === undefined || isWild(top, d.wild)} onclick={() => act({ draw: 'open' })}>
				{#if top === undefined}<span class="slot"></span>{:else}{#key d.pile.length}<span class="in"><Card card={top} width="3.5rem" wild={isWild(top, d.wild)} /></span>{/key}{/if}<span>Open</span>
			</button>
			{#if d.joker !== null}
				<span class="pile joker"><Card card={d.joker} width="2.5rem" wild /><span>Joker</span></span>
			{/if}
		</div>
	{:else}
		<ul class="list">
			{#each match.pl.map((user, i) => ({ user, each: d.seats[i], i })).filter(({ each }) => each.points !== null || model.isIn(each)).sort((a, b) => (a.each.points ?? 99) - (b.each.points ?? 99)) as { user, each, i } (user)}
				<li class="result">
					<p><b>{name(user)}</b><span class="small">{i === d.winner ? 'Won' : each.dropped ? 'Dropped' : ''}</span><b class="points">{each.points ?? '…'}</b></p>
					{#if each.hand}<Melds groups={grouped(arrange(each.hand, d.wild))} wild={d.wild} width="2.125rem" />{/if}
				</li>
			{/each}
		</ul>
	{/if}

	{#if playing}
		{@const hand = handed(match)}
		{#if hand}
			{@const arranged = arrange(hand, d.wild, hand.length > model.HAND)}
			{@const groups = bySuit ? suits(hand, d.wild) : grouped(arranged)}
			{@const chosen = picked?.when === when ? picked : null}
			<div class="tools">
				<div class="seg">
					<button aria-pressed={!bySuit} onclick={() => ((bySuit = false), (picked = null))}>Groups</button>
					<button aria-pressed={bySuit} onclick={() => ((bySuit = true), (picked = null))}>Suits</button>
				</div>
				<span class="small lacks">{lacks(arranged)}</span>
			</div>
			<Melds {groups} wild={d.wild} picked={chosen?.at ?? null} fresh={d.drew && myTurn ? hand.at(-1) : null} pick={myTurn && d.drew ? (at, card) => (picked = chosen?.at === at ? null : { at, card, when }) : undefined} />
			{#if myTurn}
				<div class="moves">
					{#if !d.drew}
						<p class="small grow">Take a card from a pile.</p>
						<button class="btn quiet" disabled={store.saving} onclick={() => act({ fold: true })}>Drop ({self.log.length ? model.DROP.middle : model.DROP.first} points)</button>
					{:else}
						{#if !chosen && !arranged.done}<p class="small grow">Tap the card to discard.</p>{/if}
						{#if chosen}<button class="btn {arranged.done ? 'tonal' : 'filled'}" disabled={store.saving || chosen.card === d.took} onclick={() => act({ drop: chosen.card })}>{chosen.card === d.took ? 'Not the one you just took' : `Discard ${short(chosen.card)}`}</button>{/if}
						{#if arranged.done && arranged.spare !== null}
							{@const last = arranged.spare}
							<button class="btn filled" disabled={store.saving} onclick={() => act({ show: model.linkFor(secretFor(match.id), d.deal), last })}><Icon name="trophy" /> Declare</button>
						{/if}
					{/if}
				</div>
			{/if}
		{:else}
			<p class="banner"><Icon name="visibility_off" /> Your cards are on the device you joined with. Play there.</p>
		{/if}
	{:else if mine && self && d.st !== 'over' && self.dropped}
		<p class="small">You dropped, for {self.points} points. {self.away ? '' : 'You play again in the next deal.'}</p>
	{/if}
	{#if mine && self && match.st === 'on' && !self.out}
		{#if self.away}<button class="btn filled" disabled={store.saving} onclick={() => also({ back: true })}>I'm back</button>
		{:else if d.st === 'over'}<button class="btn filled" disabled={store.saving} onclick={() => also({ go: d.deal })}><Icon name="skip_next" /> Next deal</button>{/if}
	{/if}
	{#if self && o.goal !== 'one'}<p class="small">You have {self.score}{LIMITS[o.goal] ? ` of ${LIMITS[o.goal]}` : ''} points.</p>{/if}
{/snippet}

<Lobby {store} {room} {me} {model} title="Rummy" icon="style" lateLabel="Go on without them" seated promise={(id) => model.promiseOf(secretFor(id))} {heading} {rules} {options} {status} {board} />

<style>
	.label {
		margin-bottom: 0.375rem;
	}
	.under {
		margin: 0.375rem 0 0;
	}
	.felt {
		display: flex;
		align-items: flex-end;
		justify-content: center;
		gap: 1.25rem;
		padding: 0.875rem 0.5rem 0.625rem;
		border-radius: var(--radius-xl);
		background: #1d6b48;
		color: #fff;
	}
	.pile {
		display: grid;
		justify-items: center;
		gap: 0.375rem;
		padding: 0.25rem;
		color: #fff;
		font-size: 0.8125rem;
		font-weight: 700;
		line-height: 1.2;
	}
	.stack {
		display: inline-flex;
		border-radius: 0.6rem;
		box-shadow:
			2px 2px 0 rgb(255 255 255 / 0.55),
			4px 4px 0 rgb(255 255 255 / 0.3);
	}
	.ready > :first-child {
		border-radius: 0.6rem;
		outline: 3px solid #ffd166;
		outline-offset: 3px;
	}
	.slot {
		width: 3.5rem;
		height: 4.9rem;
		border: 2px dashed rgb(255 255 255 / 0.3);
		border-radius: 0.56rem;
	}
	.in {
		display: inline-flex;
		animation: come 0.35s var(--spring);
	}
	.tools {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.75rem;
	}
	.tools .seg button {
		min-height: 2.25rem;
		font-size: 0.875rem;
	}
	.lacks {
		text-align: end;
		line-height: 1.25;
	}
	.moves {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		min-height: 3rem;
	}
	.moves .btn {
		flex: 1;
		min-height: 3rem;
		padding: 0 0.75rem;
	}
	.grow {
		flex: 1;
	}
	.result {
		display: grid;
		gap: 0.5rem;
		padding: 0.75rem 1rem;
	}
	.result p {
		display: flex;
		align-items: baseline;
		gap: 0.5rem;
	}
	.points {
		margin-inline-start: auto;
		font-variant-numeric: tabular-nums;
	}
	@keyframes come {
		from {
			opacity: 0;
			transform: translateY(-1rem) rotate(-6deg);
		}
	}
</style>
