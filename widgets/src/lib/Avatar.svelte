<script lang="ts">
	import type { Room } from './room.svelte.ts';

	let { room, user, size = 32 }: { room: Room; user: string; size?: number } = $props();
	const name = $derived(room.name(user));
	const initial = $derived([...name][0]?.toUpperCase() ?? '?');
	// The same colour for a person everywhere.
	const tone = $derived([...user].reduce((sum, char) => (sum * 31 + (char.codePointAt(0) ?? 0)) >>> 0, 7) % 3);
</script>

<span class="avatar tone{tone}" style:width="{size}px" style:height="{size}px" style:font-size="{size * 0.45}px" title={name} aria-hidden="true">{initial}</span>

<style>
	.avatar {
		display: inline-grid;
		place-items: center;
		flex: none;
		border-radius: 50%;
		font-weight: 700;
		line-height: 1;
	}
	.tone0 {
		background: var(--primary-container);
		color: var(--on-primary-container);
	}
	.tone1 {
		background: var(--secondary-container);
		color: var(--on-secondary-container);
	}
	.tone2 {
		background: var(--tertiary-container);
		color: var(--on-tertiary-container);
	}
</style>
