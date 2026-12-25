<script lang="ts">
	/* Posts `message()` in the chat, once. Not shown where the user or the room doesn't allow it. */
	import Icon from './Icon.svelte';
	import type { IconName } from './icons.ts';
	import type { Message } from './types.ts';

	interface Props {
		store: { readonly canSay: boolean; say(message: Message): Promise<boolean> };
		message: () => Message;
		label?: string;
		icon?: IconName;
		kind?: 'tonal' | 'text' | 'quiet';
	}
	let { store, message, label = 'Share in chat', icon = 'forum', kind = 'tonal' }: Props = $props();
	let sent = $state(false);

	async function press() {
		sent = true;
		sent = await store.say(message());
	}
</script>

{#if store.canSay}
	<button type="button" class="btn {kind}" disabled={sent} onclick={press}><Icon name={sent ? 'check' : icon} /> {sent ? 'Sent' : label}</button>
{/if}
