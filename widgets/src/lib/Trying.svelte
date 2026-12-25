<script lang="ts">
	/* Over a widget that's being tried out: what this is, how to add it for real, what it'd post. */
	import Icon from './Icon.svelte';
	import type { DemoHost } from './demo.ts';

	let { host, note }: { host: DemoHost; note?: string } = $props();
	let said = $state<string | null>(null);
	let timer: ReturnType<typeof setTimeout> | undefined;
	// svelte-ignore state_referenced_locally
	host.onSaid(({ body }) => {
		said = body;
		clearTimeout(timer);
		timer = setTimeout(() => (said = null), 8000);
	});
</script>

<aside class="banner">
	<p><b>You're trying it out.</b> The others aren't real{note ? ` and ${note}` : ''}, and nothing is saved.</p>
	<a class="btn tonal" href={location.pathname}>Add to a room</a>
</aside>
<div role="status">
	{#if said}
		<div class="snackbar">
			<Icon name="forum" />
			<span class="said"><b>You, in the chat:</b> {said}</span>
			<button class="icon" aria-label="Dismiss" onclick={() => (said = null)}><Icon name="close" /></button>
		</div>
	{/if}
</div>

<style>
	.banner {
		flex-wrap: wrap;
	}
	p {
		flex: 1 1 14rem;
	}
	.said {
		padding: 0.5rem;
		overflow-wrap: anywhere;
		white-space: pre-line;
	}
</style>
