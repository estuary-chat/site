<script lang="ts">
	/*
	 * A die. With `roll` it's a button, to be tapped. `key`: anything that changes with each roll;
	 * `color`: the die's and its spots'.
	 */
	interface Props {
		value: number;
		key: unknown;
		color: string[];
		rolling?: boolean;
		roll?: () => void;
	}
	let { value, key, color, rolling = false, roll }: Props = $props();
	const spots: Record<number, [x: number, y: number][]> = {
		1: [[0, 0]],
		2: [[-1, -1], [1, 1]],
		3: [[-1, -1], [0, 0], [1, 1]],
		4: [[-1, -1], [1, -1], [-1, 1], [1, 1]],
		5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]],
		6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]]
	};
</script>

{#snippet face()}
	{#key key}
		<svg viewBox="-32 -32 64 64" aria-hidden="true" class:rolling>
			<rect x="-29" y="-29" width="58" height="58" rx="16" fill={color[0]} />
			{#each spots[value] as [x, y]}<circle cx={x * 14} cy={y * 14} r="5.500" fill={color[1]} />{/each}
		</svg>
	{/key}
{/snippet}

{#if roll && !rolling}
	<button class="die ready" style:--ring={color[0]} aria-label="Roll the die" onclick={roll}>{@render face()}</button>
{:else}
	<span class="die" role="img" aria-label={rolling ? 'Rolling' : `Rolled ${value}`}>{@render face()}</span>
{/if}

<style>
	.die {
		display: grid;
		flex: none;
		width: 3rem;
		height: 3rem;
		padding: 0;
		border-radius: 14px;
	}
	.ready {
		animation: ask 1.1s ease-in-out infinite alternate;
	}
	.ready:active {
		transform: scale(0.9);
	}
	svg {
		width: 100%;
		height: 100%;
		animation: land 0.45s cubic-bezier(0.3, 1.5, 0.5, 1);
	}
	.rolling {
		animation: roll 0.5s linear infinite;
	}
	@keyframes ask {
		from {
			box-shadow: 0 0 0 0 color-mix(in srgb, transparent, var(--ring) 70%);
		}
		to {
			box-shadow: 0 0 0 7px color-mix(in srgb, transparent, var(--ring) 25%);
		}
	}
	@keyframes land {
		from {
			transform: rotate(-200deg) scale(0.6);
		}
	}
	@keyframes roll {
		to {
			transform: rotate(1turn);
		}
	}
</style>
