<script>
	import { addressFor } from './host.js';
	import Icon from './Icon.svelte';

	let { name, title, inClient } = $props();
	const address = $derived(addressFor(name));
	let copied = $state(false);
	let field;

	async function copy() {
		try {
			await navigator.clipboard.writeText(address);
		} catch {
			field.select();
			document.execCommand('copy');
		}
		copied = true;
		setTimeout(() => (copied = false), 2000);
	}
</script>

<div class="widget">
	<div class="note setup">
		<div class="badge"><Icon name="grid_view" size={32} /></div>
		<h1>{title}</h1>
		{#if inClient}
			<p>This was added without the part of its address that says who you are. Remove it, then add it with this address:</p>
		{:else}
			<p>A widget for Matrix rooms. Add it to a room with this address:</p>
		{/if}
		<textarea class="field" readonly rows="4" aria-label="Address" bind:this={field} onfocus={() => field.select()} value={address}></textarea>
		<button class="btn filled" onclick={copy}><Icon name={copied ? 'check' : 'content_copy'} /> {copied ? 'Copied' : 'Copy address'}</button>
		<dl>
			<dt>Estuary</dt>
			<dd>Open the room's info, then Extensions, and paste the address.</dd>
			<dt>Element Web and Desktop</dt>
			<dd>Send <code>/addwidget</code> followed by the address.</dd>
		</dl>
		<p class="small">Everything is saved in the room itself. Nothing is sent to this site.</p>
	</div>
</div>

<style>
	.setup textarea {
		font-size: 0.8125rem;
		resize: none;
		word-break: break-all;
	}
	dl {
		margin: 1rem 0 0;
		text-align: start;
		width: 100%;
	}
	dt {
		font-weight: 700;
	}
	dd {
		margin: 0 0 0.75rem;
		color: var(--on-surface-variant);
	}
	code {
		font-size: 0.875em;
	}
</style>
