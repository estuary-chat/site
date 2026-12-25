<script lang="ts">
	/* A setting that's on or off, with its name and what it does. */
	let { label, about, on = $bindable(), disabled = false }: { label: string; about?: string; on: boolean; disabled?: boolean } = $props();
</script>

<label>
	<span class="words"><b>{label}</b>{#if about}<br /><span class="small">{about}</span>{/if}</span>
	<input type="checkbox" role="switch" bind:checked={on} {disabled} />
	<span class="track"><span class="thumb"></span></span>
</label>

<style>
	label {
		display: flex;
		align-items: center;
		gap: 1rem;
		min-height: 2.75rem;
		cursor: pointer;
	}
	.words {
		flex: 1;
		min-width: 0;
		line-height: 1.3;
	}
	input {
		position: absolute;
		opacity: 0;
	}
	.track {
		flex: none;
		width: 3.25rem;
		height: 2rem;
		padding: 0.25rem;
		border: 2px solid var(--outline);
		border-radius: 999px;
		background: var(--surface-container-highest);
		transition: background-color 0.2s;
	}
	.thumb {
		display: block;
		width: 1.25rem;
		height: 1.25rem;
		border-radius: 50%;
		background: var(--outline);
		transition:
			transform 0.25s var(--spring),
			background-color 0.2s;
	}
	input:checked ~ .track {
		border-color: var(--primary);
		background: var(--primary);
	}
	input:checked ~ .track .thumb {
		transform: translateX(1.25rem);
		background: var(--on-primary);
	}
	input:focus-visible ~ .track {
		outline: 3px solid var(--primary);
		outline-offset: 2px;
	}
	input:disabled ~ .track {
		opacity: 0.4;
	}
</style>
