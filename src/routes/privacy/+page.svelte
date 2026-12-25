<svelte:head>
	<title>Privacy policy · Estuary</title>
	<meta name="description" content="Estuary collects nothing. What happens to your data when you use it." />
</svelte:head>

<article>
	<h1>Privacy policy</h1>
	<p class="date">Effective 25 December 2026</p>

	<p>
		Estuary is an Android app for Matrix and WhatsApp. In short: <strong>we collect nothing.</strong>
		Estuary has no analytics, ads or trackers. No server of ours sees your messages or account
		details; the one exception is a nudge that a Matrix message is waiting, described below.
	</p>

	<h2>Where your data goes</h2>
	<ul>
		<li>
			Your messages, media and account details travel only between your phone and the services you
			sign in to: your Matrix homeservers and WhatsApp. Their own privacy policies cover what they
			receive.
		</li>
		<li>
			Calls go through those services too: the call server your Matrix homeserver names, and
			WhatsApp's relays.
		</li>
		<li>
			When you send a WhatsApp message with a link, your phone loads that page to attach a preview.
			You can turn this off in Settings › Preferences. Matrix link previews come from your
			homeserver.
		</li>
		<li>
			Shared places and live locations show on a map of
			<a href="https://www.openstreetmap.org/">OpenStreetMap</a> data, which your phone loads from
			<a href="https://openfreemap.org/">OpenFreeMap</a>: its servers see which area is shown and
			your IP address. Under
			<a href="https://openfreemap.org/privacy/">OpenFreeMap's privacy policy</a> they keep no
			IP addresses in their access logs (error logs may have them, for 7 days). You can turn the
			small maps in chats off in Settings › Preferences; the full map loads only when you open it.
			"Where you are" on the map uses your phone's location there and then, and sends it nowhere.
		</li>
		<li>
			Matrix push (Settings › Preferences). With Google's push, the default, your homeserver tells
			Estuary's push server (estuary.devs.surf) that a message is waiting: only the chat's and the
			message's ids and your phone's push token. It passes them to Google's Firebase Cloud Messaging
			to wake your phone, which then fetches the message from your homeserver. Our push server
			stores nothing and keeps no logs of these. With UnifiedPush, the distributor app you chose
			(like ntfy) and its server do this instead; with the background connection, there is no push.
			WhatsApp never uses push.
		</li>
		<li>
			Google Play may collect information about installs and crashes under
			<a href="https://policies.google.com/privacy">Google's privacy policy</a>.
		</li>
	</ul>

	<h2>On your phone</h2>
	<p>
		Messages, encryption keys and settings are stored only on your phone and are left out of Android
		backups. Signing out of an account or uninstalling Estuary removes them from the phone. A
		backup you make in Settings › Backup holds all of it, encrypted with a passphrase you choose,
		and goes only where you save it; we never see it.
	</p>

	<h2>Permissions</h2>
	<p>Estuary asks for a permission only when a feature needs it:</p>
	<ul>
		<li>Contacts: to show names from your phone's contacts. They stay on your phone.</li>
		<li>Microphone and camera: for calls, voice notes, photos and videos.</li>
		<li>Location: only when you share your location in a chat.</li>
		<li>Notifications: for new messages and calls.</li>
	</ul>

	<h2>Children</h2>
	<p>Estuary is not meant for children under 13.</p>

	<h2>This website</h2>
	<p>
		This website has no cookies, analytics or trackers. To show Estuary's latest version, the home
		page asks GitHub for it when it opens, so GitHub sees your IP address, under
		<a href="https://docs.github.com/site-policy/privacy-policies/github-general-privacy-statement"
			>GitHub's privacy statement</a
		>. The downloads come from GitHub too, or from Google Play if you follow the link there.
	</p>
	<p>
		The room widgets on this website keep what you do in the chat room itself and ask no one else for
		anything, with one exception: when you add a song to a shared playlist, your browser asks YouTube
		for its name, so YouTube sees your IP address, under
		<a href="https://policies.google.com/privacy">Google's privacy policy</a>.
	</p>

	<h2>Changes and contact</h2>
	<p>
		If this policy changes, the new version will be posted here with a new date. Questions:
		<a href="mailto:contact@sanyamseac.rf.gd">contact@sanyamseac.rf.gd</a>.
	</p>
</article>

<style>
	/* A comfortable reading measure, with plenty of air around it. */
	article {
		max-width: calc(42rem + 2 * var(--gutter));
		margin-inline: auto;
		padding: clamp(3rem, 9vw, 6.5rem) var(--gutter) 0;
	}

	h1 {
		font-size: clamp(2.5rem, 1.6rem + 3.6vw, 3.75rem);
		line-height: 1.05;
		letter-spacing: -0.03em;
	}

	.date {
		display: inline-block;
		margin-top: 1.25rem;
		padding: 0.3rem 0.875rem;
		border-radius: var(--radius-full);
		background: var(--surface-container-high);
		color: var(--on-surface-variant);
		font-size: 0.875rem;
		font-weight: 700;
	}

	/* The summary under the date reads as the page's lead. */
	.date + p {
		margin: 2.5rem 0 0;
		padding-bottom: 2.5rem;
		border-bottom: 1px solid var(--outline-variant);
		font-size: clamp(1.125rem, 1rem + 0.4vw, 1.3125rem);
		line-height: 1.6;
	}

	h2 {
		margin: 3.5rem 0 1rem;
		font-size: 1.5rem;
		letter-spacing: -0.015em;
	}

	p {
		margin-top: 1rem;
	}

	ul {
		margin: 1rem 0 0;
		padding-left: 1.25rem;
	}

	li {
		padding-left: 0.5rem;
	}

	li::marker {
		color: var(--primary);
	}

	li + li {
		margin-top: 1rem;
	}

	strong {
		font-weight: 700;
	}
</style>
