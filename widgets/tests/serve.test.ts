import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { createServer } from 'vite';
import { GROUPS, addressFor } from '../catalog.ts';
import icons from '../src/lib/icons.ts';

test('npm run dev: every address the library gives out answers', async () => {
	// Its own, so that a server you have running keeps what it has in node_modules/.vite.
	const cacheDir = await mkdtemp(join(tmpdir(), 'estuary-site-'));
	const server = await createServer({ cacheDir, logLevel: 'error', server: { port: 18390, host: '127.0.0.1' } });
	try {
		await server.listen();
		const at = `http://127.0.0.1:${server.config.server.port}`;
		const library = await (await fetch(`${at}/widgets`)).text();
		for (const { name, title } of GROUPS.flatMap((group) => group.widgets)) {
			assert.ok(library.includes(`href="/widgets/${name}?try"`), `${name}: in the library`);
			for (const path of [`/widgets/${name}?try`, `/widgets/${name}`, `/widget/${name}`]) {
				const response = await fetch(at + path);
				const page = await response.text();
				assert.equal(response.status, 200, path);
				assert.ok(page.includes(`<title>${title} · Estuary</title>`), path);
				const script = /src="([^"]*\/main\.ts)"/.exec(page)?.[1];
				assert.ok(script, `${path}: its script`);
				assert.match((await fetch(at + script)).headers.get('content-type') ?? '', /javascript/, script);
			}
		}
		// What installed apps read: these names and values have to stay.
		const list = await fetch(`${at}/widgets.json`);
		assert.match(list.headers.get('content-type') ?? '', /^application\/json/);
		const site = 'https://estuary.devs.surf';
		assert.deepEqual(await list.json(), {
			groups: GROUPS.map(({ title, widgets }) => ({
				title,
				widgets: widgets.map(({ name, title, about, players, icon }) => ({ name, title, about, ...(players && { players }), icon: icons[icon], address: addressFor(name, site), page: `${site}/widgets/${name}?try` }))
			}))
		});
		assert.equal((await fetch(`${at}/widgets/nothing`)).status, 404);
		const old = await fetch(`${at}/widget`, { redirect: 'manual' });
		assert.deepEqual([old.status, old.headers.get('location')], [308, '/widgets']);
	} finally {
		await server.close();
		await rm(cacheDir, { recursive: true, force: true, maxRetries: 5 });
	}
});
