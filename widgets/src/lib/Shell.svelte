<script lang="ts" generics="State, Op extends object">
	import type { Component, ComponentProps } from 'svelte';
	import { Room } from './room.svelte.ts';
	import { Store } from './store.svelte.ts';
	import Icon from './Icon.svelte';
	import type Trying from './Trying.svelte';
	import type { IconName } from './icons.ts';
	import type { AppProps, Host, Model } from './types.ts';

	interface Props {
		connecting: Promise<Host>;
		model: Model<State>;
		type: string;
		App: Component<AppProps<State, Op>>;
		/** When it's being tried out. */
		over?: ComponentProps<typeof Trying> & { Trying: typeof Trying };
	}
	let { connecting, model, type, App, over }: Props = $props();
	let store = $state.raw<Store<State, Op> | null>(null);
	let room = $state.raw<Room | null>(null);
	let broken = $state(false);

	// svelte-ignore state_referenced_locally
	connecting
		.then(async (host) => {
			room = new Room(host, type);
			await room.load();
			store = new Store<State, Op>(host, room, model, type);
			await store.load();
		})
		.catch((error) => {
			console.error('Starting failed', error);
			broken = true;
		});

	const notes: Record<'waiting' | 'locked' | 'failed', [icon: IconName, title: string, text: string]> = {
		waiting: ['hourglass_empty', 'Not set up yet', 'A room moderator needs to open this once. Then it works for everyone.'],
		locked: ['lock', 'From before you joined', "You can't read what was saved before you joined. It appears here once a moderator opens this."],
		failed: ['error', "Couldn't load", 'Check your connection and try again.']
	};
	const status = $derived(broken ? 'failed' : (store?.status ?? 'loading'));
	const refresh = () => document.visibilityState === 'visible' && store?.refresh();
</script>

<svelte:document onvisibilitychange={refresh} />
<svelte:window ononline={refresh} />

<div class="widget">
	{#if over}<over.Trying host={over.host} note={over.note} />{/if}
	{#if status === 'ready' && store && room}
		{#if store.readOnly}
			<p class="banner"><Icon name="visibility" /> You can look, but not change anything in this room.</p>
		{/if}
		<App {store} {room} me={store.me} />
		{#if store.failed.length || store.unsent.length}
			<div class="snackbar" role="alert">
				<span>Couldn't {store.failed.length ? 'save your change' : 'send your message'}</span>
				<button onclick={() => store?.retry()}>Try again</button>
				<button class="icon" aria-label="Dismiss" onclick={() => store?.dismissFailed()}><Icon name="close" /></button>
			</div>
		{/if}
	{:else if status === 'loading' || status === 'ready'}
		<div class="note" role="status" aria-label="Loading"><div class="spinner"></div></div>
	{:else}
		{@const [icon, title, text] = notes[status]}
		<div class="note">
			<div class="badge"><Icon name={icon} size={32} /></div>
			<h1>{title}</h1>
			<p>{text}</p>
			{#if status === 'failed'}
				<button class="btn filled" onclick={() => (broken ? location.reload() : store?.load())}>Try again</button>
			{/if}
		</div>
	{/if}
</div>
