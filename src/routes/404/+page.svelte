<svelte:head>
	<title>Not found · Estuary</title>
</svelte:head>

<section class="wrap">
	<p class="code">404</p>
	<h1>Not found</h1>
	<p class="text">There's nothing here.</p>
	<a class="button filled" href="/">Go to Estuary's page</a>
</section>

<style>
	section {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		padding-block: clamp(4rem, 12vw, 9rem) 0;
	}

	.code {
		color: var(--primary);
		font-size: 0.875rem;
		font-weight: 700;
		letter-spacing: 0.08em;
	}

	h1 {
		margin-top: 1rem;
		font-size: clamp(2.5rem, 1.6rem + 3.6vw, 3.75rem);
		letter-spacing: -0.03em;
	}

	.text {
		margin: 1.25rem 0 2.5rem;
		color: var(--on-surface-variant);
		font-size: 1.1875rem;
	}
</style>
