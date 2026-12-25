<script lang="ts">
	/* A Material dialog. `onsubmit` makes it a form whose main button is `action`. */
	import type { Snippet } from 'svelte';

	interface Props {
		title: string;
		action?: string;
		danger?: boolean;
		disabled?: boolean;
		onsubmit?: () => void;
		onclose: () => void;
		children?: Snippet;
		/** More buttons; it's given what closes the dialog. */
		extra?: Snippet<[close: () => void]>;
	}
	let { title, action, danger = false, disabled = false, onsubmit, onclose, children, extra }: Props = $props();
	let dialog: HTMLDialogElement;
	$effect(() => dialog.showModal());

	function submit(event: SubmitEvent) {
		event.preventDefault();
		if (disabled) return;
		onsubmit?.();
		dialog.close();
	}
</script>

<dialog bind:this={dialog} {onclose} onclick={(event) => event.target === dialog && dialog.close()} aria-label={title}>
	<form onsubmit={submit}>
		<h2>{title}</h2>
		<div class="body">{@render children?.()}</div>
		<div class="actions">
			{@render extra?.(() => dialog.close())}
			<span class="gap"></span>
			<button type="button" class="btn text" onclick={() => dialog.close()}>{action ? 'Cancel' : 'Close'}</button>
			{#if action}<button class="btn filled" class:danger {disabled}>{action}</button>{/if}
		</div>
	</form>
</dialog>

<style>
	dialog {
		width: min(30rem, calc(100vw - 2rem));
		max-height: calc(100dvh - 2rem);
		padding: 0;
		border: 0;
		border-radius: var(--radius-xl);
		background: var(--surface-container-high);
		color: var(--on-surface);
		overflow: hidden;
	}
	dialog[open] {
		animation: rise 0.25s cubic-bezier(0.05, 0.7, 0.1, 1);
	}
	dialog::backdrop {
		background: rgb(0 0 0 / 0.4);
	}
	form {
		display: flex;
		flex-direction: column;
		max-height: calc(100dvh - 2rem);
	}
	h2 {
		padding: 1.5rem 1.5rem 0;
		font-size: 1.375rem;
	}
	.body {
		display: flex;
		flex-direction: column;
		gap: 1rem;
		padding: 1rem 1.5rem;
		overflow-y: auto;
	}
	.actions {
		display: flex;
		flex-wrap: wrap;
		justify-content: flex-end;
		align-items: center;
		gap: 0.5rem;
		padding: 0.5rem 1.5rem 1.25rem;
	}
	.gap {
		flex: 1;
	}
	@keyframes rise {
		from {
			opacity: 0;
			transform: translateY(16px) scale(0.97);
		}
	}
	/* Choices side by side share what a narrow phone has. */
	.body :global(.seg button) {
		flex: 1 1 0;
		min-width: 0;
		padding: 0 0.25rem;
		font-size: 0.875rem;
	}
	/* Long ones scroll, and browsers focus what scrolls: no lines across it. */
	.body:focus-visible {
		outline: none;
	}
</style>
