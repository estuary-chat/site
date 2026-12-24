<script>
	import { Room } from './room.svelte.js';
	import { Store } from './store.svelte.js';
	import Icon from './Icon.svelte';

	let { connecting, model, App } = $props();
	let store = $state.raw(null);
	let room = $state.raw(null);
	let broken = $state(false);

	// svelte-ignore state_referenced_locally
	connecting
		.then(async (host) => {
			room = new Room(host, model.type);
			await room.load();
			store = new Store(host, room, model);
			await store.load();
		})
		.catch((error) => {
			console.error('Starting failed', error);
			broken = true;
		});

	const notes = {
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
	{#if status === 'ready'}
		{#if store.readOnly}
			<p class="banner"><Icon name="visibility" /> You can look, but not change anything in this room.</p>
		{/if}
		<App {store} {room} me={store.me} />
		{#if store.failed.length}
			<div class="snackbar" role="alert">
				<span>Couldn't save your change</span>
				<button onclick={() => store.retry()}>Try again</button>
				<button class="icon" aria-label="Dismiss" onclick={() => store.dismissFailed()}><Icon name="close" /></button>
			</div>
		{/if}
	{:else if status === 'loading'}
		<div class="note" role="status" aria-label="Loading"><div class="spinner"></div></div>
	{:else}
		{@const [icon, title, text] = notes[status]}
		<div class="note">
			<div class="badge"><Icon name={icon} size={32} /></div>
			<h1>{title}</h1>
			<p>{text}</p>
			{#if status === 'failed'}
				<button class="btn filled" onclick={() => (broken ? location.reload() : store.load())}>Try again</button>
			{/if}
		</div>
	{/if}
</div>
