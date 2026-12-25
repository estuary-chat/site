import './app.css';
import { mount, type Component } from 'svelte';
import type { DemoScript } from './demo.ts';
import { connect, readAddress, typeOf } from './host.ts';
import { COLORS, applyTheme } from './theme.ts';
import type { AppProps, Model } from './types.ts';
import Setup from './Setup.svelte';
import Shell from './Shell.svelte';

/** A widget (main.ts in its folder). `demo` is its pretend room (demo.ts there). */
interface Widget<State, Op extends object> {
	name: string;
	title: string;
	model: Model<State>;
	App: Component<AppProps<State, Op>>;
	demo: () => Promise<{ default: DemoScript<State, Op> }>;
}

/**
 * Starts a widget: in a Matrix client; opened on its own, the page saying how to add it; or, with
 * `?try`, in a pretend room.
 */
export function boot<State, Op extends object>({ name, title, model, App, demo }: Widget<State, Op>) {
	const target = document.getElementById('app')!;
	const { widgetId, parentUrl, user, theme, colors } = readAddress();
	applyTheme(document.documentElement, { theme, colors });
	const type = typeOf(name);
	const inClient = !!widgetId && !!parentUrl && window.parent !== window;
	if (inClient && user) {
		const connecting = connect({ type, widgetId, parentUrl, user }).then((host) => {
			// Changed while open.
			host.onTheme(({ name, [COLORS]: colors }) => {
				if (typeof name === 'string') applyTheme(document.documentElement, { theme: name, colors: typeof colors === 'string' ? colors : null });
			});
			return host;
		});
		mount(Shell<State, Op>, { target, props: { connecting, model, type, App } });
	} else if (!inClient && new URLSearchParams(location.search).has('try')) tryOut();
	else mount(Setup, { target, props: { name, title, inClient } });

	async function tryOut() {
		const [{ demoHost }, { default: Trying }, { default: script }] = await Promise.all([import('./demo.ts'), import('./Trying.svelte'), demo()]);
		const host = demoHost(script, model, type);
		mount(Shell<State, Op>, { target, props: { connecting: Promise.resolve(host), model, type, App, over: { Trying, host, note: script.note } } });
	}
}
