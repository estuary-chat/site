<script lang="ts">
	/*
	 * A dice game's board with its players around it, each with their die next to their name. It's
	 * the player who rolls who taps the die. Upright, the names go over and under the board; in a
	 * wide, low frame beside it, so the board is as big as there's room for.
	 */
	import type { Snippet } from 'svelte';
	import Die from './Die.svelte';
	import { COLORS } from './seats.ts';

	interface Props {
		/** Who's where: over the board left and right, below those, under it. A player, or null. */
		spots: (number | null)[];
		name: (player: number) => string;
		/** Next to the name: how far they are. */
		note?: (player: number) => string;
		/** Which of the six colours a player has. */
		color?: (player: number) => number;
		/** Whose turn it is; null once it's over. */
		turn: number | null;
		/** What was rolled last, and by whom. */
		last: { seat: number; die: number } | null;
		/** What's rolled and not used yet. */
		die?: number | null;
		/** The number of the turn. */
		n: number;
		rolling: boolean;
		/** When the user may roll. */
		roll?: () => void;
		children: Snippet;
	}
	let { spots, name, note, color = (player) => player, turn, last, die = null, n, rolling, roll, children }: Props = $props();
	const AREAS = ['tl', 'tr', 'ml', 'mr', 'bl', 'br'];
</script>

<div class="table">
	{#each spots as player, i (i)}
		{#if player !== null}
			{@const [fill, ink, shape] = COLORS[color(player)]}
			{@const on = player === turn}
			<div class="plate" class:on class:end={i % 2 === 1} class:low={i > 3} style:grid-area={AREAS[i]} style:--color={fill}>
				{#if on}
					<Die value={die ?? (last?.seat === player ? last.die : 6)} key="{n} {die}" color={[fill, ink]} {rolling} roll={die === null ? roll : undefined} />
				{:else if last?.seat === player}
					<span class="was"><Die value={last.die} key={n} color={[fill, ink]} /></span>
				{/if}
				<svg viewBox="-12 -12 24 24" width="26" height="26" aria-hidden="true">
					<circle r="11" {fill} />
					<path d={shape} fill={ink} />
				</svg>
				<span class="name"><b>{name(player)}</b>{#if note}<span class="small">{note(player)}</span>{/if}</span>
			</div>
		{/if}
	{/each}
	<div class="board">{@render children()}</div>
</div>

<style>
	.table {
		/* As big as fits with the header and the names. */
		--board: clamp(14rem, 100vh - 13.5rem, 38rem);
		display: grid;
		grid-template: 'tl tr' 'ml mr' 'board board' 'bl br' / minmax(0, 1fr) minmax(0, 1fr);
		gap: 0.375rem 0.75rem;
	}
	.board {
		grid-area: board;
		width: 100%;
		max-width: var(--board);
		min-width: 0;
		margin-inline: auto;
	}
	.plate {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		min-width: 0;
		min-height: 3rem;
	}
	.end {
		flex-direction: row-reverse;
		text-align: end;
	}
	.name {
		min-width: 0;
		line-height: 1.15;
	}
	.name > * {
		display: block;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	b {
		font-size: 0.9375rem;
	}
	.on b {
		text-decoration: underline 3px var(--color);
		text-underline-offset: 3px;
	}
	.small {
		font-variant-numeric: tabular-nums;
	}
	.was {
		opacity: 0.55;
		zoom: 0.7;
	}
	@media (min-aspect-ratio: 5/4) {
		.table {
			--board: clamp(13rem, 100vh - 6.5rem, 38rem);
			grid-template: 'tl board tr' 'ml board mr' 'bl board br' / minmax(6rem, 1fr) minmax(0, var(--board)) minmax(6rem, 1fr);
		}
		.low {
			align-self: end;
		}
	}
</style>
