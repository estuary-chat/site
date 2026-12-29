<svelte:head>
	<title>Privacy policy · Estuary</title>
	<meta name="description" content="Estuary collects nothing. What happens to your data when you use it." />
</svelte:head>

<article>
	<h1>Privacy policy</h1>
	<p class="date">Effective 29 December 2026</p>

	<p>
		Estuary is an app for Matrix, WhatsApp and email, on Android, Windows, macOS and Linux. In short:
		<strong>we collect nothing.</strong> Estuary has no analytics, ads or trackers, and sends us
		nothing on its own. No server of ours sees your messages, mail or account details; the one
		exception is a nudge that a Matrix message is waiting, described below.
	</p>

	<h2>Where your data goes</h2>
	<ul>
		<li>
			Your messages, mail, media and account details travel only between your device and the
			services you sign in to: your Matrix homeservers, WhatsApp and your email providers. Their own
			privacy policies cover what they receive.
		</li>
		<li>
			Calls go through those services too: the call server your Matrix homeserver names, and
			WhatsApp's relays.
		</li>
		<li>
			When you send a WhatsApp message with a link, your device loads that page to attach a preview.
			You can turn this off in Settings › Links. Matrix link previews come from your homeserver,
			which then sees the link. In encrypted rooms they are off unless you turn them on.
		</li>
		<li>
			Shared places and live locations show on a map of
			<a href="https://www.openstreetmap.org/">OpenStreetMap</a> data, which your device loads from
			<a href="https://openfreemap.org/">OpenFreeMap</a>: its servers see which area is shown and
			your IP address. Under
			<a href="https://openfreemap.org/privacy/">OpenFreeMap's privacy policy</a> they keep no
			IP addresses in their access logs (error logs may have them, for 7 days). You can turn the
			small maps in chats off in Settings › Messages; the full map loads only when you open it.
			"Where you are" on the map uses your device's location there and then, and sends it nowhere.
		</li>
		<li>
			Matrix push, on Android (Settings › Notifications). With Google's push, the default, your
			homeserver tells Estuary's push server (estuary.chat, or estuary.devs.surf before version
			0.11.1) that a message is waiting: only the chat's and the message's ids, and an id that
			Google's Firebase gave to Estuary on your phone.
			Our server passes them to Firebase Cloud Messaging to wake your phone, which then fetches the
			message from your homeserver. It stores nothing and keeps no logs of these. With UnifiedPush,
			the distributor app you chose (like ntfy) and its server do this instead. If that server can't
			take Matrix pushes itself, they go through UnifiedPush's public gateway
			(matrix.gateway.unifiedpush.org), which then sees those ids. With the background connection,
			there is no push. WhatsApp and email never use push.
		</li>
		<li>
			Google Play and the Microsoft Store may collect information about installs and crashes, under
			<a href="https://policies.google.com/privacy">Google's</a> and
			<a href="https://privacy.microsoft.com/privacystatement">Microsoft's</a> privacy policies.
		</li>
	</ul>

	<h2>Email</h2>
	<ul>
		<li>
			Estuary reads and sends your mail directly with your email provider. Mail isn't end-to-end
			encrypted: your provider, and the providers of the people you write to, can read it.
		</li>
		<li>
			To find your provider's servers when you add a mailbox, Estuary may ask your address's domain
			and then
			<a href="https://www.thunderbird.net/">Thunderbird</a>'s public list of mail servers. They see
			the domain (the part after the @) and your IP address, never your address.
		</li>
		<li>
			Your password is kept encrypted on your device and goes only to your provider. For a mailbox at
			Microsoft you sign in on Microsoft's own page, so Estuary never sees your password. Microsoft
			gives Estuary a key to read and send your mail, which is kept in the same way. You can take that
			back at any time in your Microsoft account.
		</li>
		<li>
			Pictures and anything else a mail would load from the internet stay blocked, since loading them
			can tell the sender that you opened it. If you choose "Load pictures" for a mail, the servers
			that have them see your IP address.
		</li>
		<li>
			What you do in Estuary also happens in your mailbox: mail you read there is marked as read, and
			mail you delete goes to the bin.
		</li>
	</ul>

	<h2>Widgets</h2>
	<p>
		Widgets are web pages that people add to a Matrix room. Estuary asks you before it opens one for
		the first time. Opening it gives that site your IP address, and your Matrix ID, name and picture
		and the room's ID. Estuary asks again before a widget can read or send anything in the room, or
		confirm to its site who you are. What a site does with this is covered by its own privacy policy.
		Some of Element's widgets work only once you sign in to Element's integration manager, which then
		knows your Matrix ID; Estuary asks before that too.
	</p>
	<p>
		When you open Add widget, Estuary loads the list of our own widgets from this website. The request
		says nothing about you, your account or the room. Like any visit to a website, it shows our server
		your IP address, which we don't keep.
	</p>

	<h2>New versions</h2>
	<p>
		Estuary asks once whether it may check for new versions. If you agree, it asks GitHub at most once
		a day. GitHub sees your IP address, under
		<a href="https://docs.github.com/site-policy/privacy-policies/github-general-privacy-statement"
			>GitHub's privacy statement</a
		>, and nothing about you or your chats. You can change this in Settings › About. The apps from
		Google Play and the Microsoft Store don't check: the store updates them.
	</p>

	<h2>Problem reports</h2>
	<p>
		If Estuary stops unexpectedly, it notes on your device where in the app that happened, and offers
		to make a report the next time you open it. Nothing is sent unless you send it yourself, and you
		see all of it first.
	</p>
	<ul>
		<li>
			A report has what you wrote, Estuary's version, your system, which networks you use (Matrix,
			WhatsApp, email) and, after a crash, where in the app it stopped.
		</li>
		<li>
			Problems and ideas go to
			<a href="https://github.com/estuary-chat/app/issues">Estuary's page on GitHub</a>, which is
			public and needs a GitHub account. Security problems go to Estuary's developer in private, by
			email or Matrix.
		</li>
		<li>
			You can also save Estuary's log and attach it. It never holds messages, and names, numbers,
			addresses and ids in it are replaced with labels. Look it over before you share it.
		</li>
	</ul>

	<h2>On your device</h2>
	<p>
		Estuary keeps your messages, mail, encryption keys and settings only on your device, and on
		Android they are left out of Google's backups. Signing out of an account removes its data from the device. So does
		uninstalling Estuary on Android; on a computer, uninstalling can leave the data in place, so sign
		out first if you want it gone. A backup you make in Settings › Backup holds all of it, encrypted
		with a passphrase you choose, and goes only where you save it; we never see it.
	</p>
	<p>
		On Android, voice messages are turned into text on your phone. Translations are made on your phone
		too, or by a translation app you have, under that app's privacy policy.
	</p>
	<p>
		On a computer, you can let AI apps such as Claude use Estuary (Settings › MCP server). This is off
		unless you turn it on, only apps on the same computer that you give access can connect, and you
		choose what they may read and do. Email is left out unless you allow it separately. What they
		read may go to the company behind that app, under its
		own privacy policy.
	</p>

	<h2>Permissions</h2>
	<p>Estuary asks for a permission only when a feature needs it:</p>
	<ul>
		<li>Contacts (Android): to show names from your phone's contacts. They stay on your phone.</li>
		<li>Microphone and camera: for calls, voice notes, photos and videos.</li>
		<li>Location: only when you share your location in a chat, or look up where you are on a map.</li>
		<li>Notifications: for new messages and calls.</li>
	</ul>

	<h2>Children</h2>
	<p>Estuary is not meant for children under 13.</p>

	<h2>This website</h2>
	<p>
		This website has no cookies, analytics or trackers, and keeps no access logs. To show Estuary's
		latest version, the home page asks GitHub for it when it opens, so GitHub sees your IP address,
		under
		<a href="https://docs.github.com/site-policy/privacy-policies/github-general-privacy-statement"
			>GitHub's privacy statement</a
		>. The downloads come from GitHub too, or from a store if you follow a link there.
	</p>
	<p>
		The room widgets on this website keep what you do in the chat room itself and ask no one else for
		anything, with one exception: when you add a song to a shared playlist, your browser asks YouTube
		for its name, so YouTube sees your IP address, under
		<a href="https://policies.google.com/privacy">Google's privacy policy</a>. A few things stay only
		on your device: some of your settings, the numbers you mark in Tambola, and the secrets that your
		cards in poker and Rummy come from.
	</p>

	<h2>Changes and contact</h2>
	<p>
		If this policy changes, the new version will be posted here with a new date. Questions:
		<a href="mailto:privacy@estuary.chat">privacy@estuary.chat</a>.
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
