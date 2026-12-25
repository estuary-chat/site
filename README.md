# Estuary's site

`https://estuary.devs.surf`: what Estuary is (`/`), the library of room widgets (`/widgets`) and the
privacy policy (`/privacy`, the one the Google Play listing and Settings › About link to). Static:
SvelteKit 3 with adapter-static, every page prerendered to plain HTML and CSS, with one small script
each on the home page and the library. Caddy serves the files; there is no server code, nothing is
stored and Caddy keeps no access log.

The app itself is in [estuary-chat/app](https://github.com/estuary-chat/app).

The site's dependencies are MIT-licensed: `@sveltejs/kit`, `@sveltejs/adapter-static`,
`@sveltejs/vite-plugin-svelte`, `svelte` and `vite`. The widgets add `matrix-widget-api` and
`chess.js` (Room widgets, below). `typescript` (Apache-2.0), `svelte-check` and `@types/node` (MIT)
only check the types. All are pinned exactly in `package.json`.

## Look

The site follows the app (`shared/…/ui/theme` in the app repository): the Material 3 colours
generated from the brand orange `#F26B1D` (SchemeFidelity, standard contrast), in light and dark
from the system setting; Quicksand; and the app's rounded shapes (28 px cards, pill buttons). The
tokens and base styles are in `src/lib/app.css`. The home page shows screenshots of the Android app
(1220 × 2512, the phone's status and gesture bars cropped off) and of the desktop app on Windows
(1600 wide, the window's frame cropped off) from `src/lib/screenshots/` (JPEG; their sizes are set
in `src/routes/+page.svelte`).

Quicksand is the app's own file (`src/lib/fonts/quicksand.ttf`, unmodified, one variable font for
weights 300–700) under the SIL Open Font License 1.1 (`src/lib/fonts/OFL.txt`). It's served from
the site itself, which the Content-Security-Policy allows with `font-src 'self'` (in
`deploy/Caddyfile`). The one request to another site is the home page's look at the app's
releases on GitHub (Downloads, below).

`static/og-image.png` (link previews) and `static/apple-touch-icon.png` are the Play listing's
feature graphic and icon.

## Downloads

The download section lists the app's files from its last ten GitHub releases (not drafts or
pre-releases), read from GitHub's API when the site is built (`src/routes/+page.server.ts`,
`src/lib/release.ts`). Files are recognised by how the app's release workflow names them, and
each comes from the newest release that has it: the workflow publishes whatever passed its
checks, so a build the newest release lacks (it failed, or is still on its way) is offered from
the release before, with a "Version …" link to that release next to it. The page's version, the
release notes link and SHA256SUMS are the newest release's. A file no release has is left out,
and a platform with none disappears (macOS then shows as "coming soon" with the
Microsoft Store). A failed request, or no APK in any of those releases, fails the build rather
than making a page with broken links.

Google Play is a plain link under Android, without a version: Play can be behind GitHub, and has no
API to ask which version it has.

A new release shows without building again: in the browser, `static/latest-release.js` (the home
page's only script; SvelteKit itself sends none) asks GitHub's API for the releases again and brings the
versions, the download links, the release notes link and SHA256SUMS up to date, choosing files as
the build does. Each link carries its file's name pattern from `release.ts` (`data-file`), as
does each build's version link (`data-version-of`); one with no match keeps its file. A platform the built page lacks (macOS before its first DMG) shows only after a build. It
asks on every page load and again when a tab left open is looked at (at most once a minute), and
keeps nothing itself: it asks with `cache: 'no-cache'`, so the browser checks whether its copy
changed, and GitHub's "not modified" doesn't count against its 60 requests an hour per address.
The server likewise has browsers check the pages and the script again on every visit
(`Cache-Control: no-cache`; the hashed files under `/_app/immutable/` are kept a year). Without
JavaScript, or while GitHub can't be reached, the page shows the release it was built with. The
Content-Security-Policy allows the script (`script-src 'self'`) and GitHub's API
(`connect-src https://api.github.com`).

The build makes one unauthenticated request (set `GITHUB_TOKEN` to raise GitHub's limit, e.g. when
building in CI). `build/__data.json` is the page's data from that request, which SvelteKit writes
for any page with a server `load`; nothing reads it.

## Room widgets

`https://estuary.devs.surf/widgets/<name>`: small apps for Matrix rooms ("extensions" in Estuary),
in `widgets/`: `availability` (when can everyone make it), `checklist`, `expenses`, `countdown`,
`random` (picks people, from a list or a number), `chess`, `connect4` and `ludo` (2 to 6 players).
They work in any client with the widget API (`matrix-widget-api`) and MSC3869 relations: Estuary,
Element Web and Desktop.

**Library:** `/widgets` (`src/routes/widgets`) shows them all, from `widgets/catalog.ts`, each with a
button that copies its address (`static/copy-address.js`) and one to try it.

**Trying one:** `/widgets/<name>?try` runs the widget in the browser, in a pretend room with a few
people who aren't real (`widgets/src/lib/demo.ts`, and what's in the room in the widget's `demo.ts`).
In games they join and move at random. Nothing is saved or sent.

**Addresses:** `/widgets` and `/widgets/<name>` are the ones to give out. `/widget` redirects to the
library, and `/widget/<name>` is the same page as `/widgets/<name>`: rooms have it saved, so it has
to keep working, without a redirect. The built files are in `build/widget/`; `deploy/Caddyfile` maps
the one to the other, as `widgets/serve.ts` does for `npm run dev` and `npm run preview`.

**Adding one to a room:** opened in a browser, its page gives the address to add to a room. The part after
`#` has placeholders the client fills in (who the user is, the theme, the colours); without it the
widget doesn't know who's using it, and says so. Someone who may change the room's state opens it
once, and it's set up for everyone.

**Data** is kept in the room and nowhere else, and is encrypted where the room is
(`widgets/src/lib/store.svelte.ts` has the details). A small state event names a root message, and
every change is a message related to that root, so a widget asks the server for its own events and
never depends on how much of the timeline sliding sync brought. After 150 changes, or when someone
has joined, a moderator's widget writes a snapshot and starts a new root. All events have the type
`chat.estuary.widget.<name>`.

**Messages:** the widgets can also post in the chat as the user (`store.say`, or a message given to
`store.dispatch`, which goes out once the change is saved): an expense, a task given to someone, whose
turn it is. Only ever when the user presses a button that says so (`Share.svelte`) or leaves "Tell the
chat" ticked, which shows the words it will send (`Tell.svelte`). People in a message are mentioned, so
they're notified (`message.ts`). Every widget asks the client for the permission to send text messages;
without it, or in a room where the user may not write, those buttons aren't there.

**UPI IDs:** in `expenses`, when the currency is INR, everyone can add their own UPI ID, for the others
to copy. Nobody can change someone else's, moderators included. Everyone in the room can read them, and
they stay in the room's history once removed.

**Trust:** anyone in a room can send events by hand, so each widget's `model.ts` checks every
change and ignores what isn't allowed, the same way on everyone's device. Snapshots count only when
the state event names them, which needs the power to change the room's state. Known limits: someone
can delete (redact) their own past moves, and homeserver admins could influence Ludo's die and the
random picks, which come from the event ID.

**Colours:** the site's, in light or dark as the client says. The widget API has no colours, so a
client can fill in `$chat.estuary.client_colors` with its Material 3 scheme, and send it again as
`chat.estuary.client_colors` in `theme_change` when it changes (the format is in
`widgets/src/lib/theme.ts`).

**Making a new one:** a folder in `widgets/src/` (`model.ts`, `App.svelte`, `main.ts`, and `demo.ts` for
trying it; for a game, `lib/matches.ts` and `lib/Lobby.svelte` do the table of matches), its page in
`widgets/widget/`, an entry in `widgets/catalog.ts`, and tests for its model. `npm test` fails while
one of the first three is missing or their titles differ.

They're Svelte, built by `vite.widgets.config.ts` into `build/widget/`. `chess.js` is BSD-2-Clause;
`matrix-widget-api` and the Material Symbols in `widgets/src/lib/icons.ts` are Apache-2.0.

## Types

Everything is strict TypeScript without `any`; the two scripts in `static/` are served as they are, so
they're JavaScript with their types in comments. What comes from a room is `unknown` until
`widgets/src/lib/check.ts` has checked it. Node runs the tests' TypeScript as it is, so imports say
`.ts` and only syntax that can be stripped is used (`erasableSyntaxOnly`).

## Build

```sh
npm ci
npm run build        # → build/ (the site, then the widgets)
npm test             # the types, then the widgets' models and pretend rooms
npm run check        # the types only
npm run dev          # local preview while editing, the widgets too
npm run preview      # what `npm run build` made
```

SvelteKit 3 takes its configuration in `vite.config.ts` (there is no `svelte.config.js`), and
`#lib/…` (declared in `package.json` › `imports`) replaces `$lib/…`.

## Deploy

The machine (`ssh ubuntu@estuary.devs.surf`, Ubuntu; on campus Wi-Fi port 22 needs Cloudflare
WARP) runs Caddy from Caddy's apt repository.

1. Copy `build/` to the server and put it in place:
   ```sh
   scp -r build ubuntu@estuary.devs.surf:/tmp/estuary-site
   ssh ubuntu@estuary.devs.surf 'sudo rm -rf /var/www/estuary && sudo mkdir -p /var/www && sudo mv /tmp/estuary-site /var/www/estuary && sudo chown -R root:root /var/www/estuary && sudo chmod -R a+rX /var/www/estuary'
   ```
2. Only when `deploy/Caddyfile` changed: copy it to `/etc/caddy/Caddyfile`, then
   `sudo bash -c 'set -a; . /etc/caddy/zerossl.env; caddy validate --config /etc/caddy/Caddyfile' && sudo systemctl reload caddy`.
   The validation needs the ZeroSSL settings that the service gets from `zerossl.env` (below);
   without them it fails on the `eab` line, though the file is fine. When the site and the Caddyfile
   both changed, do this step first: new addresses then work as soon as the new pages give them out.

First setup of HTTPS (done once, 2026-12-03): `deploy/caddy-zerossl.conf` goes to
`/etc/systemd/system/caddy.service.d/zerossl.conf`, and `/etc/caddy/zerossl.env` (root, mode 600)
holds `ZEROSSL_EAB_KID=…` and `ZEROSSL_EAB_HMAC=…` from a free ZeroSSL account (Developer › EAB
credentials), so Caddy can fall back to ZeroSSL when Let's Encrypt's limits for devs.surf are hit.
Ports 80 and 443 are open in the machine's iptables (saved with netfilter-persistent).
