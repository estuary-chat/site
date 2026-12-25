<script lang="ts">
	import type { Room } from '../lib/room.svelte.ts';
	import { fromHex, slotStart, slotsOf, tally, toHex, type Poll } from './model.ts';
	import { date, day, ofDay, time, weekday, zone } from './times.ts';

	let { poll, me, room, editing, onanswer }: { poll: Poll; me: string; room: Room; editing: boolean; onanswer: (hex: string) => void } = $props();
	const slots = $derived(slotsOf(poll));
	const saved = $derived(fromHex(poll.ans[me] ?? '', slots));
	/** Marked here and not sent yet: sent once, a moment after the last mark. */
	let draft = $state.raw<boolean[] | null>(null);
	const bits = $derived(draft ?? saved);
	const everyone = $derived(tally(poll));
	const people = $derived(Object.keys(poll.ans));

	let timer: ReturnType<typeof setTimeout> | undefined;
	function flush() {
		clearTimeout(timer);
		timer = undefined;
		if (!draft) return;
		const hex = toHex(draft);
		if (hex !== poll.ans[me]) onanswer(hex);
		draft = null;
	}
	const later = () => {
		clearTimeout(timer);
		timer = setTimeout(flush, 1200);
	};
	$effect(() => () => {
		if (timer) flush();
	});

	/* Dragging marks (or clears) the box between where it began and where it is. */
	let paint: { from: number; base: boolean[]; value: boolean } | null = null;
	let grid: HTMLElement;
	const cellOf = (target: EventTarget | null) => (target instanceof Element ? target.closest<HTMLElement>('[data-slot]') : null);
	function box(from: number, to: number, base: boolean[], value: boolean) {
		const [c1, c2] = [Math.floor(from / poll.len), Math.floor(to / poll.len)].sort((a, b) => a - b);
		const [r1, r2] = [from % poll.len, to % poll.len].sort((a, b) => a - b);
		return base.map((old, slot) => {
			const column = Math.floor(slot / poll.len);
			const row = slot % poll.len;
			return column >= c1 && column <= c2 && row >= r1 && row <= r2 ? value : old;
		});
	}
	function down(event: PointerEvent) {
		const cell = cellOf(event.target);
		if (!editing || !cell || event.button !== 0) return;
		clearTimeout(timer);
		const from = Number(cell.dataset.slot);
		paint = { from, base: bits, value: !bits[from] };
		draft = box(from, from, bits, paint.value);
		// So the moves go to whatever is under a finger, not where it began.
		if (cell.hasPointerCapture(event.pointerId)) cell.releasePointerCapture(event.pointerId);
	}
	function move(event: PointerEvent) {
		if (!paint) return;
		const cell = cellOf(document.elementFromPoint(event.clientX, event.clientY));
		if (cell && grid.contains(cell)) draft = box(paint.from, Number(cell.dataset.slot), paint.base, paint.value);
	}
	function up() {
		if (!paint) return;
		paint = null;
		later();
	}

	let focused = $state(0);
	let looking = $state<number | null>(null);
	function key(event: KeyboardEvent) {
		const steps: Partial<Record<string, number>> = { ArrowUp: -1, ArrowDown: 1, ArrowLeft: -poll.len, ArrowRight: poll.len };
		const step = steps[event.key];
		if (step) {
			event.preventDefault();
			const to = focused + step;
			if (to < 0 || to >= slots || (Math.abs(step) === 1 && Math.floor(to / poll.len) !== Math.floor(focused / poll.len))) return;
			focused = to;
			grid.querySelector<HTMLElement>(`[data-slot="${to}"]`)?.focus();
		} else if (editing && (event.key === ' ' || event.key === 'Enter')) {
			event.preventDefault();
			draft = box(focused, focused, bits, !bits[focused]);
			later();
		}
	}
	const label = (slot: number) => {
		const start = slotStart(poll, slot);
		const when = `${day(start)}, ${time(start)}`;
		return editing ? `${when}, ${bits[slot] ? 'free' : 'not free'}` : `${when}, ${everyone[slot].length} of ${people.length} free`;
	};
	const names = (users: string[]) => users.map((user) => (user === me ? 'You' : room.name(user))).join(', ');
	const full = (start: number) => ofDay(start) % 60 === 0;
</script>

<svelte:window onpointermove={move} onpointerup={up} onpointercancel={up} onpagehide={flush} />

<div class="scroll">
	<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
	<div class="grid" class:editing role="group" aria-label={editing ? "Mark when you're free" : 'When everyone is free'} style:--days={poll.starts.length} style:--rows={poll.len} bind:this={grid} onpointerdown={down} onkeydown={key}>
		<div class="corner"></div>
		{#each poll.starts as start, column}
			<div class="head" style:grid-column={column + 2}><span class="small">{weekday(start)}</span><b>{date(start)}</b></div>
		{/each}
		{#each { length: poll.len + 1 } as _, row}
			{@const start = poll.starts[0] + row * poll.step}
			{#if full(start) || row === 0}<div class="time" style:grid-row={row + 2}><span>{time(start)}</span></div>{/if}
		{/each}
		{#each { length: slots } as _, slot (slot)}
			{@const column = Math.floor(slot / poll.len)}
			{@const row = slot % poll.len}
			{@const share = people.length ? everyone[slot].length / people.length : 0}
			<button
				data-slot={slot}
				class="slot"
				class:on={editing && bits[slot]}
				class:hour={row > 0 && full(slotStart(poll, slot))}
				class:first={row === 0}
				class:lastrow={row === poll.len - 1}
				class:picked={poll.pick && slot >= poll.pick[0] && slot < poll.pick[0] + poll.pick[1]}
				style:grid-column={column + 2}
				style:grid-row={row + 2}
				style:--share={editing ? null : `${Math.round(share * 100)}%`}
				aria-label={label(slot)}
				aria-pressed={editing ? bits[slot] : undefined}
				tabindex={slot === focused ? 0 : -1}
				onfocus={() => {
					focused = slot;
					looking = slot;
				}}
				onpointerenter={() => (looking = slot)}
			></button>
		{/each}
	</div>
</div>
{#if editing}
	<p class="small">Tap or drag over the times you're free. To scroll, use the times on the side.</p>
{:else if looking !== null && people.length}
	{@const start = slotStart(poll, looking)}
	<p class="small" aria-live="polite">
		<b>{day(start)}, {time(start)}</b>: {everyone[looking].length ? names(everyone[looking]) : 'nobody'}
	</p>
{:else}
	<p class="small">The stronger the colour, the more people are free. Tap a time to see who.</p>
{/if}
<p class="small">Times are in your time zone ({zone()}).</p>

<style>
	.scroll {
		overflow-x: auto;
		margin-inline: -0.25rem;
		padding: 0.25rem;
	}
	.grid {
		display: grid;
		grid-template-columns: 4.25rem repeat(var(--days), minmax(2.75rem, 1fr));
		grid-template-rows: auto repeat(var(--rows), 1.375rem) 0.75rem;
		column-gap: 3px;
		user-select: none;
	}
	.corner {
		position: sticky;
		left: -0.25rem;
		z-index: 1;
		grid-area: 1 / 1;
		background: var(--surface);
	}
	.head {
		display: flex;
		flex-direction: column;
		align-items: center;
		grid-row: 1;
		padding-bottom: 0.375rem;
		line-height: 1.25;
	}
	.time {
		position: sticky;
		left: -0.25rem;
		z-index: 1;
		grid-column: 1;
		background: var(--surface);
		color: var(--on-surface-variant);
		font-size: 0.75rem;
		text-align: end;
		white-space: nowrap;
	}
	.time span {
		position: relative;
		top: -0.6em;
		padding-inline-end: 0.5rem;
	}
	.slot {
		padding: 0;
		border-radius: 3px;
		background: color-mix(in oklab, var(--primary) var(--share, 0%), var(--surface-container-high));
	}
	.slot.hour {
		margin-top: 2px;
	}
	.slot.first {
		border-start-start-radius: var(--radius-s);
		border-start-end-radius: var(--radius-s);
	}
	.slot.lastrow {
		border-end-start-radius: var(--radius-s);
		border-end-end-radius: var(--radius-s);
	}
	.editing .slot {
		touch-action: none;
	}
	.slot.on {
		background: var(--primary);
	}
	.slot.picked {
		box-shadow: inset 3px 0 var(--tertiary-container), inset -3px 0 var(--tertiary-container);
	}
	.slot:focus-visible {
		z-index: 1;
	}
</style>
