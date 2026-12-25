<script lang="ts">
	import type { Started } from '../lib/matches.ts';
	import { COLORS } from './colors.ts';
	import { PER_ARM, homeOf, isSafe, lapOf, movable, type Data } from './model.ts';

	type Point = [x: number, y: number];
	/** A token, where it's drawn and how big. */
	interface Token {
		player: number;
		token: number;
		far: number;
		at: Point;
		scale: number;
	}

	/* Any number of arms: each is three squares wide and six long, on a side of the centre. */
	let { match, seat, choose }: { match: Started<Data, unknown, unknown>; seat: number | null; choose: (token: number) => void } = $props();
	const d = $derived(match.d);
	const arms = $derived(d.arms);
	const turn = $derived((2 * Math.PI) / arms);
	/** From the centre to its sides, where the arms begin. */
	const inner = $derived(1.5 / Math.tan(Math.PI / arms));
	/** From the centre to its corners, where the yards are. */
	const corner = $derived(1.5 / Math.sin(Math.PI / arms));
	const yard = $derived(arms === 4 ? { at: corner + 3.95, r: 2.6 } : { at: corner + 4.35, r: 1.95 });
	const size = $derived(arms === 4 ? 7.8 : 9.55);

	/** A point of arm `arm`: `x` across it, `y` out from the centre. */
	const place = (arm: number, x: number, y: number): Point => [x * Math.cos(arm * turn) + y * Math.sin(arm * turn), x * Math.sin(arm * turn) - y * Math.cos(arm * turn)];

	/** Square `index` of an arm: up its left column, across the end, down its right one. */
	const local = (index: number): Point => (index < 6 ? [-1, index] : index === 6 ? [0, 5] : [1, 12 - index]);
	const track = $derived(
		Array.from({ length: arms * PER_ARM }, (_, square) => {
			const arm = Math.floor(square / PER_ARM);
			const [x, row] = local(square % PER_ARM);
			return { arm, at: place(arm, x, inner + row + 0.5), start: square % PER_ARM === 8, safe: isSafe(square) };
		})
	);
	const columns = $derived(Array.from({ length: arms * 5 }, (_, i) => ({ arm: Math.floor(i / 5), at: place(Math.floor(i / 5), 0, inner + (i % 5) + 0.5) })));

	const owner = (arm: number) => d.seat.indexOf(arm);
	const yardAt = (arm: number) => place(arm + 0.5, 0, yard.at);

	/** Where a token stands: `far` squares on, or in its yard. */
	function spot(player: number, token: number, far: number): Point {
		const arm = d.seat[player];
		if (far < 0) {
			const [x, y] = yardAt(arm);
			const gap = yard.r * 0.42;
			return [x + (token % 2 ? gap : -gap), y + (token > 1 ? gap : -gap)];
		}
		const lap = lapOf(arms);
		if (far <= lap) return track[(arm * PER_ARM + 8 + far) % track.length].at;
		if (far < homeOf(arms)) return place(arm, 0, inner + (homeOf(arms) - 1 - far) + 0.5);
		return place(arm, (token - 1.5) * 0.52, inner * 0.68);
	}

	const tokens = $derived.by(() => {
		const all = d.tok.flatMap((places, player) => (d.out.includes(player) ? [] : places.map((far, token): Token => ({ player, token, far, at: spot(player, token, far), scale: 1 }))));
		// Those on the same square stand next to each other.
		const groups = Map.groupBy(all, ({ at }) => at.map((n) => n.toFixed(2)).join());
		for (const group of groups.values()) {
			const home = group[0].far === homeOf(arms);
			group.forEach((item, i) => {
				const angle = (i / group.length) * 2 * Math.PI;
				item.scale = home ? 0.62 : group.length > 1 ? 0.72 : 1;
				if (group.length > 1) item.at = [item.at[0] + 0.24 * Math.cos(angle), item.at[1] + 0.2 * Math.sin(angle)];
			});
		}
		return all;
	});
	const options = $derived(seat !== null && d.die !== null ? movable(d, seat, d.die) : []);
	/** Any of the tokens standing together stands for all of them. */
	const optionOf = (item: Token) => (seat !== null && item.player === seat ? options.find((token) => d.tok[seat][token] === item.far) : undefined);
	const STAR = 'M0-.34.1-.11.33-.1.15.05.21.28 0 .15-.21.28-.15.05-.33-.1-.1-.11z';
</script>

<svg viewBox="{-size} {-size} {2 * size} {2 * size}" role="group" aria-label="Ludo board">
	{#each { length: arms } as _, arm}
		{@const color = owner(arm) >= 0 ? COLORS[arm][0] : 'var(--outline-variant)'}
		{@const [x, y] = yardAt(arm)}
		<g class:idle={owner(arm) < 0}>
			<circle cx={x} cy={y} r={yard.r} fill={color} class:active={d.turn === owner(arm) && match.st === 'on'} />
			<circle cx={x} cy={y} r={yard.r * 0.84} class="inside" />
			{#each { length: 4 } as _, i}
				<circle cx={x + (i % 2 ? 1 : -1) * yard.r * 0.42} cy={y + (i > 1 ? 1 : -1) * yard.r * 0.42} r={0.44} fill={color} opacity="0.25" />
			{/each}
			<path d="M0 0L{place(arm - 0.5, 0, corner).join(' ')}L{place(arm + 0.5, 0, corner).join(' ')}z" fill={color} class="home" />
		</g>
	{/each}
	{#each columns as { arm, at }}
		<rect x="-.46" y="-.46" width=".92" height=".92" rx=".24" transform="translate({at.join(' ')}) rotate({(arm * 360) / arms})" fill={owner(arm) >= 0 ? COLORS[arm][0] : 'var(--outline-variant)'} />
	{/each}
	{#each track as { arm, at, start, safe }}
		<g transform="translate({at.join(' ')})">
			<rect x="-.46" y="-.46" width=".92" height=".92" rx=".24" transform="rotate({(arm * 360) / arms})" class="square" style:fill={start && owner(arm) >= 0 ? COLORS[arm][0] : null} />
			{#if safe}<path d={STAR} class="star" class:light={start && owner(arm) >= 0} />{/if}
		</g>
	{/each}
	{#each tokens as item (`${item.player}-${item.token}`)}
		{@const [fill, ink, shape] = COLORS[d.seat[item.player]]}
		{@const option = optionOf(item)}
		{@const main = option === item.token}
		<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
		<g
			class="token"
			class:can={option !== undefined}
			style:transform="translate({item.at[0]}px, {item.at[1]}px) scale({item.scale})"
			role={main ? 'button' : 'img'}
			tabindex={main ? 0 : undefined}
			aria-label="{main ? 'Move token' : 'Token'} {item.token + 1} of {item.player + 1}, {item.far < 0 ? 'in the yard' : item.far === homeOf(arms) ? 'home' : `square ${item.far + 1}`}"
			onclick={() => option !== undefined && choose(option)}
			onkeydown={(event) => main && (event.key === 'Enter' || event.key === ' ') && (event.preventDefault(), choose(item.token))}
		>
			{#if option !== undefined}<circle r=".62" class="halo" /><circle r=".8" fill="transparent" />{/if}
			<circle r=".4" {fill} class="body" />
			<path d={shape} fill={ink} transform="scale(.037)" />
		</g>
	{/each}
</svg>

<style>
	svg {
		display: block;
		width: 100%;
		max-width: max(16rem, min(36rem, 100vh - 18rem));
		margin-inline: auto;
		border-radius: var(--radius-xl);
		background: var(--surface-container);
		user-select: none;
	}
	.inside {
		fill: var(--surface-container-lowest);
	}
	.idle {
		opacity: 0.35;
	}
	.home {
		stroke: var(--surface-container);
		stroke-width: 0.12;
		stroke-linejoin: round;
	}
	.active {
		animation: glow 1.4s ease-in-out infinite alternate;
	}
	.square {
		fill: var(--surface-container-lowest);
	}
	:global([data-theme='dark']) .square {
		fill: var(--surface-container-highest);
	}
	.star {
		fill: var(--outline);
	}
	.star.light {
		fill: #fff;
	}
	.token {
		transition: transform 0.45s cubic-bezier(0.3, 1.2, 0.4, 1);
		outline: none;
	}
	.body {
		stroke: #fff;
		stroke-width: 0.09;
		filter: drop-shadow(0 0.05px 0.06px rgb(0 0 0 / 0.5));
	}
	.can {
		cursor: pointer;
	}
	.halo {
		fill: none;
		stroke: var(--on-surface);
		stroke-width: 0.1;
		stroke-dasharray: 0.3 0.187;
		animation: turn 4s linear infinite;
	}
	.token:focus-visible .halo {
		stroke-width: 0.2;
		stroke-dasharray: none;
	}
	@keyframes turn {
		to {
			transform: rotate(1turn);
		}
	}
	@keyframes glow {
		to {
			opacity: 0.55;
		}
	}
</style>
