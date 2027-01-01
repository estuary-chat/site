<script lang="ts">
	/*
	 * The wheel, drawn and turning. It turns from the press on (`waiting`), and once `spin` is
	 * there it slows down to where that one stopped. Only what comes in while it's shown turns it;
	 * what was there before is where it stands. `onstop`: it stands still.
	 */
	import { onMount, untrack } from 'svelte';
	import { COLORS } from '../lib/seats.ts';
	import { angleOf, type Stop } from './model.ts';

	interface Props {
		from: string[];
		stop: Stop | null;
		/** The latest spin's ID. */
		spin: string | null;
		waiting: boolean;
		/** What came up stands out. */
		lit: boolean;
		onstop: () => void;
	}
	let { from, stop, spin, waiting, lit, onstop }: Props = $props();

	/** Degrees a second, and how long it takes to stop. */
	const SPEED = 720;
	const SLOWING = 4500;
	/** Where the words end, short of the pointer. */
	const END = 83;
	const still = matchMedia('(prefers-reduced-motion: reduce)');

	// svelte-ignore state_referenced_locally
	let angle = $state(stop ? angleOf(stop, from.length) : 0);
	let frame = 0;
	const turn = (step: (now: number) => boolean) => {
		cancelAnimationFrame(frame);
		const next = (now: number) => {
			if (step(now)) frame = requestAnimationFrame(next);
			else frame = 0;
		};
		frame = requestAnimationFrame(next);
	};
	onMount(() => () => cancelAnimationFrame(frame));

	/** Slows down from full speed and stops at `to`, or anywhere. */
	function slow(to: number | null) {
		const first = angle;
		// As far as it gets at that speed, slowing evenly enough, to the nearest turn.
		const far = (SPEED * SLOWING) / 3000;
		const rest = to === null ? 0 : (((to - first - far) % 360) + 360) % 360;
		const way = far + (rest > 180 ? rest - 360 : rest);
		if (still.matches) {
			angle = (to ?? first) % 360;
			onstop();
			return;
		}
		let began = 0;
		turn((now) => {
			began ||= now;
			const t = Math.min((now - began) / SLOWING, 1);
			angle = first + way * (1 - (1 - t) ** 3);
			if (t < 1) return true;
			angle %= 360;
			onstop();
			return false;
		});
	}

	// svelte-ignore state_referenced_locally
	let shown = spin;
	let turning = false;
	$effect(() => {
		if (spin !== shown) {
			shown = spin;
			turning = false;
			untrack(() => slow(stop ? angleOf(stop, from.length) : null));
		} else if (waiting && !turning) {
			turning = true;
			if (still.matches) return;
			let last = 0;
			turn((now) => {
				if (last) angle += ((now - last) * SPEED) / 1000;
				last = now;
				return true;
			});
		} else if (!waiting && turning) {
			// It couldn't be sent: back to where it stood.
			turning = false;
			untrack(() => slow(stop ? angleOf(stop, from.length) : null));
		}
	});

	const part = $derived(360 / from.length);
	const point = (degrees: number, radius: number) => {
		const radians = (degrees * Math.PI) / 180;
		return `${(Math.cos(radians) * radius).toFixed(3)} ${(Math.sin(radians) * radius).toFixed(3)}`;
	};
	const slice = (i: number) => `M0 0 L${point(i * part, 96)} A96 96 0 ${part > 180 ? 1 : 0} 1 ${point((i + 1) * part, 96)}Z`;
	/** Six colours in turn, and never the same two side by side where the wheel closes. */
	const color = (i: number) => COLORS[i === from.length - 1 && i % COLORS.length === 0 && i > 0 ? 2 : i % COLORS.length];
	/** How long one unit along the edge of a part is, at a distance of 1 from the middle. */
	const wide = $derived(Math.min(1, (part * Math.PI) / 180));
	/** As big as its part of the wheel has room for. */
	const biggest = $derived(Math.min(11, wide * 38));
	/** From the pointer inwards, until the part gets too narrow. */
	const room = $derived(END - Math.max(20, biggest / wide));
	// How wide words are in the page's font, with whatever fonts fill in for other scripts.
	const pen = document.createElement('canvas').getContext('2d');
	let fonts = $state(false);
	document.fonts.load('700 1rem Quicksand').then(() => (fonts = true), () => {});
	const measure = $derived.by(() => {
		// Again once the font is there.
		if (pen) pen.font = `700 100px ${fonts ? '' : 'system-ui, '}Quicksand, ui-rounded, system-ui, sans-serif`;
		return (words: string) => (pen?.measureText(words).width ?? words.length * 60) / 100;
	});
	/** A choice as written on the wheel: smaller if it's long, and cut short if that isn't enough. */
	const written = (choice: string) => {
		const size = Math.max(Math.min(biggest, room / measure(choice)), Math.min(biggest, 6.5));
		const letters = [...new Intl.Segmenter().segment(choice)].map(({ segment }) => segment);
		let words = choice;
		while (letters.length > 1 && measure(words) * size > room + 0.01) {
			letters.pop();
			words = `${letters.join('').trimEnd()}…`;
		}
		return { size, words };
	};
</script>

<svg viewBox="-104 -104 214 208" role="img" aria-label="A wheel with {from.join(', ')}">
	<circle r="101" class="rim" />
	<g transform="rotate({angle})">
		{#each from as choice, i (choice)}
			{@const [fill, ink] = color(i)}
			{@const { size, words } = written(choice)}
			<g class:dim={lit && stop && stop.i !== i}>
				{#if from.length === 1}<circle r="96" {fill} />{:else}<path d={slice(i)} {fill} />{/if}
				<text x={END} dy="0.35em" transform="rotate({(i + 0.5) * part})" fill={ink} font-size={size}>{words}</text>
			</g>
		{/each}
	</g>
	<circle r="15" class="hub" />
	<path class="pointer" d="M86 0 L106 -9 Q109 0 106 9Z" />
</svg>

<style>
	svg {
		display: block;
		width: 100%;
		height: auto;
		user-select: none;
	}
	.rim {
		fill: var(--surface-container-highest);
	}
	.hub {
		fill: var(--surface);
		stroke: var(--surface-container-highest);
		stroke-width: 4;
	}
	.pointer {
		fill: var(--on-surface);
		stroke: var(--surface);
		stroke-width: 2.5;
		stroke-linejoin: round;
		paint-order: stroke;
	}
	path:not(.pointer) {
		stroke: var(--surface);
		stroke-width: 1;
	}
	text {
		font-family: inherit;
		font-weight: 700;
		text-anchor: end;
	}
	g {
		transition: opacity 0.3s;
	}
	.dim {
		opacity: 0.45;
	}
</style>
