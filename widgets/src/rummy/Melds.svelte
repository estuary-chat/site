<script lang="ts">
	/* Cards in groups, each with its name under it. With `pick`, they can be chosen. */
	import Card from '../lib/Card.svelte';
	import { nameOf } from '../lib/cards.ts';
	import { isWild } from './melds.ts';

	export interface Group {
		name: string;
		cards: number[];
		/** Counts, so it's marked as good. */
		good?: boolean;
	}
	interface Props {
		groups: Group[];
		wild: number | null;
		width?: string;
		/** Where in the groups, counting through them all, the chosen card is. */
		picked?: number | null;
		pick?: (at: number, card: number) => void;
		/** The card that just came. */
		fresh?: number | null;
	}
	let { groups, wild, width = '3rem', picked = null, pick, fresh = null }: Props = $props();
	const starts = $derived(groups.map((_, i) => groups.slice(0, i).reduce((sum, { cards }) => sum + cards.length, 0)));
	const freshAt = $derived(fresh === null ? -1 : groups.flatMap(({ cards }) => cards).lastIndexOf(fresh));
</script>

<div class="melds" style:--w={width}>
	{#each groups as { name, cards, good }, g (g)}
		<div class="meld">
			<div class="cards">
				{#each cards as card, i (`${card} ${cards.slice(0, i).filter((other) => other === card).length}`)}
					{@const at = starts[g] + i}
					{#if pick}
						<button class="one" class:up={picked === at} class:fresh={freshAt === at} aria-pressed={picked === at} aria-label={nameOf(card)} onclick={() => pick(at, card)}><Card {card} {width} wild={isWild(card, wild)} lit={picked === at} /></button>
					{:else}<span class="one"><Card {card} {width} wild={isWild(card, wild)} /></span>{/if}
				{/each}
			</div>
			<span class="name" class:good>{name}</span>
		</div>
	{/each}
</div>

<style>
	.melds {
		display: flex;
		flex-wrap: wrap;
		gap: 0.625rem 0.75rem;
	}
	.meld {
		display: grid;
		gap: 0.25rem;
	}
	.cards {
		display: flex;
	}
	.one {
		display: inline-flex;
		padding: 0;
		border-radius: calc(var(--w) * 0.16);
		transition: transform 0.15s var(--spring);
	}
	.one + .one {
		margin-inline-start: calc(var(--w) * -0.42);
	}
	.up {
		transform: translateY(-0.5rem);
	}
	.fresh {
		animation: come 0.45s var(--spring);
	}
	.name {
		overflow: hidden;
		color: var(--on-surface-variant);
		font-size: 0.75rem;
		font-weight: 700;
		line-height: 1.2;
	}
	.good {
		color: var(--primary);
	}
	@keyframes come {
		from {
			opacity: 0;
			transform: translateY(-2rem);
		}
	}
</style>
