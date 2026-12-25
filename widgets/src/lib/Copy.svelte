<script lang="ts">
	/* A button that copies `text`; `label` says what that is ("Ananya's UPI ID"). */
	import { copy } from './copy.ts';
	import Icon from './Icon.svelte';

	let { text, label }: { text: string; label: string } = $props();
	let copied = $state(false);
	let timer: ReturnType<typeof setTimeout> | undefined;

	async function press() {
		copied = await copy(text);
		clearTimeout(timer);
		timer = setTimeout(() => (copied = false), 2000);
	}
</script>

<button type="button" class="icon" aria-label={copied ? 'Copied' : `Copy ${label}`} title="Copy" onclick={press}>
	<Icon name={copied ? 'check' : 'content_copy'} />
</button>
