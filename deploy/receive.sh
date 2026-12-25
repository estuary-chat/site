#!/bin/bash
# /usr/local/sbin/estuary-deploy on the server (root, mode 755): puts a new version of the site in
# place. The deploy workflow sends it over SSH, as a tar.gz of build/ and Caddyfile, with a key that
# can run this script and nothing else (README.md, Deploy).
set -euo pipefail

site=/var/www/estuary
caddyfile=/etc/caddy/Caddyfile

fail() {
	echo "$1" >&2
	exit 1
}

# One at a time.
exec 9> /run/estuary-deploy.lock
flock 9

# Next to the site, so that it's put in place by renaming.
new=$(mktemp -d /var/www/.estuary.XXXXXX)
trap 'rm -rf "$new"' EXIT
tar -xzf - --no-same-owner --no-same-permissions -C "$new"
[[ -s $new/build/index.html && -s $new/Caddyfile ]] || fail "The site or the Caddyfile is missing."
# A link could show the machine's other files.
[[ -z $(find "$new" ! -type f ! -type d) ]] || fail "Only files and folders can be in it."

# The Caddyfile goes first: new addresses then work as soon as the new pages give them out.
if ! cmp -s "$new/Caddyfile" "$caddyfile"; then
	(
		set -a
		. /etc/caddy/zerossl.env
		caddy validate --adapter caddyfile --config "$new/Caddyfile"
	) || fail "Caddy doesn't accept the new Caddyfile. Nothing was changed."
	cp "$caddyfile" "$caddyfile.old"
	install -m 644 "$new/Caddyfile" "$caddyfile"
	if ! systemctl reload caddy; then
		# Caddy goes on with what it had.
		cp "$caddyfile.old" "$caddyfile"
		fail "Caddy couldn't load the new Caddyfile. The old one is back, and the site wasn't changed."
	fi
	echo "The new Caddyfile is in use."
fi

rm -rf "$site.old"
mv -T "$site" "$site.old"
mv -T "$new/build" "$site"
echo "The new site is in place."
