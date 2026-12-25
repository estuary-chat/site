import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { extname, resolve } from 'node:path';
import { createServer, type Connect, type Plugin, type ViteDevServer } from 'vite';

/*
 * The widgets in `npm run dev` and `npm run preview`, at the addresses they have on the site. There
 * deploy/Caddyfile maps the addresses to the files; here this does.
 */
const root = resolve(import.meta.dirname, '..');
/** Where the widgets' own dev server is, inside the site's. */
const BASE = '/_widgets/';
const TYPES: Partial<Record<string, string>> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.ttf': 'font/ttf' };

/** Answers for the widgets with `serve`, given the page's name; the rest goes on to the site. */
const addresses =
	(folder: string, serve: (name: string, ...rest: Parameters<Connect.NextHandleFunction>) => void): Connect.NextHandleFunction =>
	(request, response, next) => {
		const { pathname } = new URL(request.url ?? '/', 'http://localhost');
		if (/^\/widget\/?$/.test(pathname)) {
			response.writeHead(308, { location: '/widgets' }).end();
			return;
		}
		const name = /^\/widgets?\/([a-z0-9]+)$/.exec(pathname)?.[1];
		if (name && existsSync(resolve(root, folder, `${name}.html`))) serve(name, request, response, next);
		else next();
	};

export function widgets(): Plugin {
	let server: ViteDevServer | undefined;
	return {
		name: 'estuary-widgets',
		apply: 'serve',
		async configureServer(site) {
			server = await createServer({
				configFile: resolve(root, 'vite.widgets.config.ts'),
				base: BASE,
				// Not the site's own: each would throw away what the other keeps there.
				cacheDir: resolve(site.config.cacheDir, 'widgets'),
				appType: 'mpa',
				server: { middlewareMode: true, ws: site.httpServer ? { server: site.httpServer } : false }
			});
			const { middlewares } = server;
			site.middlewares.use(
				addresses('widgets/widget', (name, request, response, next) => {
					request.url = `${BASE}widget/${name}.html${new URL(request.url ?? '/', 'http://localhost').search}`;
					middlewares(request, response, next);
				})
			);
			site.middlewares.use((request, response, next) => {
				if (request.url?.startsWith(BASE)) middlewares(request, response, next);
				else next();
			});
		},
		// Also when the site's server starts again, as it does when its configuration changes.
		async closeServer() {
			await server?.close();
		},
		configurePreviewServer(site) {
			const send = (file: string, ...[, response, next]: Parameters<Connect.NextHandleFunction>) => {
				readFile(resolve(root, 'build/widget', file)).then((body) => {
					response.setHeader('content-type', TYPES[extname(file)] ?? 'application/octet-stream');
					response.end(body);
				}, () => next());
			};
			site.middlewares.use(addresses('build/widget', (name, ...rest) => send(`${name}.html`, ...rest)));
			site.middlewares.use((request, response, next) => {
				const file = /^\/widget\/(assets\/[\w.-]+)$/.exec(request.url ?? '')?.[1];
				if (file) send(file, request, response, next);
				else next();
			});
		}
	};
}
