<script lang="ts">
	import { untrack } from 'svelte';
	import type { Result, Started } from '../lib/matches.ts';
	import { COLORS } from '../lib/seats.ts';
	import type { Data, Options } from './model.ts';

	type Point = [x: number, y: number];
	/* Squares of 10 by 10, from the bottom left, one row to the right and the next to the left. */
	let { match, name }: { match: Started<Data, Options, Result>; name: (seat: number) => string } = $props();
	const d = $derived(match.d);

	function middle(square: number): Point {
		const row = Math.floor((square - 1) / 10);
		const along = (square - 1) % 10;
		return [(row % 2 ? 9 - along : along) * 10 + 5, 95 - row * 10];
	}
	const squares = Array.from({ length: 100 }, (_, i) => ({ n: i + 1, at: middle(i + 1) }));

	const ladders = $derived(
		d.jumps.filter(([from, to]) => to > from).map(([from, to]) => {
			const [[ax, ay], [bx, by]] = [middle(from), middle(to)];
			const length = Math.hypot(bx - ax, by - ay);
			return { x: ax, y: ay, turn: (Math.atan2(by - ay, bx - ax) * 180) / Math.PI, length, rungs: Array.from({ length: Math.floor(length / 4.5) - 1 }, (_, i) => (i + 1) * 4.5) };
		})
	);
	/** Snakes wind from the head down to the tail. */
	const snakes = $derived(
		d.jumps.filter(([from, to]) => to < from).map(([from, to], i) => {
			const [[ax, ay], [bx, by]] = [middle(from), middle(to)];
			const length = Math.hypot(bx - ax, by - ay);
			const [ux, uy] = [(bx - ax) / length, (by - ay) / length];
			const bends = Math.max(2, Math.round(length / 14));
			const point = (t: number, side: number): Point => [ax + (bx - ax) * t - uy * side, ay + (by - ay) * t + ux * side];
			let path = `M${ax} ${ay}`;
			for (let bend = 0; bend < bends; bend++) path += `Q${point((bend + 0.5) / bends, bend % 2 ? 6 : -6).join(' ')} ${point((bend + 1) / bends, 0).join(' ')}`;
			return { path, x: ax, y: ay, turn: (Math.atan2(uy, ux) * 180) / Math.PI, color: ['#2f9e5f', '#c2410c', '#7c3aed', '#0e7490'][i % 4] };
		})
	);

	/* A token goes where the die takes it first, then along the snake or ladder. */
	let halfway = $state.raw<{ seat: number; at: number } | null>(null);
	$effect(() => {
		const { last } = d;
		void match.n;
		if (!last || last.via === last.to) return;
		untrack(() => (halfway = { seat: last.seat, at: last.via }));
		const timer = setTimeout(() => (halfway = null), 650);
		return () => {
			clearTimeout(timer);
			halfway = null;
		};
	});
	const tokens = $derived.by(() => {
		const places = d.at.map((at, seat) => (halfway?.seat === seat ? halfway.at : at));
		return places.flatMap((place, seat) => {
			if (d.out.includes(seat)) return [];
			// Not on the board yet: in line at the first square's edge.
			const [x, y] = place ? middle(place) : [4, 96];
			const group = places.map((_, other) => other).filter((other) => places[other] === place && !d.out.includes(other));
			const angle = (group.indexOf(seat) / group.length) * 2 * Math.PI;
			const spread = group.length > 1 ? 2.3 : 0;
			return [{ seat, place, at: [x + spread * Math.cos(angle), y + spread * Math.sin(angle)], scale: group.length > 1 ? 0.75 : 1 }];
		});
	});
</script>

<svg viewBox="-1 -1 102 102" role="group" aria-label="Snakes and Ladders board">
	{#each squares as { n, at: [x, y] } (n)}
		<rect x={x - 4.8} y={y - 4.8} width="9.6" height="9.6" rx="2" class="square" class:odd={n % 2} class:last={n === 100} />
		<text x={x - 4} y={y - 1.9}>{n}</text>
	{/each}
	{#each ladders as { x, y, turn, length, rungs }}
		<g transform="translate({x} {y}) rotate({turn})" class="ladder">
			<path d="M0-1.500H{length}M0 1.500H{length}{rungs.map((at) => `M${at}-1.500V1.500`).join('')}" />
		</g>
	{/each}
	{#each snakes as { path, x, y, turn, color }}
		<path d={path} class="snake edge" />
		<path d={path} class="snake" stroke={color} />
		<g transform="translate({x} {y}) rotate({turn + 180})">
			<path d="M2.400 0h1.800m0 0 1-.7m-1 .7 1 .7" class="tongue" />
			<ellipse rx="2.600" ry="2" fill={color} stroke="#fff" stroke-width=".4" />
			<circle cx=".9" cy="-.8" r=".5" fill="#fff" /><circle cx=".9" cy=".8" r=".5" fill="#fff" />
		</g>
	{/each}
	{#each tokens as { seat, place, at, scale } (seat)}
		{@const [fill, ink, shape] = COLORS[seat]}
		<g class="token" style:transform="translate({at[0]}px, {at[1]}px) scale({scale})" role="img" aria-label="{name(seat)}: {place ? `square ${place}` : 'not on the board yet'}">
			<circle r="3.700" {fill} stroke="#fff" stroke-width=".8" />
			<path d={shape} fill={ink} transform="scale(.34)" />
		</g>
	{/each}
</svg>

<style>
	svg {
		display: block;
		width: 100%;
		border-radius: var(--radius-m);
		background: var(--surface-container);
		user-select: none;
	}
	.square {
		fill: var(--surface-container-lowest);
	}
	.odd {
		fill: var(--surface-container-highest);
	}
	.last {
		fill: var(--tertiary-container);
	}
	text {
		fill: var(--on-surface-variant);
		font-size: 2.3px;
		font-weight: 700;
	}
	.ladder path {
		fill: none;
		stroke: #b7791f;
		stroke-width: 0.9;
		stroke-linecap: round;
		opacity: 0.9;
	}
	.snake {
		fill: none;
		stroke-width: 2;
		stroke-linecap: round;
	}
	.edge {
		stroke: #fff;
		stroke-width: 2.8;
	}
	.tongue {
		fill: none;
		stroke: #e5484d;
		stroke-width: 0.4;
	}
	.token {
		transition: transform 0.55s cubic-bezier(0.3, 1.1, 0.4, 1);
		filter: drop-shadow(0 0.5px 0.6px rgb(0 0 0 / 0.5));
	}
</style>
