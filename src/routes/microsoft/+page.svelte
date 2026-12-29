<script lang="ts">
	const site = 'https://estuary.devs.surf';
	const description =
		'How an organisation allows Estuary for its Microsoft 365 mailboxes, what Estuary can then do, and how to take it back.';

	/* Estuary's registration with Microsoft (rust/crates/email/src/microsoft.rs in the app's
	   repository, which asks for the same permissions). The ID is public. */
	const app = 'b8dc48a9-3975-4f8c-b958-cd9047d930dc';
	const permissions = [
		'https://graph.microsoft.com/Mail.ReadWrite',
		'https://graph.microsoft.com/Mail.Send',
		'offline_access',
		'openid',
		'email',
		'profile'
	];
	// Back to this page after (static/microsoft-return.js); Microsoft knows its address.
	const approve =
		'https://login.microsoftonline.com/organizations/v2.0/adminconsent?' +
		[
			['client_id', app],
			['scope', permissions.join(' ')],
			['redirect_uri', `${site}/microsoft`]
		]
			.map(([name, value]) => `${name}=${encodeURIComponent(value)}`)
			.join('&');
</script>

<svelte:head>
	<title>Estuary with a work or school mailbox · Estuary</title>
	<meta name="description" content={description} />
	<link rel="canonical" href="{site}/microsoft" />
	<meta property="og:type" content="website" />
	<meta property="og:site_name" content="Estuary" />
	<meta property="og:url" content="{site}/microsoft" />
	<meta property="og:title" content="Estuary with a work or school mailbox" />
	<meta property="og:description" content={description} />
	<script src="/microsoft-return.js" defer></script>
</svelte:head>

<article>
	<div role="status">
		<div class="result" data-result="approved" hidden>
			<h2>Estuary is allowed now</h2>
			<p>
				Everyone in your organisation can add their mailbox. They go back to Estuary and sign in with
				Microsoft again. You can close this page.
			</p>
		</div>
		<div class="result" data-result="refused" hidden>
			<h2>Nothing was changed</h2>
			<p>
				Microsoft says the approval didn't go through. It was cancelled, or the account isn't allowed
				to approve apps. The roles that are allowed are listed below.
			</p>
		</div>
	</div>

	<h1>Estuary with a work or school mailbox</h1>
	<p class="lead">
		<a href="/">Estuary</a> is a chat app that also shows email as chats. Many organisations have to
		allow an app once before people can use it with their Microsoft 365 mailbox. This page is for the
		person who does that.
	</p>

	<h2>If Microsoft says you need approval</h2>
	<p>
		You can't change this yourself. Send your IT team the address of this page:
		<strong class="address">estuary.devs.surf/microsoft</strong>. If Microsoft's page has a box to
		request approval, you can use that instead.
	</p>
	<p>Personal accounts (Outlook.com, Hotmail, Live) don't need any of this.</p>

	<h2>Allow Estuary for everyone</h2>
	<ol>
		<li>Open the link below and sign in with your administrator account.</li>
		<li>Check the permissions, which are explained further down, and press Accept.</li>
		<li>Microsoft brings you back here, and this page says whether it worked.</li>
	</ol>
	<p class="action"><a class="button filled" href={approve}>Review and allow Estuary</a></p>
	<p>
		It takes one of these roles: Privileged Role Administrator, Cloud Application Administrator or
		Application Administrator.
	</p>

	<h2>What Estuary can do</h2>
	<dl>
		<div>
			<dt>Read and change mail <code>Mail.ReadWrite</code></dt>
			<dd>
				To show the mailbox, and to mark mail as read, flag it, archive it or move it to the bin when
				the person does so in Estuary.
			</dd>
		</div>
		<div>
			<dt>Send mail <code>Mail.Send</code></dt>
			<dd>To send what the person writes in Estuary.</dd>
		</div>
		<div>
			<dt>Stay signed in, and know who signed in <code>offline_access openid email profile</code></dt>
			<dd>So people don't have to sign in every hour, and to show their name and address.</dd>
		</div>
	</dl>
	<ul>
		<li>
			These are delegated permissions. Estuary only reaches the mailbox of someone who signed in, and
			only as that person. It can't open anyone else's.
		</li>
		<li>
			Mail goes directly between the person's device and Microsoft. None of it passes through a server
			of ours. The sign-in is kept encrypted on the device.
		</li>
		<li>
			People sign in on Microsoft's own page, so Estuary never sees a password, and your rules for
			two-step sign-in and Conditional Access apply.
		</li>
		<li>
			Estuary's <a href="https://github.com/estuary-chat/app">source code</a> is public. The
			<a href="/privacy">privacy policy</a> has the rest.
		</li>
	</ul>

	<h2>Allow it for some people only</h2>
	<p>Allow Estuary as above first. Then, in the Microsoft Entra admin center:</p>
	<ol>
		<li>Open Entra ID › Enterprise apps › All applications, and find Estuary by its application ID.</li>
		<li>Under Properties, set "Assignment required?" to Yes and save.</li>
		<li>Under Users and groups, add the people who may use it.</li>
	</ol>

	<h2>Let people ask for approval</h2>
	<p>
		With this, people can request an app on Microsoft's sign-in page, and you decide on each request.
		It takes a Global Administrator to turn on.
	</p>
	<ol>
		<li>Open Entra ID › Enterprise apps › Consent and permissions › Admin consent settings.</li>
		<li>
			Set "Users can request admin consent to apps they are unable to consent to" to Yes, choose who
			reviews the requests, and save. It can take up to an hour to work.
		</li>
	</ol>

	<h2>Take it back</h2>
	<p>
		Open Estuary in Enterprise apps. To stop everyone from signing in, set "Enabled for users to
		sign-in?" to No under Properties. To withdraw the approval, revoke the permissions under
		Permissions. Mail already on people's devices stays there until they remove the account from
		Estuary.
	</p>

	<h2>Details for your records</h2>
	<dl>
		<div>
			<dt>Application (client) ID</dt>
			<dd><code>{app}</code></dd>
		</div>
		<div>
			<dt>Service used</dt>
			<dd>Microsoft Graph (<code>graph.microsoft.com</code>). IMAP and SMTP can stay off.</dd>
		</div>
		<div>
			<dt>Questions</dt>
			<dd><a href="mailto:contact@sanyamseac.rf.gd">contact@sanyamseac.rf.gd</a></dd>
		</div>
	</dl>
	<p>
		Microsoft describes the same steps in
		<a href="https://learn.microsoft.com/entra/identity/enterprise-apps/grant-admin-consent"
			>Grant tenant-wide admin consent to an application</a
		>.
	</p>
</article>

<style>
	/* The measure of the privacy page. */
	article {
		max-width: calc(42rem + 2 * var(--gutter));
		margin-inline: auto;
		padding: clamp(3rem, 9vw, 6.5rem) var(--gutter) 0;
	}

	h1 {
		font-size: clamp(2.25rem, 1.5rem + 3.2vw, 3.5rem);
		line-height: 1.08;
		letter-spacing: -0.03em;
	}

	.lead {
		margin: 2rem 0 0;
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

	.result {
		margin-bottom: 3rem;
		padding: 1.5rem;
		border-radius: var(--radius-xl);
		background: var(--secondary-container);
		color: var(--on-secondary-container);
	}

	.result h2 {
		margin: 0;
	}

	.result p {
		margin-top: 0.5rem;
	}

	.address {
		overflow-wrap: anywhere;
		font-weight: 700;
	}

	.action {
		margin-block: 1.75rem;
	}

	ul,
	ol {
		margin: 1rem 0 0;
		padding-left: 1.5rem;
	}

	li {
		padding-left: 0.5rem;
	}

	li::marker {
		color: var(--primary);
		font-weight: 700;
	}

	li + li {
		margin-top: 0.75rem;
	}

	dl {
		margin: 1.5rem 0 0;
	}

	dl + ul {
		margin-top: 2rem;
	}

	dl div + div {
		margin-top: 1.25rem;
	}

	dt {
		font-weight: 700;
	}

	dd {
		margin: 0.25rem 0 0;
		color: var(--on-surface-variant);
	}

	code {
		overflow-wrap: anywhere;
		font-size: 0.875em;
		font-weight: 500;
	}

	dt code {
		display: block;
		color: var(--on-surface-variant);
	}
</style>
