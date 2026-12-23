# Estuary's site

`https://estuary.devs.surf`: what Estuary is (`/`) and its privacy policy (`/privacy`, the one the
Google Play listing and Settings › About link to). Static: SvelteKit 3 with adapter-static, every
page prerendered to plain HTML and CSS, no JavaScript in the pages. Caddy serves the files; the only
server code is a timer that looks up the version on Google Play (Downloads, below), nothing about
visitors is stored and Caddy keeps no access log.

The app itself is in [estuary-chat/app](https://github.com/estuary-chat/app).

All dependencies are MIT-licensed and pinned exactly in `package.json`: `@sveltejs/kit`,
`@sveltejs/adapter-static`, `@sveltejs/vite-plugin-svelte`, `svelte` and `vite`.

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
pre-releases), read from GitHub's API when the site is built (`src/routes/+page.server.js`,
`src/lib/release.js`). Files are recognised by how the app's release workflow names them, and
each comes from the newest release that has it: the workflow publishes whatever passed its
checks, so a build the newest release lacks (it failed, or is still on its way) is offered from
the release before, with a "Version …" link to that release next to it. The page's version, the
release notes link and SHA256SUMS are the newest release's. A file no release has is left out,
and a platform with none disappears (macOS then shows as "coming soon" with the
Microsoft Store). A failed request, or no APK in any of those releases, fails the build rather
than making a page with broken links.

A new release shows without building again: in the browser, `static/latest-release.js` (the only
script; SvelteKit itself sends none) asks GitHub's API for the releases again and brings the
versions, the download links, the release notes link and SHA256SUMS up to date, choosing files as
the build does. Each link carries its file's name pattern from `release.js` (`data-file`), as
does each build's version link (`data-version-of`); one with no match keeps its file. A platform the built page lacks (macOS before its first DMG) shows only after a build. It
asks on every page load and again when a tab left open is looked at (at most once a minute), and
keeps nothing itself: it asks with `cache: 'no-cache'`, so the browser checks whether its copy
changed, and GitHub's "not modified" doesn't count against its 60 requests an hour per address.
The server likewise has browsers check the pages and the script again on every visit
(`Cache-Control: no-cache`; the hashed files under `/_app/immutable/` are kept a year). Without
JavaScript, or while GitHub can't be reached, the page shows the release it was built with. The
Content-Security-Policy allows the script (`script-src 'self'`) and GitHub's API
(`connect-src 'self' https://api.github.com`; `'self'` is for Google Play's version, next).

Google Play is listed under Android with the version that's on Play, which can be behind GitHub's.
Play has no API for it, and browsers can't read the listing from another site, so it's read from
the listing's page: when the site is built (if that fails, the build warns and leaves the version
out), and every ten minutes on the server (`deploy/play/`), which writes `/google-play.json`. The
script asks for that file whenever it asks GitHub. If the file is missing, the version from the
build stays.

The build makes one unauthenticated request (set `GITHUB_TOKEN` to raise GitHub's limit, e.g. when
building in CI). `build/__data.json` is the page's data from that request, which SvelteKit writes
for any page with a server `load`; nothing reads it.

## Build

```sh
npm ci
npm run build      # → build/
npm run dev        # local preview while editing
```

SvelteKit 3 takes its configuration in `vite.config.js` (there is no `svelte.config.js`), and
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
   without them it fails on the `eab` line, though the file is fine.

Google Play's version (once, and again when a file in `deploy/play/` changes): copy
`play-version.py` to `/opt/estuary-play/` and `estuary-play-version.service` and `.timer` to
`/etc/systemd/system/`, then
`sudo systemctl daemon-reload && sudo systemctl enable --now estuary-play-version.timer`.
`sudo systemctl start estuary-play-version` checks at once; `/google-play.json` should then have
the listing's version. If Play changes its page, the service fails (`systemctl --failed`) and the
file keeps the last version.

First setup of HTTPS (done once, 2026-12-03): `deploy/caddy-zerossl.conf` goes to
`/etc/systemd/system/caddy.service.d/zerossl.conf`, and `/etc/caddy/zerossl.env` (root, mode 600)
holds `ZEROSSL_EAB_KID=…` and `ZEROSSL_EAB_HMAC=…` from a free ZeroSSL account (Developer › EAB
credentials), so Caddy can fall back to ZeroSSL when Let's Encrypt's limits for devs.surf are hit.
Ports 80 and 443 are open in the machine's iptables (saved with netfilter-persistent).
