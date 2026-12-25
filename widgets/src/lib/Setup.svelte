<script lang="ts">
	import { addressFor } from '../../catalog.ts';
	import { copy } from './copy.ts';
	import Icon from './Icon.svelte';

	let { name, title, inClient }: { name: string; title: string; inClient: boolean } = $props();
	const address = $derived(addressFor(name, location.origin));
	let copied = $state(false);
	let field: HTMLTextAreaElement;

	async function press() {
		copied = await copy(address);
		if (!copied) field.select();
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
		<div class="buttons">
			<button class="btn filled" onclick={press}><Icon name={copied ? 'check' : 'content_copy'} /> {copied ? 'Copied' : 'Copy address'}</button>
			{#if !inClient}<a class="btn tonal" href="?try"><Icon name="play_arrow" /> Try it</a>{/if}
		</div>
		<dl>
			<dt>Estuary</dt>
			<dd>Open the room's info, then Extensions, and paste the address.</dd>
			<dt>Element Web and Desktop</dt>
			<dd>Send <code>/addwidget</code> followed by the address.</dd>
		</dl>
		<p class="small">Everything is saved in the room itself. Nothing is sent to this site.</p>
		{#if !inClient}<p><a href="/widgets">More widgets</a></p>{/if}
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
	.buttons {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: 0.5rem;
	}
	p a {
		color: var(--primary);
		font-weight: 700;
		text-underline-offset: 0.22em;
	}
</style>
