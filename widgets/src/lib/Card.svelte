<script lang="ts">
	/* A playing card. Without `card`, its back. The suits have four colours, easier to tell apart. */
	import { JOKER, RANKS, SUITS, nameOf, rankOf, suitOf } from './cards.ts';

	interface Props {
		card?: number | null;
		/** How wide it is, as CSS says it. */
		width?: string;
		/** Stands out: it's part of the winning hand, or chosen. */
		lit?: boolean;
		dim?: boolean;
		/** Counts as a joker in this game. */
		wild?: boolean;
	}
	let { card = null, width = '3rem', lit = false, dim = false, wild = false }: Props = $props();
	const COLORS = ['#1b7f4b', '#1f6fd0', '#d3302f', '#23232b'];
</script>

<span class="card" class:back={card === null} class:lit class:dim style:--w={width} style:--ink={card === null || card === JOKER ? '#7c3aed' : COLORS[suitOf(card)]} role="img" aria-label={card === null ? 'A hidden card' : `${nameOf(card)}${wild ? ', a joker in this game' : ''}`}>
	{#if card === JOKER}
		<b class="joker">★</b>
	{:else if card !== null}
		<b>{RANKS[rankOf(card)]}</b><i>{SUITS[suitOf(card)]}</i>
		{#if wild}<span class="wild">★</span>{/if}
	{/if}
</span>

<style>
	.card {
		position: relative;
		display: inline-flex;
		flex-direction: column;
		align-items: flex-start;
		flex: none;
		box-sizing: border-box;
		width: var(--w);
		height: calc(var(--w) * 1.4);
		padding: calc(var(--w) * 0.05) calc(var(--w) * 0.1);
		overflow: hidden;
		border: 1px solid rgb(0 0 0 / 0.22);
		border-radius: calc(var(--w) * 0.16);
		background: #fff;
		color: var(--ink);
		font-size: calc(var(--w) * 0.46);
		line-height: 1;
		user-select: none;
	}
	b {
		font-weight: 700;
		letter-spacing: -0.06em;
	}
	/* The suit as text, never as an emoji. */
	i {
		font-family: 'Segoe UI Symbol', 'Noto Sans Symbols 2', 'Noto Sans Symbols', 'Apple Symbols', sans-serif;
		font-style: normal;
		font-variant-emoji: text;
		line-height: 1.05;
	}
	/* On the left, like the rank: the next card may lie over the rest. */
	.joker {
		font-size: 1.25em;
	}
	.wild {
		position: absolute;
		left: 11%;
		bottom: 7%;
		color: #7c3aed;
		font-size: 0.55em;
	}
	.back {
		border: calc(var(--w) * 0.07) solid #fff;
		background: repeating-linear-gradient(45deg, var(--primary) 0 4px, color-mix(in srgb, var(--primary), #fff 25%) 4px 8px);
		box-shadow: 0 0 0 1px rgb(0 0 0 / 0.22);
	}
	.lit {
		box-shadow: 0 0 0 3px var(--primary);
	}
	.dim {
		opacity: 0.45;
	}
</style>
