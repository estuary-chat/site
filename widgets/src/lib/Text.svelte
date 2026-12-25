<script lang="ts">
	/* What someone wrote, as they wrote it, with its web addresses as links. */
	let { text }: { text: string } = $props();
	// Without the full stop or bracket after it.
	const parts = $derived(text.split(/(https?:\/\/[^\s<>"]*[^\s<>".,;:!?)\]'])/));
</script>

<span>{#each parts as part, i (i)}{#if i % 2}<a href={part} target="_blank" rel="noopener noreferrer">{part}</a>{:else}{part}{/if}{/each}</span>

<style>
	span {
		overflow-wrap: anywhere;
		white-space: pre-line;
	}
	a {
		color: var(--primary);
	}
</style>
