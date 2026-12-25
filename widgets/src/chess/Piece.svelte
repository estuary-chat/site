<script lang="ts">
	/* Our own pieces, drawn on a 45 × 45 square. */
	import type { PieceSymbol } from 'chess.js';

	let { type, white }: { type: PieceSymbol; white: boolean } = $props();
	const shapes: Record<PieceSymbol, string> = {
		p: 'M22.500 10a5.500 5.500 0 0 1 3.900 9.400c3.600 2.100 5.400 6.600 6.100 13.100h-20c.7-6.500 2.500-11 6.100-13.100A5.500 5.500 0 0 1 22.500 10z',
		r: 'M11.500 9.500h5.500v3.800h3V9.500h5v3.800h3V9.500h5.500v8.300l-3.700 3.200 1.200 11.500h-17L15.200 21l-3.700-3.200z',
		n: 'M14.500 32.500c-.4-6.300 5.600-8.200 6.200-12.800-2.300 1.700-4.200 3.900-7.400 5-1.700.6-3.900-.7-3.900-2.800 0-2.400 3.200-5 4.300-8.200.8-2.300 2.500-4 5-4.700l1.400-3.300 3.700 3.400c6.700.7 10.200 6.900 10.200 14.400 0 3.700-.6 6.500-1.500 9z',
		b: 'M22.500 9.500c5 3.900 8.200 7.700 8.200 12.300 0 2.700-1.300 4.900-3.300 6.200l1.300 4.500H16.300l1.300-4.500c-2-1.300-3.300-3.500-3.300-6.200 0-4.600 3.200-8.400 8.200-12.300z',
		q: 'M9 14.500l6 7.300 1.900-11.300 5.600 9.500 5.600-9.500L30 21.800l6-7.300-3.800 18H12.800z',
		k: 'M22.500 14.500c2.300 0 3.800 1.400 3.900 3.300 2.300-1.900 8-2.400 9.200 1.700 1.200 4.200-2.700 6.700-4.100 13h-18c-1.400-6.300-5.300-8.800-4.100-13 1.200-4.100 6.900-3.600 9.200-1.700.1-1.900 1.600-3.300 3.900-3.300z'
	};
</script>

<g class="piece" class:white>
	{#if type === 'k'}<path d="M22.500 4.500v9M18.500 8h8" class="cross under" /><path d="M22.500 4.500v9M18.500 8h8" class="cross" />{/if}
	{#if type === 'b'}<circle cx="22.500" cy="7.500" r="2.600" />{/if}
	{#if type === 'q'}<circle cx="8.500" cy="12.500" r="2.300" /><circle cx="16.700" cy="8.800" r="2.300" /><circle cx="28.300" cy="8.800" r="2.300" /><circle cx="36.500" cy="12.500" r="2.300" />{/if}
	<path d={shapes[type]} />
	<rect x="10" y="32.500" width="25" height="6" rx="2.500" />
	{#if type === 'n'}<circle cx="19.300" cy="14.200" r="1.300" class="detail" />{/if}
	{#if type === 'b'}<path d="M22.500 16v7.500M18.800 19.700h7.400" class="line" />{/if}
	{#if type === 'k'}<path d="M22.500 20v7" class="line" />{/if}
	{#if type === 'r'}<path d="M16.500 21h12" class="line" />{/if}
</g>

<style>
	/* The same in every theme, as white and black mean something here. */
	.piece {
		--fill: #3a302c;
		--edge: #17110e;
		--detail: #f1e6e0;
	}
	:global([data-theme='dark']) .piece:not(.white) {
		--edge: #b3a196;
	}
	.white {
		--fill: #fffaf6;
		--edge: #3a302c;
		--detail: #3a302c;
	}
	path,
	rect,
	circle {
		fill: var(--fill);
		stroke: var(--edge);
		stroke-width: 1.6;
		stroke-linejoin: round;
	}
	.cross,
	.line {
		fill: none;
		stroke-linecap: round;
	}
	.cross.under {
		stroke-width: 4.6;
	}
	.cross:not(.under) {
		stroke: var(--fill);
		stroke-width: 2;
	}
	.line {
		stroke: var(--detail);
	}
	.detail {
		fill: var(--detail);
		stroke: none;
	}
</style>
