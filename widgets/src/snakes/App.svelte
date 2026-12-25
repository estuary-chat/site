<script lang="ts">
	import Lobby from '../lib/Lobby.svelte';
	import Switch from '../lib/Switch.svelte';
	import Table from '../lib/Table.svelte';
	import Board from './Board.svelte';
	import type { Result, Seat, Started } from '../lib/matches.ts';
	import type { AppProps } from '../lib/types.ts';
	import * as model from './model.ts';

	let { store, room, me }: AppProps<model.State, model.Op> = $props();
	type Playing = Started<model.Data, model.Options, Result>;

	const who = (match: Playing, seat: number) => (match.pl[seat] === me ? 'You' : room.name(match.pl[seat]));
	/** Over and under the board, so it's never far from anyone's name. */
	const spots = (match: Playing) => [2, 1, 4, 5, 0, 3].map((seat) => (seat < match.pl.length ? seat : null));

	function told(match: Playing) {
		const { last, turn } = match.d;
		const mine = match.st === 'on' && match.pl[turn] === me;
		const ask = !mine ? '' : last?.seat === turn ? ' Roll again.' : ' Tap your die.';
		if (!last) return mine ? 'Tap your die to begin.' : 'First to 100 wins.';
		const name = who(match, last.seat);
		const what =
			last.to > last.via ? `climbed to ${last.to}!` : last.to < last.via ? `slid down to ${last.to}.` : last.via === last.from ? `needs exactly ${model.LAST - last.from}.` : `went to ${last.to}.`;
		return `${name} rolled ${last.die} and ${name === 'You' && what.startsWith('needs') ? what.replace('needs', 'need') : what}${ask}`;
	}
</script>

{#snippet rules()}
	<p>Tap your die to roll it, and your token moves that many squares. At the foot of a ladder it climbs up; on a snake's head it slides down to the tail. The first to reach 100 wins.</p>
	<p class="small">The die comes from the ID the server gives each roll, so nobody can choose it, and everyone's app checks it. If someone's been away for 12 hours, any player can skip their turn.</p>
{/snippet}

{#snippet options(chosen: Partial<model.Options>)}
	<div>
		<p class="small">Board</p>
		<div class="seg">
			{#each [['classic', 'Classic'], ['surprise', 'Surprise']] as const as [value, label]}
				<button type="button" aria-pressed={(chosen.board ?? 'classic') === value} onclick={() => (chosen.board = value)}>{label}</button>
			{/each}
		</div>
		{#if chosen.board === 'surprise'}<p class="small under">Other snakes and ladders every game.</p>{/if}
	</div>
	<Switch label="A six rolls again" bind:on={() => chosen.again ?? true, (on) => (chosen.again = on)} />
	<Switch label="Finish on the exact number" bind:on={() => chosen.exact ?? true, (on) => (chosen.exact = on)} />
{/snippet}

{#snippet status(match: Playing)}{told(match)}{/snippet}

{#snippet board(match: Playing, { act, turn }: Seat<model.Move>)}
	{@const { d } = match}
	<Table
		spots={spots(match)}
		name={(seat) => who(match, seat)}
		note={(seat) => (d.out.includes(seat) ? 'left' : `on ${d.at[seat]}`)}
		turn={match.st === 'on' ? d.turn : null}
		last={d.last}
		n={match.n}
		rolling={store.saving && turn}
		roll={turn ? () => act({ roll: true }) : undefined}
	>
		<Board {match} name={(seat) => who(match, seat)} />
	</Table>
{/snippet}

<Lobby {store} {room} {me} {model} title="Snakes and Ladders" icon="stairs" lateLabel="Skip their turn" seated {rules} {options} {status} {board} />

<style>
	.small {
		margin-bottom: 0.375rem;
	}
	.under {
		margin: 0.375rem 0 0;
	}
</style>
