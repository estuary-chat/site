<script>
	import { source } from '#lib/release.js';
	import addAccount from '#lib/screenshots/add-account.jpg';
	import chats from '#lib/screenshots/chats.jpg';
	import chat from '#lib/screenshots/chat.jpg';
	import call from '#lib/screenshots/call.jpg';
	import desktopChat from '#lib/screenshots/desktop-chat.jpg';
	import desktopSpaces from '#lib/screenshots/desktop-spaces.jpg';
	import desktopCall from '#lib/screenshots/desktop-call.jpg';

	// Screens of the Android app. width and height are the files' own, so the page doesn't shift
	// while they load. The first two show at once (on phones, the start of the strip); the rest
	// load as they come near.
	const screenshots = [
		{
			src: addAccount,
			width: 1220,
			height: 2512,
			alt: 'The screen for adding an account, with Matrix and WhatsApp to choose from.',
			caption: 'Add Matrix and WhatsApp'
		},
		{
			src: chats,
			width: 1220,
			height: 2512,
			alt: 'The chat list, with filters above it and the tab bar at the bottom.',
			caption: 'All chats in one list'
		},
		{
			src: chat,
			width: 1220,
			height: 2512,
			alt: 'A chat, with buttons for calling and searching at the top and the message box at the bottom.',
			caption: 'End-to-end encrypted chats'
		},
		{
			src: call,
			width: 1220,
			height: 2512,
			alt: 'A call waiting for others to join, with buttons for the microphone, camera, screen sharing, speaker and hanging up.',
			caption: 'Voice and video calls'
		}
	];

	// Windows of the desktop app (on Windows): the first large, the other two side by side under it.
	const windows = [
		{
			src: desktopChat,
			width: 1600,
			height: 1111,
			alt: 'The desktop app: the chat list on the left and an open chat beside it, with a poll, a reaction and replies.',
			caption: 'Your chats beside the list'
		},
		{
			src: desktopSpaces,
			width: 1600,
			height: 1111,
			alt: "A Matrix space's subspaces on the left and its details on the right.",
			caption: 'Spaces and their rooms'
		},
		{
			src: desktopCall,
			width: 1600,
			height: 1107,
			alt: 'A voice call in a window of its own, over the chat list.',
			caption: 'Calls in a window of their own'
		}
	];

	const features = [
		{
			icon: 'inbox',
			title: 'One inbox',
			text: 'Your Matrix rooms and WhatsApp chats together, with replies, reactions, media, polls and voice notes.'
		},
		{
			icon: 'direct',
			title: 'Straight to the source',
			text: 'Estuary talks directly to your Matrix homeserver and to WhatsApp. No bridges, no servers of ours in between.'
		},
		{
			icon: 'calls',
			title: 'Calls',
			text: 'Voice and video calls on both networks, with screen sharing.'
		},
		{
			icon: 'private',
			title: 'Nothing sent to us',
			text: 'No analytics, no ads, no tracking. Your messages and keys stay on your devices.'
		}
	];

	/** @type {{ data: { release: import('#lib/release.js').Release } }} */
	let { data } = $props();
	// The downloads from the GitHub releases, read when the site was built (+page.server.js).
	const release = $derived(data.release);

	/** @param {string[]} names "A, B and C" */
	const list = (names) =>
		names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
	// "Android, Windows, Linux and macOS": the systems the release has builds for.
	const systems = $derived(list(release.platforms.map((p) => p.name)));

	const description = $derived(
		`Estuary brings your Matrix rooms and WhatsApp chats together in one inbox, on ${systems}, without servers in between.`
	);
</script>

<svelte:head>
	<title>Estuary: Matrix and WhatsApp in one inbox</title>
	<meta name="description" content={description} />
	<meta property="og:type" content="website" />
	<meta property="og:site_name" content="Estuary" />
	<meta property="og:url" content="https://estuary.devs.surf/" />
	<meta property="og:title" content="Estuary: all your chats, in one inbox" />
	<meta property="og:description" content={description} />
	<meta property="og:image" content="https://estuary.devs.surf/og-image.png" />
	<meta property="og:image:width" content="1024" />
	<meta property="og:image:height" content="500" />
	<meta property="og:image:alt" content="Estuary's icon and its name: all your chats, in one inbox." />
	<!-- Brings the version and the downloads up to date with the latest release (#lib/release.js). -->
	<script src="/latest-release.js" defer></script>
	<meta name="twitter:card" content="summary_large_image" />
</svelte:head>

<section class="hero wrap" aria-labelledby="hero-title">
	<div class="intro">
		<p class="eyebrow">For Matrix and WhatsApp</p>
		<h1 id="hero-title">All your chats, in one inbox.</h1>
		<p class="lead">
			Sign in to your Matrix accounts and link WhatsApp, and they all arrive in one place. On
			{systems}.
		</p>
		<div class="actions">
			<a class="button filled" href="#download">
				<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
					<path
						d="M12 4v11M7 10.5l5 5 5-5M5 20h14"
						fill="none"
						stroke="currentColor"
						stroke-width="2.2"
						stroke-linecap="round"
						stroke-linejoin="round"
					/>
				</svg>
				Download
			</a>
			<a class="button quiet" href={source}>Source on GitHub</a>
		</div>
		<p class="fineprint">Version <span data-release="version">{release.version}</span> · Free and open source</p>
	</div>
</section>

<section class="gallery wrap" aria-label="Screenshots">
	<ul class="shots">
		{#each screenshots as shot, i (shot.caption)}
			<li>
				<figure>
					<img
						src={shot.src}
						width={shot.width}
						height={shot.height}
						alt={shot.alt}
						loading={i < 2 ? 'eager' : 'lazy'}
						decoding="async"
					/>
					<figcaption>{shot.caption}</figcaption>
				</figure>
			</li>
		{/each}
	</ul>
</section>

<section class="features wrap" aria-labelledby="features-title">
	<h2 id="features-title" class="section-title">Everything in one place.<br />Nothing in between.</h2>
	<ul class="feature-list">
		{#each features as feature (feature.title)}
			<li>
				<span class="icon">
					<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
						{#if feature.icon === 'inbox'}
							<path
								fill="currentColor"
								d="M5.5,3h13a3,3 0,0 1,3 3v8.5a3,3 0,0 1,-3 3h-7.2l-4.6,3.6a0.6,0.6 0,0 1,-1 -0.5v-3.1a3,3 0,0 1,-3.2 -3v-8.5a3,3 0,0 1,3 -3z"
							/>
						{:else if feature.icon === 'direct'}
							<g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
								<circle cx="5.5" cy="12" r="2.5" />
								<circle cx="18.5" cy="12" r="2.5" />
								<path d="M8.5 12h7" />
							</g>
						{:else if feature.icon === 'calls'}
							<g fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round">
								<rect x="2.5" y="6" width="13" height="12" rx="3" />
								<path d="M15.5 10.5l5-3v9l-5-3z" />
							</g>
						{:else}
							<g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
								<rect x="4.5" y="10.5" width="15" height="10.5" rx="3" />
								<path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" />
							</g>
						{/if}
					</svg>
				</span>
				<h3>{feature.title}</h3>
				<p>{feature.text}</p>
			</li>
		{/each}
	</ul>
</section>

<section class="desktop wrap" aria-labelledby="desktop-title">
	<div class="heading">
		<h2 id="desktop-title" class="section-title">On your computer, too.</h2>
		<p>
			On {list(release.platforms.map((p) => p.name).filter((name) => name !== 'Android'))}: your
			chats beside the list, calls in a window of their own, and the keyboard for everything.
		</p>
	</div>
	<ul class="windows">
		{#each windows as shot (shot.caption)}
			<li>
				<figure>
					<img
						src={shot.src}
						width={shot.width}
						height={shot.height}
						alt={shot.alt}
						loading="lazy"
						decoding="async"
					/>
					<figcaption>{shot.caption}</figcaption>
				</figure>
			</li>
		{/each}
	</ul>
</section>

<section id="download" class="download wrap" aria-labelledby="download-title">
	<div class="heading">
		<h2 id="download-title" class="section-title">Download</h2>
		<p>Estuary <span data-release="version">{release.version}</span>, from GitHub. Google Play can be a version behind.</p>
	</div>

	<ul class="platforms">
		{#each release.platforms as platform (platform.name)}
			<li class="platform">
				<div class="platform-about">
					<h3>{platform.name}</h3>
					<p>{platform.note}</p>
				</div>
				<div class="builds">
					{#if platform.name === 'Android'}
						<div class="build">
							<span class="cpu">Store</span>
							<ul class="files">
								<li>
									<a class="file" href={release.play.url}>
										<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
											<path
												d="M7 4.5v15l12-7.5z"
												fill="none"
												stroke="currentColor"
												stroke-width="2.2"
												stroke-linejoin="round"
											/>
										</svg>
										<span class="visually-hidden">{platform.name}:</span>
										Google Play
									</a>
								</li>
							</ul>
							<!-- Play's own version, whatever GitHub's is (static/latest-release.js). -->
							<span class="from" data-play-version hidden={!release.play.version}
								>Version {release.play.version}</span
							>
						</div>
					{/if}
					{#each platform.builds as build (build.cpu)}
						<div class="build">
							<span class="cpu">{build.cpu}</span>
							<ul class="files">
								{#each build.files as file (file.label)}
									<li>
										<a class="file" href={file.url} data-file={file.match}>
											<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
												<path
													d="M12 4v11M7 10.5l5 5 5-5M5 20h14"
													fill="none"
													stroke="currentColor"
													stroke-width="2.2"
													stroke-linecap="round"
													stroke-linejoin="round"
												/>
											</svg>
											<span class="visually-hidden">{platform.name}, {build.cpu}:</span>
											{file.label}
										</a>
									</li>
								{/each}
							</ul>
							<!-- From an older release when the newest lacks this build (#lib/release.js). -->
							<a
								class="from"
								href={build.url}
								data-version-of={build.files[0].match}
								hidden={build.version === release.version}>Version {build.version}</a
							>
						</div>
					{/each}
				</div>
			</li>
		{/each}
	</ul>

	{#if release.comingSoon.length}
		<div class="soon">
			<h3>Coming soon</h3>
			<ul>
				{#each release.comingSoon as place (place)}
					<li>{place}</li>
				{/each}
			</ul>
		</div>
	{/if}

	<p class="more">
		<a href={release.url} data-release="notes">Release notes and all files on GitHub</a>
		{#if release.checksums}
			<span aria-hidden="true">·</span>
			<a href={release.checksums} data-release="checksums">SHA256SUMS</a>
		{/if}
	</p>
</section>

<style>
	/* Hero */

	.hero {
		padding-top: clamp(3rem, 8vw, 6.5rem);
		text-align: center;
	}

	.intro {
		display: flex;
		flex-direction: column;
		align-items: center;
		max-width: 50rem;
		margin-inline: auto;
	}

	.eyebrow {
		color: var(--primary);
		font-size: 0.875rem;
		font-weight: 700;
		letter-spacing: 0.08em;
		text-transform: uppercase;
	}

	h1 {
		margin-top: 1.25rem;
		font-size: clamp(2.625rem, 1.5rem + 4.4vw, 4.375rem);
		line-height: 1.04;
		letter-spacing: -0.03em;
	}

	.lead {
		max-width: 34rem;
		margin-top: 1.75rem;
		color: var(--on-surface-variant);
		font-size: clamp(1.125rem, 1rem + 0.4vw, 1.3125rem);
		line-height: 1.6;
	}

	.actions {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: 0.75rem;
		margin-top: 2.5rem;
	}

	.fineprint {
		margin-top: 1.5rem;
		color: var(--on-surface-variant);
		font-size: 0.875rem;
	}

	/* Screenshots: a gentle arc of four on wide screens, a strip to swipe on phones. */

	.gallery {
		position: relative;
		isolation: isolate;
		padding-top: clamp(3.5rem, 7vw, 5.5rem);
	}

	/* A faint warm light behind the screens: the only large touch of orange. */
	.gallery::before {
		content: '';
		position: absolute;
		inset: 10% 0 -5%;
		z-index: -1;
		background: radial-gradient(
			closest-side,
			color-mix(in srgb, var(--brand) 14%, transparent),
			transparent
		);
	}

	.shots {
		display: grid;
		grid-template-columns: repeat(4, minmax(0, 1fr));
		gap: clamp(1rem, 2.5vw, 2.5rem);
		align-items: start;
		max-width: 68rem;
		margin: 0 auto;
		padding: 0;
		list-style: none;
	}

	.shots li:first-child,
	.shots li:last-child {
		margin-top: clamp(1.5rem, 4vw, 3.5rem);
	}

	figure {
		margin: 0;
	}

	.shots img {
		display: block;
		width: 100%;
		height: auto;
		/* The screenshots' own shape (all four are 1220 × 2512). */
		aspect-ratio: 1220 / 2512;
		object-fit: cover;
		border-radius: clamp(1.25rem, 2.4vw, 2rem);
		background: #1a1311;
		outline: 1px solid color-mix(in srgb, var(--outline-variant) 70%, transparent);
		outline-offset: -1px;
		box-shadow:
			0 1px 2px rgb(var(--shadow-tint) / 0.08),
			0 28px 64px -24px rgb(var(--shadow-tint) / calc(var(--shadow-strength) * 1.5));
	}

	figcaption {
		margin-top: 1.25rem;
		color: var(--on-surface-variant);
		font-size: 0.9375rem;
		font-weight: 600;
		line-height: 1.4;
		text-align: center;
	}

	@media (max-width: 47.99rem) {
		/* Edge to edge, one screen and the start of the next in view. */
		.shots {
			display: flex;
			gap: 1rem;
			max-width: none;
			margin-inline: calc(-1 * var(--gutter));
			padding: 0 var(--gutter) 2.5rem;
			overflow-x: auto;
			overscroll-behavior-x: contain;
			scroll-snap-type: x mandatory;
			scroll-padding-inline: var(--gutter);
			scrollbar-width: thin;
		}

		.shots li {
			flex: 0 0 min(70vw, 17rem);
			scroll-snap-align: start;
		}

		.shots li:first-child,
		.shots li:last-child {
			margin-top: 0;
		}

		/* Room after the last screen, so it can snap into place. */
		.shots::after {
			content: '';
			flex: 0 0 1px;
		}
	}

	/* The desktop app: one large window, two smaller side by side under it (stacked on phones). */

	.desktop {
		padding-top: var(--section);
	}

	.desktop .heading p {
		max-width: 40rem;
		margin-top: 1rem;
		color: var(--on-surface-variant);
		font-size: 1.125rem;
	}

	.windows {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: clamp(1.5rem, 3vw, 2.5rem) clamp(1rem, 2.5vw, 2rem);
		margin: clamp(2.5rem, 6vw, 4rem) 0 0;
		padding: 0;
		list-style: none;
	}

	.windows li:first-child {
		grid-column: 1 / -1;
	}

	.windows img {
		display: block;
		width: 100%;
		height: auto;
		border-radius: clamp(0.625rem, 1.2vw, 1rem);
		background: #0e1416;
		outline: 1px solid color-mix(in srgb, var(--outline-variant) 70%, transparent);
		outline-offset: -1px;
		box-shadow:
			0 1px 2px rgb(var(--shadow-tint) / 0.08),
			0 28px 64px -24px rgb(var(--shadow-tint) / calc(var(--shadow-strength) * 1.5));
	}

	@media (max-width: 47.99rem) {
		.windows {
			grid-template-columns: minmax(0, 1fr);
		}
	}

	/* Features */

	.section-title {
		font-size: clamp(2rem, 1.4rem + 2.4vw, 3rem);
		letter-spacing: -0.025em;
		line-height: 1.1;
	}

	.features {
		padding-block: var(--section) 0;
	}

	.feature-list {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 15rem), 1fr));
		gap: 3rem clamp(2rem, 5vw, 4rem);
		margin: clamp(3rem, 7vw, 5rem) 0 0;
		padding: 0;
		list-style: none;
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

	.feature-list h3 {
		margin-top: 1.5rem;
		font-size: 1.25rem;
	}

	.feature-list p {
		margin-top: 0.625rem;
		color: var(--on-surface-variant);
	}

	/* Download */

	.download {
		padding-top: var(--section);
		scroll-margin-top: 1rem;
	}

	.heading p {
		margin-top: 1rem;
		color: var(--on-surface-variant);
		font-size: 1.125rem;
	}

	/* Grouped like the app's settings: one rounded block, its parts apart by a sliver. */
	.platforms {
		display: grid;
		gap: 0.25rem;
		margin: clamp(2.5rem, 6vw, 4rem) 0 0;
		padding: 0;
		list-style: none;
	}

	.platform {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 1.5rem 3rem;
		padding: clamp(1.5rem, 4vw, 2.25rem);
		border-radius: 0.5rem;
		background: var(--surface-container-low);
	}

	.platform:first-child {
		border-top-left-radius: var(--radius-xl);
		border-top-right-radius: var(--radius-xl);
	}

	.platform:last-child {
		border-bottom-left-radius: var(--radius-xl);
		border-bottom-right-radius: var(--radius-xl);
	}

	@media (min-width: 52rem) {
		.platform {
			grid-template-columns: minmax(0, 1fr) minmax(0, 1.25fr);
			align-items: center;
		}
	}

	.platform h3 {
		font-size: 1.375rem;
	}


	.platform-about p {
		max-width: 26rem;
		margin-top: 0.5rem;
		color: var(--on-surface-variant);
		font-size: 0.9375rem;
	}

	.builds {
		display: grid;
		gap: 0.75rem;
	}

	.build {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.5rem 1rem;
	}

	.cpu {
		min-width: 4rem;
		color: var(--on-surface-variant);
		font-size: 0.875rem;
		font-weight: 700;
	}

	/* No display here: [hidden] must still hide it. */
	.from {
		color: var(--on-surface-variant);
		font-size: 0.875rem;
	}

	.files {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.file {
		display: inline-flex;
		align-items: center;
		gap: 0.5rem;
		min-height: 2.75rem;
		padding: 0 1.125rem 0 0.875rem;
		border-radius: var(--radius-full);
		background: var(--surface);
		border: 1px solid var(--outline-variant);
		color: var(--on-surface);
		font-size: 0.9375rem;
		font-weight: 700;
		text-decoration: none;
		transition:
			background-color 0.2s ease,
			border-color 0.2s ease;
	}

	.file svg {
		color: var(--primary);
	}

	.file:hover {
		border-color: var(--outline);
		background: color-mix(in srgb, var(--surface), var(--on-surface) 6%);
	}

	.soon {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 1rem 1.5rem;
		margin-top: 2.5rem;
	}

	.soon h3 {
		color: var(--on-surface-variant);
		font-size: 0.875rem;
		letter-spacing: 0.08em;
		text-transform: uppercase;
	}

	.soon ul {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.soon li {
		padding: 0.375rem 1rem;
		border-radius: var(--radius-full);
		border: 1px dashed var(--outline);
		color: var(--on-surface-variant);
		font-size: 0.9375rem;
		font-weight: 600;
	}

	.more {
		display: flex;
		flex-wrap: wrap;
		gap: 0.25rem 0.75rem;
		margin-top: 1.75rem;
		color: var(--on-surface-variant);
		font-size: 0.9375rem;
		font-weight: 600;
	}
</style>
