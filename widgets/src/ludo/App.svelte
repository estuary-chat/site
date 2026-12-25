<script lang="ts">
	import Lobby from '../lib/Lobby.svelte';
	import Board from './Board.svelte';
	import Die from './Die.svelte';
	import type { Seat, Started } from '../lib/matches.ts';
	import type { AppProps } from '../lib/types.ts';
	import { COLORS } from './colors.ts';
	import * as model from './model.ts';

	let { store, room, me }: AppProps<model.State, model.Op> = $props();
	type Playing = Started<model.Data, model.Options, model.Outcome>;

	const colorOf = (match: Playing, seat: number) => COLORS[match.d.seat[seat]];
	const who = (match: Playing, seat: number) => (match.pl[seat] === me ? 'You' : room.name(match.pl[seat]));

	function told(match: Playing) {
		const { last } = match.d;
		if (!last) return 'Roll a six to bring a token out.';
		const name = who(match, last.seat);
		if (last.hit.length) return `${name} rolled ${last.die} and sent ${who(match, last.hit[0][0]) === 'You' ? 'you' : who(match, last.hit[0][0])} back!`;
		if (last.token === null && match.d.die === null) return `${name} rolled ${last.die}: no move.`;
		if (last.to === model.homeOf(match.d.arms)) return `${name} rolled ${last.die} and brought a token home.`;
		return `${name} rolled ${last.die}.`;
	}
</script>

{#snippet badge(match: Playing, user: string)}
	{@const seat = match.pl.indexOf(user)}
	{@const [fill, ink, shape] = colorOf(match, seat)}
	{@const home = match.d.tok[seat].filter((place) => place === model.homeOf(match.d.arms)).length}
	<svg viewBox="-12 -12 24 24" width="30" height="30" role="img" aria-label="{home} of 4 home">
		<circle r="11" {fill} />
		<path d={shape} fill={ink} />
	</svg>
	<span class="count" class:out={match.d.out.includes(seat)}>{match.d.out.includes(seat) ? 'left' : `${home}/4`}</span>
{/snippet}

{#snippet rules()}
	<p>Bring all four of your tokens around the board and home. A six brings a token out of the yard. Land on someone's token to send it back, except on the coloured starts and the stars, which are safe.</p>
	<p>A six, sending someone back or bringing a token home gives you another turn. A third six in a row loses it. Home needs the exact number.</p>
	<p class="small">2 to 4 play on the classic board, 5 or 6 on one with six arms. The die comes from the ID the server gives each roll, so nobody can choose it, and everyone's app checks it. If someone's been away for 12 hours, any player can skip their turn.</p>
{/snippet}

{#snippet board(match: Playing, { act, turn }: Seat<model.Move>)}
	{@const { d } = match}
	{@const seat = match.pl.indexOf(me)}
	<div class="table">
		<Board {match} seat={turn ? seat : null} choose={(token) => act({ token })} />
		<div class="roll">
			<Die value={d.die ?? d.last?.die ?? 6} key={match.n} rolling={store.saving && turn && d.die === null} color={colorOf(match, d.last && d.die === null && !turn ? d.last.seat : d.turn)} />
			<p class="grow" aria-live="polite">{told(match)}</p>
			{#if turn}
				{#if d.die === null}
					<button class="btn filled" disabled={store.saving} onclick={() => act({ roll: true })}>Roll</button>
				{:else}
					<b>Choose a token</b>
				{/if}
			{/if}
		</div>
	</div>
{/snippet}

<Lobby {store} {room} {me} {model} title="Ludo" icon="casino" lateLabel="Skip their turn" {rules} {board} {badge} />

<style>
	svg {
		display: block;
		flex: none;
	}
	.count {
		order: 1;
		color: var(--on-surface-variant);
		font-size: 0.8125rem;
		font-variant-numeric: tabular-nums;
	}
	.table {
		display: grid;
		gap: 0.75rem;
	}
	.roll {
		display: flex;
		align-items: center;
		gap: 1rem;
		min-height: 5rem;
		padding: 0.75rem 1rem;
		border-radius: var(--radius-l);
		background: var(--surface-container-low);
	}
	.grow {
		flex: 1;
	}
	.roll .btn {
		min-width: 6rem;
		min-height: 3.25rem;
	}
</style>
