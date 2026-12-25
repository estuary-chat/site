<script lang="ts">
	import Dialog from '../lib/Dialog.svelte';
	import Icon from '../lib/Icon.svelte';
	import { newId } from '../lib/check.ts';
	import type { Op } from './model.ts';
	import { time } from './times.ts';

	let { oncreate, onclose }: { oncreate: (op: Extract<Op, { t: 'new' }>) => void; onclose: () => void } = $props();
	let title = $state('');
	let from = $state(9);
	let to = $state(18);
	let step = $state(30);
	let days = $state.raw<number[]>([]);

	const today = new Date();
	today.setHours(0, 0, 0, 0);
	let month = $state.raw(new Date(today.getFullYear(), today.getMonth(), 1));
	const shift = (by: number) => (month = new Date(month.getFullYear(), month.getMonth() + by, 1));
	const isThisMonth = $derived(month <= today);

	const firstDay = new Intl.Locale(navigator.language).getWeekInfo?.().firstDay ?? 1;
	const weekdays = Array.from({ length: 7 }, (_, i) => new Intl.DateTimeFormat(undefined, { weekday: 'narrow' }).format(new Date(2024, 0, firstDay + i)));
	const blank = $derived((month.getDay() - firstDay + 7) % 7);
	const dates = $derived(Array.from({ length: new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate() }, (_, i) => new Date(month.getFullYear(), month.getMonth(), i + 1)));
	const toggle = (day: number) => (days = days.includes(day) ? days.filter((other) => other !== day) : [...days, day].sort((a, b) => a - b));

	const hour = (h: number) => time(new Date(2024, 0, 1, h).getTime() / 60_000);
	const valid = $derived(title.trim() && days.length > 0 && days.length <= 31 && to > from);
	function create() {
		const starts = days.map((day) => {
			const start = new Date(day);
			start.setHours(from);
			return start.getTime() / 60_000;
		});
		oncreate({ t: 'new', id: newId(), title: title.trim(), starts, len: ((to - from) * 60) / step, step });
	}
</script>

<Dialog title="Find a time" action="Create" disabled={!valid} onsubmit={create} {onclose}>
	<label class="stack">What for<input class="field" maxlength="100" placeholder="Dinner, project meeting…" bind:value={title} /></label>
	<div>
		<div class="month">
			<b>{month.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</b>
			<button type="button" class="icon" aria-label="Previous month" disabled={isThisMonth} onclick={() => shift(-1)}><Icon name="arrow_back" /></button>
			<button type="button" class="icon" aria-label="Next month" onclick={() => shift(1)}><Icon name="arrow_forward" /></button>
		</div>
		<div class="days">
			{#each weekdays as name}<span class="small" aria-hidden="true">{name}</span>{/each}
			{#each dates as day, i (day.getTime())}
				<button
					type="button"
					style:grid-column={i === 0 ? blank + 1 : null}
					class:today={day.getTime() === today.getTime()}
					disabled={day < today}
					aria-pressed={days.includes(day.getTime())}
					aria-label={day.toLocaleDateString(undefined, { dateStyle: 'full' })}
					onclick={() => toggle(day.getTime())}>{i + 1}</button>
			{/each}
		</div>
	</div>
	<div class="row">
		<label class="stack">From<select class="field" bind:value={from}>{#each { length: 24 } as _, h}<option value={h}>{hour(h)}</option>{/each}</select></label>
		<label class="stack">To<select class="field" bind:value={to}>{#each { length: 24 } as _, i}<option value={i + 1} disabled={i + 1 <= from}>{hour(i + 1)}</option>{/each}</select></label>
	</div>
	<div class="seg" role="group" aria-label="Steps">
		{#each [15, 30, 60] as minutes}<button type="button" aria-pressed={step === minutes} onclick={() => (step = minutes)}>{minutes === 60 ? '1 hour' : `${minutes} min`}</button>{/each}
	</div>
</Dialog>

<style>
	.month {
		display: flex;
		align-items: center;
	}
	.month b {
		flex: 1;
	}
	.month .icon:disabled {
		opacity: 0.35;
	}
	.days {
		display: grid;
		grid-template-columns: repeat(7, 1fr);
		gap: 2px;
		justify-items: center;
	}
	.days button {
		width: 100%;
		max-width: 2.75rem;
		aspect-ratio: 1;
		padding: 0;
		border-radius: 50%;
		font-weight: 600;
		transition: border-radius 0.2s;
	}
	.days button:enabled:hover {
		background: color-mix(in srgb, transparent, var(--on-surface) 8%);
	}
	.days button:disabled {
		opacity: 0.35;
	}
	.days .today {
		box-shadow: inset 0 0 0 1.5px var(--primary);
		color: var(--primary);
	}
	.days button[aria-pressed='true'] {
		border-radius: var(--radius-s);
		background: var(--primary);
		color: var(--on-primary);
	}
</style>
