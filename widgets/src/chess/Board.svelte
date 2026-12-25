<script lang="ts">
	import { Chess, type PieceSymbol } from 'chess.js';
	import Dialog from '../lib/Dialog.svelte';
	import Piece from './Piece.svelte';
	import type { Started } from '../lib/matches.ts';
	import type { Data, Options } from './model.ts';

	let { match, flipped, turn, onmove }: { match: Started<Data, Options, unknown>; flipped: boolean; turn: boolean; onmove: (move: string) => void } = $props();
	const names: Record<PieceSymbol, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };

	// Its own value, so only a new position counts as a change, not every update of the match.
	const fen = $derived(match.d.fen);
	const chess = $derived(new Chess(fen));
	const moves = $derived(turn ? chess.moves({ verbose: true }) : []);
	const squares = $derived.by(() => {
		const all = chess.board().flatMap((rank, y) => rank.map((piece, x) => ({ name: 'abcdefgh'[x] + (8 - y), dark: (x + y) % 2 === 1, piece })));
		return flipped ? all.reverse() : all;
	});
	const check = $derived(chess.inCheck() ? chess.turn() : null);

	let picked = $state<string | null>(null);
	let promoting = $state<{ from: string; to: string } | null>(null);
	let focused = $state(0);
	let drag = $state.raw<{ from: string; x: number; y: number; dx: number; dy: number; moved: boolean } | null>(null);
	let board: HTMLElement;
	const targets = $derived(new Set<string>(moves.filter((move) => move.from === picked).map((move) => move.to)));

	// The position moved on: nothing's picked any more.
	$effect(() => {
		void fen;
		picked = null;
		promoting = null;
	});

	function go(from: string, to: string) {
		const found = moves.filter((move) => move.from === from && move.to === to);
		if (!found.length) return false;
		if (found[0].promotion) promoting = { from, to };
		else onmove(from + to);
		return true;
	}

	function press(name: string) {
		if (picked && picked !== name && go(picked, name)) return;
		picked = picked !== name && moves.some((move) => move.from === name) ? name : null;
	}

	function down(event: PointerEvent & { currentTarget: HTMLElement }, name: string) {
		if (event.button !== 0 || !moves.some((move) => move.from === name)) return;
		drag = { from: name, x: event.clientX, y: event.clientY, dx: 0, dy: 0, moved: false };
		event.currentTarget.setPointerCapture(event.pointerId);
	}
	function move(event: PointerEvent) {
		if (!drag) return;
		const dx = event.clientX - drag.x;
		const dy = event.clientY - drag.y;
		if (!drag.moved && Math.hypot(dx, dy) < 6) return;
		picked = drag.from;
		drag = { ...drag, dx, dy, moved: true };
	}
	let dropped = false;
	function up(event: PointerEvent) {
		if (!drag) return;
		const { from, moved } = drag;
		drag = null;
		if (!moved) return;
		// The click that follows isn't one.
		dropped = true;
		setTimeout(() => (dropped = false));
		const box = board.getBoundingClientRect();
		const x = Math.floor(((event.clientX - box.left) / box.width) * 8);
		const y = Math.floor(((event.clientY - box.top) / box.height) * 8);
		if (x < 0 || x > 7 || y < 0 || y > 7 || !go(from, squares[y * 8 + x].name)) picked = null;
	}

	const steps: Partial<Record<string, number>> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -8, ArrowDown: 8 };
	function key(event: KeyboardEvent) {
		const step = steps[event.key];
		if (!step) return;
		event.preventDefault();
		const to = focused + step;
		if (to < 0 || to > 63 || (Math.abs(step) === 1 && to >> 3 !== focused >> 3)) return;
		focused = to;
		(board.children[to] as HTMLElement).focus();
	}

	const label = ({ name, piece }: (typeof squares)[number]) => (piece ? `${name}, ${piece.color === 'w' ? 'white' : 'black'} ${names[piece.type]}` : name) + (targets.has(name) ? ', can move here' : '');
</script>

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<div class="board" class:turn role="group" aria-label="Chess board" bind:this={board} onkeydown={key}>
	{#each squares as square, i (square.name)}
		{@const { name, piece } = square}
		<button
			class:dark={square.dark}
			class:last={match.d.last?.includes(name)}
			class:picked={picked === name}
			class:target={targets.has(name)}
			class:takes={targets.has(name) && piece}
			class:check={piece?.type === 'k' && piece.color === check}
			aria-label={label(square)}
			tabindex={i === focused ? 0 : -1}
			onfocus={() => (focused = i)}
			onclick={() => !dropped && press(name)}
			onpointerdown={(event) => down(event, name)}
			onpointermove={move}
			onpointerup={up}
			onpointercancel={() => (drag = null)}
		>
			{#if i % 8 === 0}<span class="rank">{name[1]}</span>{/if}
			{#if i >= 56}<span class="file">{name[0]}</span>{/if}
			{#if piece}
				<svg viewBox="0 0 45 45" aria-hidden="true" class:dragged={drag?.moved && drag.from === name} style:translate={drag?.moved && drag.from === name ? `${drag.dx}px ${drag.dy}px` : null}>
					<Piece type={piece.type} white={piece.color === 'w'} />
				</svg>
			{/if}
		</button>
	{/each}
</div>

{#if promoting}
	{@const { from, to } = promoting}
	<Dialog title="Promote to" onclose={() => { promoting = null; picked = null; }}>
		<div class="choices">
			{#each ['q', 'r', 'b', 'n'] as const as type}
				<button type="button" aria-label={names[type]} onclick={() => onmove(from + to + type)}>
					<svg viewBox="0 0 45 45"><Piece {type} white={chess.turn() === 'w'} /></svg>
				</button>
			{/each}
		</div>
	</Dialog>
{/if}

<style>
	.board {
		display: grid;
		grid-template: repeat(8, minmax(0, 1fr)) / repeat(8, minmax(0, 1fr));
		aspect-ratio: 1;
		border-radius: var(--radius-m);
		overflow: hidden;
		user-select: none;
		--light: color-mix(in oklab, var(--secondary-container) 32%, #fffaf5);
		--shade: color-mix(in oklab, var(--primary) 42%, #a08a7e);
	}
	:global([data-theme='dark']) .board {
		--light: color-mix(in oklab, var(--secondary-container) 25%, #d3c3b9);
		--shade: color-mix(in oklab, var(--secondary-container) 45%, #87736a);
	}
	.board button {
		position: relative;
		padding: 0;
		background: var(--light);
		color: var(--shade);
	}
	.board button.dark {
		background: var(--shade);
		color: var(--light);
	}
	.turn button {
		touch-action: none;
	}
	.board button::before {
		content: '';
		position: absolute;
		inset: 0;
	}
	.board .last::before {
		background: rgb(255 193 7 / 0.42);
	}
	.board .picked::before {
		background: color-mix(in srgb, transparent, var(--tertiary-container) 65%);
	}
	.board .check::before {
		background: radial-gradient(#ff1c1c 20%, rgb(255 28 28 / 0.1) 75%);
	}
	.board .target::after {
		content: '';
		position: absolute;
		inset: 34%;
		border-radius: 50%;
		background: rgb(20 12 8 / 0.32);
	}
	.board .takes::after {
		inset: 5%;
		background: none;
		border: 5px solid rgb(20 12 8 / 0.36);
	}
	.board button:focus-visible {
		z-index: 1;
		outline: 3px solid var(--tertiary-container);
		outline-offset: -3px;
	}
	svg {
		position: relative;
		display: block;
		width: 100%;
	}
	svg.dragged {
		z-index: 2;
		pointer-events: none;
		filter: drop-shadow(0 6px 6px rgb(0 0 0 / 0.3));
	}
	.rank,
	.file {
		position: absolute;
		font-size: 0.6875rem;
		font-weight: 700;
		line-height: 1;
	}
	.rank {
		top: 3px;
		left: 3px;
	}
	.file {
		right: 3px;
		bottom: 3px;
	}
	.choices {
		display: grid;
		grid-template-columns: repeat(4, 1fr);
		gap: 0.5rem;
	}
	.choices button {
		padding: 0.25rem;
		border-radius: var(--radius-m);
		background: var(--surface-container-highest);
	}
</style>
