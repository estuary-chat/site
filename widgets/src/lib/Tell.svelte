<script lang="ts">
	/* In a dialog: whether to post this in the chat too, and the words it posts. Remembers the choice. */
	import Icon from './Icon.svelte';
	import type { Message } from './types.ts';

	let { store, message, on = $bindable(false) }: { store: { readonly canSay: boolean }; message: Message | null; on?: boolean } = $props();
	// For each widget by itself; some clients' frames have no storage.
	const KEY = `tell ${location.pathname.split('/').at(-1)}`;
	const stored = () => {
		try {
			return localStorage.getItem(KEY);
		} catch {
			return null;
		}
	};
	const keep = () => {
		try {
			localStorage.setItem(KEY, on ? 'yes' : 'no');
		} catch {}
	};
	// svelte-ignore state_referenced_locally
	on = store.canSay && stored() !== 'no';
</script>

{#if store.canSay}
	<label class="tell">
		<input type="checkbox" bind:checked={on} onchange={keep} />
		<span class="box"><Icon name="check" size={18} /></span>
		<span class="words">
			<b>Tell the chat</b><br />
			<span class="small">{on && message ? `You'll send: ${message.body}` : 'Sends a message as you.'}</span>
		</span>
	</label>
{/if}

<style>
	.tell {
		display: flex;
		gap: 0.75rem;
		cursor: pointer;
	}
	input {
		position: absolute;
		opacity: 0;
	}
	.box {
		display: grid;
		place-items: center;
		flex: none;
		width: 1.5rem;
		height: 1.5rem;
		border: 2px solid var(--outline);
		border-radius: 8px;
		color: transparent;
	}
	input:checked ~ .box {
		border-color: var(--primary);
		background: var(--primary);
		color: var(--on-primary);
	}
	input:focus-visible ~ .box {
		outline: 3px solid var(--primary);
		outline-offset: 2px;
	}
	.words {
		min-width: 0;
		overflow-wrap: anywhere;
		white-space: pre-line;
	}
</style>
