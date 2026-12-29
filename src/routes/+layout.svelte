<script lang="ts">
	import '#lib/app.css';
	import font from '#lib/fonts/quicksand.ttf?url';
	import type { Snippet } from 'svelte';
	import { page } from '$app/state';
	import Mark from '#lib/Mark.svelte';
	import { source } from '#lib/release.ts';

	let { children }: { children: Snippet } = $props();

	const current = (path: string) => (page.url.pathname === path ? 'page' : undefined);
</script>

<svelte:head>
	<link rel="preload" href={font} as="font" type="font/ttf" crossorigin="anonymous" />
</svelte:head>

<a class="skip" href="#content">Skip to content</a>

<header class="wrap">
	<a class="brand" href="/" aria-current={current('/')}>
		<Mark size={36} />
		<span>Estuary</span>
	</a>
	<nav aria-label="Main">
		<a href="/#download">Download</a>
		<a href="/widgets" aria-current={current('/widgets')}>Widgets</a>
		<!-- Wide screens only; on phones they're in the footer. -->
		<a class="wide" href="/privacy" aria-current={current('/privacy')}>Privacy</a>
		<a class="wide" href={source}>GitHub</a>
	</nav>
</header>

<main id="content" tabindex="-1">
	{@render children()}
</main>

<footer>
	<div class="wrap columns">
		<div class="about">
			<a class="brand small" href="/">
				<Mark size={28} />
				<span>Estuary</span>
			</a>
			<p>Matrix, WhatsApp and email, in one inbox.</p>
		</div>
		<nav aria-label="Footer">
			<a href="/#download">Download</a>
			<a href="/widgets">Widgets</a>
			<a href="/privacy">Privacy policy</a>
			<a href={source}>Source code</a>
			<a href="mailto:contact@sanyamseac.rf.gd">contact@sanyamseac.rf.gd</a>
		</nav>
	</div>
	<div class="wrap">
		<p class="fine">
			Estuary is not affiliated with WhatsApp, Meta, Google, Microsoft or the Matrix.org Foundation.
		</p>
	</div>
</footer>

<style>
	.skip {
		position: absolute;
		top: 0.75rem;
		left: 0.75rem;
		z-index: 10;
		padding: 0.75rem 1.25rem;
		border-radius: var(--radius-full);
		background: var(--primary);
		color: var(--on-primary);
		font-weight: 700;
		text-decoration: none;
		transform: translateY(-200%);
	}

	.skip:focus-visible {
		transform: none;
	}

	main:focus {
		outline: none;
	}

	header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
		padding-block: 1.5rem;
	}

	.brand {
		display: inline-flex;
		align-items: center;
		gap: 0.75rem;
		border-radius: var(--radius-s);
		color: var(--on-surface);
		font-size: 1.25rem;
		font-weight: 700;
		letter-spacing: -0.01em;
		text-decoration: none;
	}

	.brand.small {
		font-size: 1.125rem;
		gap: 0.625rem;
	}

	header nav {
		display: flex;
		align-items: center;
		gap: 0.25rem;
	}

	header nav a {
		padding: 0.5rem 0.875rem;
		border-radius: var(--radius-full);
		color: var(--on-surface-variant);
		font-size: 0.9375rem;
		font-weight: 600;
		text-decoration: none;
		transition: background-color 0.2s ease;
	}

	header nav a:hover {
		background: var(--surface-container-high);
		color: var(--on-surface);
	}

	header nav a[aria-current='page'] {
		color: var(--on-surface);
	}

	footer {
		margin-top: var(--section);
		padding-block: 3.5rem 2.5rem;
		background: var(--surface-container-low);
		color: var(--on-surface-variant);
		font-size: 0.9375rem;
	}

	.columns {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		gap: 2rem 3rem;
	}

	.about p {
		margin-top: 0.75rem;
	}

	footer nav {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-start;
		gap: 0.75rem 2rem;
	}

	footer nav a {
		color: var(--on-surface);
		font-weight: 600;
		text-decoration: none;
	}

	footer nav a:hover {
		text-decoration: underline;
	}

	.fine {
		margin-top: 3rem;
		padding-top: 1.5rem;
		border-top: 1px solid var(--outline-variant);
		font-size: 0.875rem;
	}

	@media (max-width: 40rem) {
		header nav .wide {
			display: none;
		}
	}
</style>
