<script lang="ts">
	/** `key`: anything that changes with each roll. `color`: the die's and its spots'. */
	let { value, key, rolling, color }: { value: number; key: unknown; rolling: boolean; color: string[] } = $props();
	const spots: Record<number, [x: number, y: number][]> = {
		1: [[0, 0]],
		2: [[-1, -1], [1, 1]],
		3: [[-1, -1], [0, 0], [1, 1]],
		4: [[-1, -1], [1, -1], [-1, 1], [1, 1]],
		5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]],
		6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]]
	};
</script>

{#key key}
	<svg viewBox="-32 -32 64 64" width="56" height="56" role="img" aria-label={rolling ? 'Rolling' : `Die: ${value}`} class:rolling>
		<rect x="-29" y="-29" width="58" height="58" rx="16" fill={color[0]} />
		{#each spots[value] as [x, y]}<circle cx={x * 14} cy={y * 14} r="5.500" fill={color[1]} />{/each}
	</svg>
{/key}

<style>
	svg {
		flex: none;
		animation: land 0.45s cubic-bezier(0.3, 1.5, 0.5, 1);
	}
	.rolling {
		animation: roll 0.5s linear infinite;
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
