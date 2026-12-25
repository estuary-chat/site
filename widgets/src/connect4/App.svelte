<script lang="ts">
	import Lobby from '../lib/Lobby.svelte';
	import type { Seat, Started } from '../lib/matches.ts';
	import type { AppProps } from '../lib/types.ts';
	import * as model from './model.ts';

	let { store, room, me }: AppProps<model.State, model.Op> = $props();
	const { COLUMNS, ROWS } = model;
	let hover = $state<number | null>(null);
	const height = (board: model.Data['board'], column: number) => {
		let row = 0;
		while (row < ROWS && board[row * COLUMNS + column] !== null) row++;
		return row;
	};
	type Playing = Started<model.Data, model.Options, model.Outcome>;
	const colorOf = (match: Playing, user: string) => match.d.order.indexOf(user);
</script>

{#snippet disc(color: number)}
	<circle r="42" class="disc c{color}" />
	<!-- Told apart by shape too, not only by colour. -->
	{#if color === 0}<circle r="25" class="mark c0" />{:else}<path d="M0-26 26 0 0 26-26 0z" class="mark c1" />{/if}
{/snippet}

{#snippet badge(match: Playing, user: string)}
	<svg viewBox="-46 -46 92 92" width="28" height="28" aria-hidden="true">{@render disc(colorOf(match, user))}</svg>
{/snippet}

{#snippet rules()}
	<p>Drop your discs into the columns, one each in turn. Four in a row wins: across, up or diagonally.</p>
	<p class="small">Chance decides who begins. If someone hasn't played for 3 days, the other can claim the win.</p>
{/snippet}

{#snippet board(match: Playing, { act, turn }: Seat<model.Move>)}
	{@const { d, res } = match}
	{@const mine = colorOf(match, me)}
	<div class="board" class:over={res}>
		<svg viewBox="0 0 700 600" role="img" aria-label="Board, {d.moves} discs played">
			<defs>
				<mask id="holes-{match.id}">
					<rect width="700" height="600" fill="#fff" />
					{#each { length: COLUMNS * ROWS } as _, i}<circle cx={(i % COLUMNS) * 100 + 50} cy={Math.floor(i / COLUMNS) * 100 + 50} r="40" fill="#000" />{/each}
				</mask>
			</defs>
			{#each d.board as color, cell (cell)}
				{@const row = ROWS - 1 - Math.floor(cell / COLUMNS)}
				{#if color !== null}
					<g transform="translate({(cell % COLUMNS) * 100 + 50} {row * 100 + 50})">
						<g class="drop" class:won={res?.line?.includes(cell)} style:--from="{-(row + 1) * 100}px" style:--time="{0.18 + row * 0.05}s">{@render disc(color)}</g>
					</g>
				{/if}
			{/each}
			<rect width="700" height="600" class="front" mask="url(#holes-{match.id})" />
			{#each res?.line ?? [] as cell}
				<circle cx={(cell % COLUMNS) * 100 + 50} cy={(ROWS - 1 - Math.floor(cell / COLUMNS)) * 100 + 50} r="43" class="ring" />
			{/each}
			{#if turn && hover !== null && height(d.board, hover) < ROWS}
				<g transform="translate({hover * 100 + 50} {(ROWS - 1 - height(d.board, hover)) * 100 + 50})" class="ghost">{@render disc(mine)}</g>
			{/if}
		</svg>
		{#if turn}
			<div class="columns">
				{#each { length: COLUMNS } as _, column}
					<button
						aria-label="Column {column + 1}"
						disabled={height(d.board, column) === ROWS}
						onclick={() => act({ c: column })}
						onpointerenter={(event) => event.pointerType === 'mouse' && (hover = column)}
						onpointerleave={() => (hover = null)}
						onfocus={(event) => event.currentTarget.matches(':focus-visible') && (hover = column)}
						onblur={() => (hover = null)}
					></button>
				{/each}
			</div>
		{/if}
	</div>
{/snippet}

<Lobby {store} {room} {me} {model} title="Connect 4" icon="grid_view" lateLabel="Claim the win" order={(match) => match.d.order} {rules} {board} {badge} />

<style>
	.board {
		position: relative;
		width: 100%;
		max-width: min(34rem, calc((100vh - 13rem) * 7 / 6));
		min-width: min(100%, 16rem);
		margin-inline: auto;
		border-radius: var(--radius-xl);
		overflow: hidden;
		background: var(--surface-container-lowest);
	}
	svg {
		display: block;
	}
	.board svg {
		width: 100%;
	}
	.front {
		fill: var(--surface-container-highest);
	}
	.disc.c0 {
		fill: var(--primary-container);
	}
	.disc.c1 {
		fill: var(--tertiary-container);
	}
	.mark {
		fill: none;
		stroke-width: 7;
		opacity: 0.45;
	}
	.mark.c0 {
		stroke: var(--on-primary-container);
	}
	.mark.c1 {
		stroke: var(--on-tertiary-container);
	}
	.drop {
		animation: drop var(--time) cubic-bezier(0.5, 0, 0.9, 0.6);
	}
	.ghost {
		opacity: 0.35;
	}
	.over .drop:not(.won) {
		opacity: 0.45;
	}
	.ring {
		fill: none;
		stroke: var(--on-surface);
		stroke-width: 7;
	}
	.columns {
		position: absolute;
		inset: 0;
		display: grid;
		grid-template-columns: repeat(7, 1fr);
	}
	.columns button:hover:enabled {
		background: color-mix(in srgb, transparent, var(--on-surface) 6%);
	}
	.columns button:focus-visible {
		outline-offset: -4px;
		border-radius: var(--radius-m);
	}
	@keyframes drop {
		from {
			transform: translateY(var(--from));
		}
	}
</style>
