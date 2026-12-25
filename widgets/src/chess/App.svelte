<script lang="ts">
	import Icon from '../lib/Icon.svelte';
	import Lobby from '../lib/Lobby.svelte';
	import Board from './Board.svelte';
	import Piece from './Piece.svelte';
	import type { Result, Seat, Started } from '../lib/matches.ts';
	import type { AppProps } from '../lib/types.ts';
	import * as model from './model.ts';

	let { store, room, me }: AppProps<model.State, model.Op> = $props();
	type Playing = Started<model.Data, model.Options, Result>;
	const SIDES: [side: model.Options['side'], label: string][] = [['white', 'White'], ['any', 'Random'], ['black', 'Black']];
	type Type = 'p' | 'n' | 'b' | 'r' | 'q';
	const names: Record<Type, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen' };

	/** What each side has taken, and who's ahead. */
	function taken(fen: string) {
		const full: [Type, count: number][] = [['p', 8], ['n', 2], ['b', 2], ['r', 2], ['q', 1]];
		const worth: Partial<Record<string, number>> = { p: 1, n: 3, b: 3, r: 5, q: 9 };
		const board = fen.split(' ')[0];
		const lost = (side: number) =>
			full.flatMap(([type, count]) => {
				const letter = side === 0 ? type.toUpperCase() : type;
				return Array<Type>(Math.max(0, count - board.split(letter).length + 1)).fill(type);
			});
		const points = (side: number) => [...board].reduce((sum, letter) => sum + (letter === (side === 0 ? letter.toUpperCase() : letter.toLowerCase()) ? (worth[letter.toLowerCase()] ?? 0) : 0), 0);
		return [0, 1].map((side) => ({ pieces: lost(1 - side), ahead: points(side) - points(1 - side) }));
	}
</script>

{#snippet badge(match: Playing, user: string)}
	<svg viewBox="2 2 41 41" width="32" height="32" aria-hidden="true"><Piece type="k" white={match.d.side[0] === user} /></svg>
{/snippet}

{#snippet options(chosen: Partial<model.Options>)}
	<p>You play</p>
	<div class="seg">
		{#each SIDES as [side, label] (side)}
			<button type="button" aria-pressed={(chosen.side ?? 'any') === side} onclick={() => (chosen.side = side)}>{label}</button>
		{/each}
	</div>
{/snippet}

{#snippet rules()}
	<p>The usual rules, with castling, en passant and promotion. Tap a piece to see where it can go, or drag it.</p>
	<p class="small">It's a draw when the same position comes up three times, after fifty moves without a capture or pawn move, or if you both agree. There's no clock: if someone hasn't moved for 3 days, the other can claim the win.</p>
{/snippet}

{#snippet board(match: Playing, { act, mine, turn }: Seat<model.Move>)}
	{@const flipped = match.d.side[1] === me}
	{@const sides = taken(match.d.fen)}
	{#snippet captures(side: number)}
		<p class="taken" aria-label="Taken: {sides[side].pieces.map((type) => names[type]).join(', ') || 'nothing'}">
			{#each sides[side].pieces as type}<svg viewBox="6 4 33 36" width="20" height="22" aria-hidden="true"><Piece {type} white={side === 1} /></svg>{/each}
			{#if sides[side].ahead > 0}<span class="small">+{sides[side].ahead}</span>{/if}
		</p>
	{/snippet}
	<div class="table">
		<div class="play">
			{@render captures(flipped ? 0 : 1)}
			<Board {match} {flipped} {turn} onmove={(m) => act({ m })} />
			{@render captures(flipped ? 1 : 0)}
		</div>
		<div class="side">
			<ol class="moves card" aria-label="Moves" {@attach (list) => { void match.d.san.length; list.scrollTop = list.scrollHeight; list.scrollLeft = list.scrollWidth; }}>
				{#each { length: Math.ceil(match.d.san.length / 2) } as _, i}
					<li><span class="small">{i + 1}.</span><span>{match.d.san[2 * i]}</span><span>{match.d.san[2 * i + 1] ?? ''}</span></li>
				{:else}
					<li class="none small">No moves yet</li>
				{/each}
			</ol>
			{#if match.st === 'on' && mine}
				{#if match.d.draw && match.d.draw !== me}
					<div class="card offer">
						<p>{room.name(match.d.draw)} offers a draw.</p>
						<button class="btn tonal" onclick={() => act({ draw: true })}><Icon name="handshake" /> Accept</button>
					</div>
				{:else}
					<button class="btn quiet" disabled={match.d.draw === me} onclick={() => act({ draw: true })}>
						<Icon name="handshake" /> {match.d.draw === me ? 'Draw offered' : 'Offer a draw'}
					</button>
				{/if}
			{/if}
		</div>
	</div>
{/snippet}

<Lobby {store} {room} {me} {model} title="Chess" icon="chess" lateLabel="Claim the win" order={(match) => match.d.side} {options} {rules} {board} {badge} />

<style>
	svg {
		display: block;
	}
	.table {
		display: grid;
		gap: 0.75rem;
	}
	.play {
		display: grid;
		gap: 0.375rem;
		width: 100%;
		max-width: max(16rem, min(34rem, 100vh - 14rem));
		margin-inline: auto;
	}
	.taken {
		display: flex;
		align-items: center;
		min-height: 1.5rem;
	}
	.taken svg + svg {
		margin-inline-start: -7px;
	}
	.taken .small {
		margin-inline-start: 0.375rem;
	}
	.side {
		display: grid;
		align-content: start;
		gap: 0.75rem;
	}
	.moves {
		display: flex;
		gap: 0.875rem;
		margin: 0;
		padding: 0.75rem 1rem;
		overflow: auto;
		list-style: none;
		font-size: 0.9375rem;
	}
	.moves li {
		display: flex;
		gap: 0.375rem;
		flex: none;
	}
	.offer {
		display: grid;
		gap: 0.75rem;
	}
	@container (min-width: 40rem) {
		.table {
			grid-template-columns: 1fr 11rem;
		}
		.moves {
			display: block;
			height: 16rem;
		}
		.moves li:not(.none) {
			display: grid;
			grid-template-columns: 1.75rem 1fr 1fr;
			line-height: 1.9;
		}
	}
</style>
