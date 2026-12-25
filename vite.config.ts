import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';
import { widgets } from './widgets/serve.ts';

// Every page is prerendered to plain HTML (build/), served as files by Caddy.
export default defineConfig({
	plugins: [
		widgets(),
		sveltekit({
			adapter: adapter(),
			// Absolute asset paths, so the 404 page keeps its styles at any depth.
			paths: { relative: false }
		})
	]
});
