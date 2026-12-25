<script lang="ts">
	import { GROUPS, addressFor } from '#widgets/catalog.ts';
	import Icon from '#widgets/src/lib/Icon.svelte';

	const site = 'https://estuary.devs.surf';
	const description =
		'Small apps for Matrix rooms: find a time, share a checklist, split expenses, count down, or play chess, Connect 4 and Ludo. They work in Estuary and Element.';
</script>

<svelte:head>
	<title>Widgets for Matrix rooms · Estuary</title>
	<meta name="description" content={description} />
	<!-- /widget comes here too (deploy/Caddyfile). -->
	<link rel="canonical" href="{site}/widgets" />
	<meta property="og:type" content="website" />
	<meta property="og:site_name" content="Estuary" />
	<meta property="og:url" content="{site}/widgets" />
	<meta property="og:title" content="Widgets for your Matrix rooms" />
	<meta property="og:description" content={description} />
	<script src="/copy-address.js" defer></script>
</svelte:head>

<div class="wrap page">
	<div class="intro">
		<h1>Widgets for your rooms</h1>
		<p>
			Small apps that open inside a Matrix chat, for everyone in it. They work in Estuary and in
			Element.
		</p>
	</div>

	{#each GROUPS as group, i (group.title)}
		<section aria-labelledby="group-{i}">
			<h2 id="group-{i}">{group.title}</h2>
			<ul class="cards">
				{#each group.widgets as widget (widget.name)}
					<li class="card">
						<span class="icon"><Icon name={widget.icon} size={28} /></span>
						<!-- external: made by the widgets' own build, so SvelteKit doesn't look for it. -->
						<h3><a href="/widgets/{widget.name}" rel="external">{widget.title}</a></h3>
						{#if widget.players}<p class="players">{widget.players}</p>{/if}
						<p class="about">{widget.about}</p>
						<div class="buttons">
							<a class="copy try" href="/widgets/{widget.name}?try" rel="external">
								<span class="idle"><Icon name="play_arrow" size={18} /></span>
								Try it<span class="visually-hidden">: {widget.title}</span>
							</a>
							<button
								type="button"
								class="copy"
								data-address={addressFor(widget.name, site)}
								data-page="/widgets/{widget.name}"
								data-name={widget.title}
							>
								<span class="idle"><Icon name="content_copy" size={18} /></span>
								<span class="done"><Icon name="check" size={18} /></span>
								<span data-label>Copy address</span>
								<span class="visually-hidden">of {widget.title}</span>
							</button>
						</div>
					</li>
				{/each}
			</ul>
		</section>
	{/each}
	<p class="visually-hidden" role="status" data-copy-status></p>

	<section class="how" aria-labelledby="how-title">
		<h2 id="how-title">Add one to a room</h2>
		<dl>
			<div>
				<dt>In Estuary</dt>
				<dd>Copy the widget's address. Open the room's info, then Extensions, and add it there.</dd>
			</div>
			<div>
				<dt>In Element Web and Desktop</dt>
				<dd>Send <code>/addwidget</code> in the room, followed by the address.</dd>
			</div>
			<div>
				<dt>Who can add it</dt>
				<dd>
					Someone who may change the room's settings, usually a moderator. Once they've opened it,
					it works for everyone.
				</dd>
			</div>
			<div>
				<dt>Where it's saved</dt>
				<dd>
					In the room itself, encrypted if the room is. Nothing you do in a widget is sent to this
					site.
				</dd>
			</div>
		</dl>
	</section>
</div>

<style>
	.page {
		padding-top: clamp(2.5rem, 7vw, 5rem);
	}

	.intro {
		max-width: 40rem;
	}

	h1 {
		font-size: clamp(2.5rem, 1.6rem + 3.6vw, 3.75rem);
		letter-spacing: -0.03em;
		line-height: 1.06;
	}

	.intro p {
		margin-top: 1.25rem;
		color: var(--on-surface-variant);
		font-size: clamp(1.125rem, 1rem + 0.4vw, 1.25rem);
	}

	section {
		margin-top: clamp(3rem, 7vw, 4.5rem);
	}

	h2 {
		font-size: clamp(1.5rem, 1.3rem + 0.9vw, 1.875rem);
		letter-spacing: -0.02em;
	}

	.cards {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 18rem), 1fr));
		gap: 1rem;
		margin: 1.5rem 0 0;
		padding: 0;
		list-style: none;
	}

	.card {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		padding: 1.5rem;
		border-radius: var(--radius-xl);
		background: var(--surface-container-low);
	}

	.icon {
		display: grid;
		place-items: center;
		width: 3.25rem;
		height: 3.25rem;
		border-radius: var(--radius-m);
		background: var(--surface-container-high);
		color: var(--primary);
	}

	h3 {
		margin-top: 1.25rem;
		font-size: 1.25rem;
	}

	h3 a {
		color: inherit;
		text-decoration: none;
	}

	h3 a:hover {
		text-decoration: underline;
	}

	.players {
		margin-top: 0.25rem;
		color: var(--on-surface-variant);
		font-size: 0.875rem;
		font-weight: 700;
	}

	.about {
		margin: 0.625rem 0 1.5rem;
		color: var(--on-surface-variant);
		font-size: 1rem;
		line-height: 1.55;
	}

	.buttons {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
		/* The cards' buttons line up, however long the text is. */
		margin-top: auto;
	}

	.copy {
		display: inline-flex;
		align-items: center;
		gap: 0.5rem;
		min-height: 2.75rem;
		padding: 0 1.125rem 0 0.875rem;
		border: 1px solid var(--outline-variant);
		border-radius: var(--radius-full);
		background: var(--surface);
		color: var(--on-surface);
		font: inherit;
		font-size: 0.9375rem;
		font-weight: 700;
		text-decoration: none;
		cursor: pointer;
		transition:
			background-color 0.2s ease,
			border-color 0.2s ease;
	}

	.copy:hover {
		border-color: var(--outline);
		background: color-mix(in srgb, var(--surface), var(--on-surface) 6%);
	}

	.try {
		border-color: transparent;
		background: var(--surface-container-highest);
	}

	.try:hover {
		border-color: transparent;
		background: color-mix(in srgb, var(--surface-container-highest), var(--on-surface) 8%);
	}

	.copy .idle,
	.copy .done {
		display: grid;
		color: var(--primary);
	}

	.copy .done,
	.copy:global([data-copied]) .idle {
		display: none;
	}

	.copy:global([data-copied]) .done {
		display: grid;
	}

	/* The widgets need JavaScript, and so does copying. */
	@media (scripting: none) {
		.copy {
			display: none;
		}
	}

	dl {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 24rem), 1fr));
		gap: 1.75rem clamp(2rem, 5vw, 4rem);
		margin: 1.5rem 0 0;
	}

	dt {
		font-weight: 700;
	}

	dd {
		max-width: 34rem;
		margin: 0.25rem 0 0;
		color: var(--on-surface-variant);
	}

	code {
		padding: 0.125em 0.375em;
		border-radius: 0.375rem;
		background: var(--surface-container-high);
		color: var(--on-surface);
		font-size: 0.875em;
	}
</style>
