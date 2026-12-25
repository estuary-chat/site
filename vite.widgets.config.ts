import { svelte } from '@sveltejs/vite-plugin-svelte';
import { readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig } from 'vite';

// The room widgets: each widgets/widget/<name>.html becomes build/widget/<name>.html, with its
// hashed scripts, styles and font in build/widget/assets/. Runs after the site's own build and
// adds to it. `npm run dev` serves them with this too (widgets/serve.ts).
const root = resolve(import.meta.dirname, 'widgets');
const pages = readdirSync(resolve(root, 'widget')).filter((file) => file.endsWith('.html'));

export default defineConfig({
	root,
	publicDir: false,
	// The font and the packages are outside `root`.
	server: { fs: { allow: [import.meta.dirname] } },
	plugins: [svelte({ configFile: false })],
	build: {
		outDir: resolve(import.meta.dirname, 'build'),
		emptyOutDir: false,
		assetsDir: 'widget/assets',
		// Files only: the Content-Security-Policy allows no data: addresses for scripts or fonts.
		assetsInlineLimit: 0,
		modulePreload: { polyfill: false },
		rolldownOptions: { input: pages.map((file) => resolve(root, 'widget', file)) }
	}
});
