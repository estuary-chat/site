# Matrix push gateway

Estuary's Matrix accounts can be woken by push instead of an always-on connection. The homeserver
calls a push gateway with a new message's room and event ids only (Estuary registers its pushers
as `event_id_only`); the gateway asks Firebase to wake the phone, which then fetches the message
from the homeserver itself. UnifiedPush users don't come here: their distributor (ntfy and
others) has its own Matrix gateway.

The gateway is [Sygnal](https://github.com/element-hq/sygnal) (AGPL-3.0) from its `main` branch at
commit `2d08b11d55bdc62bc1b62cd6300146dec92b482b` (2026-12-11, after v0.17.0), run unmodified,
on the site's machine behind Caddy at `https://estuary.devs.surf/_matrix/push/v1/notify`. It
stores nothing and logs only warnings (no access lines, no ids, no addresses).

## Set up (once)

1. In the Firebase console: Project settings › Service accounts › Generate new private key. Keep
   the JSON file off the repository and out of chat.
2. On the machine (`ssh ubuntu@estuary.devs.surf`):

   ```sh
   sudo apt install python3-venv
   sudo useradd --system --no-create-home --shell /usr/sbin/nologin estuary-push
   sudo python3 -m venv /opt/estuary-push
   sudo /opt/estuary-push/bin/pip install https://github.com/element-hq/sygnal/archive/2d08b11d55bdc62bc1b62cd6300146dec92b482b.tar.gz
   sudo mkdir -p /etc/estuary-push
   ```

3. Copy `sygnal.yaml` to `/etc/estuary-push/sygnal.yaml` with `FIREBASE_PROJECT_ID` replaced (the
   `project_id` in the app repository's `app/google-services.json`,
   [estuary-chat/android](https://github.com/estuary-chat/android)), and the service-account key to
   `/etc/estuary-push/service-account.json`. Then:

   ```sh
   sudo chown -R root:estuary-push /etc/estuary-push
   sudo chmod 750 /etc/estuary-push && sudo chmod 640 /etc/estuary-push/*
   ```

4. Copy `run-sygnal.py` to `/opt/estuary-push/` (it starts Sygnal with one event loop for its two
   Twisted reactors; without it, on Python 3.14 with Twisted 25+, pushes to Firebase hang; see
   the file), and `estuary-push.service` to `/etc/systemd/system/`, then
   `sudo systemctl daemon-reload && sudo systemctl enable --now estuary-push`.
5. Copy `../Caddyfile` to `/etc/caddy/Caddyfile`, then
   `sudo caddy validate --config /etc/caddy/Caddyfile && sudo systemctl reload caddy`.

Check that Firebase is reached: a made-up device token must come back rejected by Firebase within a
second (Sygnal answers 502, and logs "The registration token is not a valid FCM registration
token"); a hang means the event loops are apart again (see `run-sygnal.py`):

```sh
curl -s -w '%{http_code}
' -X POST https://estuary.devs.surf/_matrix/push/v1/notify -H 'Content-Type: application/json'   -d '{"notification":{"event_id":"$t","room_id":"!t:example.org","devices":[{"app_id":"chat.estuary","pushkey":"x","pushkey_ts":1,"data":{}}]}}'
```

## Upgrade

Install the new commit's (or tag's) tarball into the same virtualenv, then
`sudo systemctl restart estuary-push`, and run the check above. Validating the Caddyfile by hand
needs the ZeroSSL settings: `sudo sh -c 'set -a; . /etc/caddy/zerossl.env; caddy validate --config /etc/caddy/Caddyfile'`.
