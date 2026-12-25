<script lang="ts">
	/* The others at a card table, each on a plate: what they have, whose turn it is, what they did last. */
	import type { Snippet } from 'svelte';
	import Avatar from './Avatar.svelte';
	import type { Room } from './room.svelte.ts';

	interface Props {
		room: Room;
		users: string[];
		/** Whose turn it is. */
		turn: string | null;
		/** Not playing now. */
		gone: (user: string) => boolean;
		/** What they did last, on the plate's edge. */
		did: (user: string) => string;
		/** The line under the name. */
		about: Snippet<[user: string]>;
		/** Cards at the end; `faces` says whether there's room for a picture beside them. */
		cards?: Snippet<[user: string]>;
		faces?: (user: string) => boolean;
	}
	let { room, users, turn, gone, did, about, cards, faces = () => true }: Props = $props();
</script>

<ul>
	{#each users as user (user)}
		<li class:on={turn === user} class:gone={gone(user)}>
			{#if faces(user)}<Avatar {room} {user} size={30} />{/if}
			<span class="who"><b>{room.name(user)}</b><span class="small">{@render about(user)}</span></span>
			{@render cards?.(user)}
			{#if did(user)}<span class="did">{did(user)}</span>{/if}
		</li>
	{/each}
</ul>

<style>
	ul {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(9.75rem, 1fr));
		gap: 0.375rem;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li {
		position: relative;
		display: flex;
		align-items: center;
		gap: 0.5rem;
		min-height: 3.25rem;
		padding: 0.375rem 0.625rem 0.375rem 0.5rem;
		border-radius: var(--radius-m);
		background: var(--surface-container-low);
	}
	.on {
		box-shadow: inset 0 0 0 2px var(--primary);
	}
	.gone {
		opacity: 0.5;
	}
	.who {
		flex: 1;
		min-width: 0;
		line-height: 1.2;
	}
	.who > * {
		display: block;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.small {
		font-variant-numeric: tabular-nums;
	}
	.did {
		position: absolute;
		inset-block-start: -0.375rem;
		inset-inline-end: 0.5rem;
		padding: 0 0.5rem;
		border-radius: 999px;
		background: var(--secondary-container);
		color: var(--on-secondary-container);
		font-size: 0.75rem;
		font-weight: 700;
	}
</style>
