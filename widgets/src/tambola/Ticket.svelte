<script lang="ts">
	import type { Ticket } from './model.ts';

	interface Props {
		ticket: Ticket;
		marked: (number: number) => boolean;
		/** Marking by hand. */
		mark?: (number: number) => void;
		/** Called last. */
		latest?: number;
		label: string;
	}
	let { ticket, marked, mark, latest, label }: Props = $props();
</script>

<div class="ticket" role="group" aria-label={label}>
	{#each ticket.flat() as number}
		{#if number === null}
			<span></span>
		{:else}
			<button class:marked={marked(number)} class:latest={number === latest && marked(number)} disabled={!mark} aria-pressed={marked(number)} onclick={() => mark?.(number)}>{number}</button>
		{/if}
	{/each}
</div>

<style>
	.ticket {
		display: grid;
		grid-template-columns: repeat(9, 1fr);
		gap: 3px;
		padding: 6px;
		border-radius: var(--radius-m);
		background: var(--primary);
	}
	.ticket > * {
		display: grid;
		place-items: center;
		aspect-ratio: 1 / 1.15;
		max-height: 3.5rem;
		width: 100%;
		padding: 0;
		border-radius: 6px;
		background: color-mix(in srgb, var(--primary), var(--surface-container-lowest) 72%);
	}
	.ticket button {
		position: relative;
		background: var(--surface-container-lowest);
		color: var(--on-surface);
		font-size: clamp(0.9375rem, 4.6cqi, 1.375rem);
		font-weight: 700;
		font-variant-numeric: tabular-nums;
	}
	.ticket .marked {
		background: var(--tertiary-container);
		color: var(--on-tertiary-container);
	}
	.latest {
		animation: pop 0.5s var(--spring);
	}
	@keyframes pop {
		from {
			transform: scale(1.4);
		}
	}
</style>
