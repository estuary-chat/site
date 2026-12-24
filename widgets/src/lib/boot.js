import './app.css';
import { mount } from 'svelte';
import { connect, readAddress, typeOf } from './host.js';
import { applyTheme } from './theme.js';
import Setup from './Setup.svelte';
import Shell from './Shell.svelte';

/** Starts a widget: in a Matrix client, or, opened on its own, the page saying how to add it. */
export function boot({ name, title, model, App }) {
	const target = document.getElementById('app');
	const address = readAddress();
	applyTheme(document.documentElement, address);
	const inClient = address.widgetId && address.parentUrl && window.parent !== window;
	if (!inClient || !address.user) {
		mount(Setup, { target, props: { name, title, inClient } });
		return;
	}
	const connecting = connect({ name, ...address }).then((host) => {
		// Changed while open: only light or dark is known then.
		host.onTheme((data) => data?.name && applyTheme(document.documentElement, { theme: data.name }));
		return host;
	});
	mount(Shell, { target, props: { connecting, model: { ...model, type: typeOf(name) }, App } });
}
