<script lang="ts">
	import { SvelteMap } from 'svelte/reactivity';
	import Dialog from '../lib/Dialog.svelte';
	import Icon from '../lib/Icon.svelte';
	import Tell from '../lib/Tell.svelte';
	import { keep, recall } from '../lib/local.ts';
	import { message } from '../lib/message.ts';
	import type { AppProps } from '../lib/types.ts';
	import { LENGTH, MAX_AT_ONCE, mayName, sorted, type Op, type Order, type State } from './model.ts';
	import { AT_ONCE, addressOf, nameOf, playAll, videosIn, type Player } from './youtube.ts';

	let { store, room, me }: AppProps<State, Op> = $props();
	const all = $derived(store.view);
	const moderator = $derived(room.isModerator(me));
	const name = (user: string) => (user === me ? 'You' : room.name(user));

	let order = $state<Order>('liked');
	const songs = $derived(sorted(all.songs, order));
	// Which of the two apps someone uses is for them to say, on each device.
	let player = $state<Player>(recall('playlist player') === 'music' ? 'music' : 'youtube');
	function choose(value: Player) {
		player = value;
		keep('playlist player', value);
	}

	/* Adding: the links someone pastes, and the names YouTube gives, which they can change. */
	let adding = $state<{ text: string } | null>(null);
	let tell = $state(false);
	const names = new SvelteMap<string, string>();
	const asked = new SvelteMap<string, 'asking' | 'done'>();
	const found = $derived(videosIn(adding?.text ?? ''));
	const fresh = $derived(found.videos.filter((id) => !all.songs.some((song) => song.id === id)).slice(0, MAX_AT_ONCE));
	const already = $derived(found.videos.filter((id) => all.songs.some((song) => song.id === id)).length);
	const named = $derived(fresh.map((id) => ({ id, v: (names.get(id) ?? '').trim() })));
	const ready = $derived(named.length > 0 && named.every(({ v }) => v));
	$effect(() => {
		for (const id of fresh) {
			if (asked.has(id)) continue;
			asked.set(id, 'asking');
			nameOf(id).then((title) => {
				if (title && !names.get(id)) names.set(id, title);
				asked.set(id, 'done');
			});
		}
	});
	const told = $derived(!ready ? null : message(named.length === 1 ? `I've added “${named[0].v}” to ${all.title}.` : `I've added ${named.length} songs to ${all.title}.`));
	const add = () => ready && store.dispatch({ t: 'add', songs: named }, tell ? told : null);

	let editing = $state<{ id: string; v: string } | null>(null);
	let renaming = $state<{ v: string } | null>(null);
</script>

<div class="page">
	<header class="top">
		<h1>{all.title}</h1>
		{#if !store.readOnly && mayName(all, me, moderator)}<button class="icon" aria-label="Rename the playlist" title="Rename" onclick={() => (renaming = { v: all.title })}><Icon name="edit" /></button>{/if}
		{#if !store.readOnly && songs.length}<button class="btn {songs.length ? 'tonal' : 'filled'}" onclick={() => (adding = { text: '' })}><Icon name="add" /> Add</button>{/if}
	</header>

	{#if !songs.length}
		<div class="note">
			<div class="badge"><Icon name="queue_music" size={36} /></div>
			<h2>No songs yet</h2>
			<p>Paste links from YouTube or YouTube Music. Everyone can add songs and like them, and play them in the app they use.</p>
			{#if !store.readOnly}<button class="btn filled" onclick={() => (adding = { text: '' })}><Icon name="add" /> Add songs</button>{/if}
		</div>
	{:else}
		<a class="btn filled play" href={playAll(songs.map((song) => song.id))} target="_blank" rel="noopener noreferrer"><Icon name="play_arrow" /> {songs.length > AT_ONCE ? `Play the first ${AT_ONCE}` : 'Play all'} on YouTube</a>
		<div class="tools">
			<div class="seg" role="group" aria-label="Order">
				<button aria-pressed={order === 'liked'} onclick={() => (order = 'liked')}>Most liked</button>
				<button aria-pressed={order === 'added'} onclick={() => (order = 'added')}>As added</button>
			</div>
			<label class="small with">Open songs in<select class="field" value={player} onchange={(event) => choose(event.currentTarget.value === 'music' ? 'music' : 'youtube')}><option value="youtube">YouTube</option><option value="music">YouTube Music</option></select></label>
		</div>
		<ol class="list">
			{#each songs as song, i (song.id)}
				{@const on = song.up.includes(me)}
				<li>
					<a class="item" href={addressOf(song.id, player)} target="_blank" rel="noopener noreferrer">
						<span class="number small">{i + 1}</span>
						<span class="grow"><b>{song.v}</b><br /><span class="small">{name(song.by)}</span></span>
					</a>
					<button class="likes" aria-pressed={on} aria-label="Like {song.v}, {song.up.length} so far" disabled={store.readOnly} onclick={() => store.dispatch({ t: 'up', id: song.id, on: !on })}><Icon name="thumb_up" size={18} /> {song.up.length}</button>
					{#if !store.readOnly && (moderator || song.by === me)}<button class="icon" aria-label="Edit {song.v}" onclick={() => (editing = { id: song.id, v: song.v })}><Icon name="more_vert" /></button>{/if}
				</li>
			{/each}
		</ol>
	{/if}
</div>

{#if adding}
	<Dialog title="Add songs" action={fresh.length > 1 ? `Add ${fresh.length}` : 'Add'} disabled={!ready} onsubmit={add} onclose={() => (adding = null)}>
		<label class="stack">Links from YouTube or YouTube Music<textarea class="field" rows="3" placeholder="Paste one or more" bind:value={adding.text}></textarea></label>
		{#each fresh as id (id)}
			<label class="stack">Name<input class="field" maxlength={LENGTH.name} placeholder={asked.get(id) === 'asking' ? 'Asking YouTube…' : "YouTube didn't say. Type it here"} bind:value={() => names.get(id) ?? '', (v) => names.set(id, v)} /></label>
		{:else}
			{#if already}<p class="small">{already === 1 ? "That one's" : 'Those are'} on the list already.</p>
			{:else if found.lists}<p class="small">That's a link to a whole playlist, which doesn't say what's in it. Paste the songs' own links.</p>
			{:else if adding.text.trim()}<p class="small">There's no link to a YouTube video in that.</p>{/if}
		{/each}
		{#if told}<Tell {store} message={told} bind:on={tell} />{/if}
		<p class="small">Your browser asks YouTube for the names.</p>
	</Dialog>
{/if}
{#if editing}
	{@const { id } = editing}
	<Dialog title="Edit the song" action="Save" disabled={!editing.v.trim()} onsubmit={() => editing && store.dispatch({ t: 'edit', id, v: editing.v.trim() })} onclose={() => (editing = null)}>
		<label class="stack">Name<input class="field" maxlength={LENGTH.name} bind:value={editing.v} /></label>
		{#snippet extra(close)}<button type="button" class="btn text out" onclick={() => { store.dispatch({ t: 'del', id }); close(); }}><Icon name="delete" /> Remove</button>{/snippet}
	</Dialog>
{/if}
{#if renaming}
	<Dialog title="Rename the playlist" action="Save" disabled={!renaming.v.trim()} onsubmit={() => renaming && store.dispatch({ t: 'name', v: renaming.v.trim() })} onclose={() => (renaming = null)}>
		<label class="stack">Name<input class="field" maxlength={LENGTH.title} bind:value={renaming.v} /></label>
	</Dialog>
{/if}

<style>
	.play {
		min-height: 3.25rem;
	}
	.tools {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 0.75rem;
	}
	.with {
		display: flex;
		align-items: center;
		gap: 0.75rem;
	}
	.with .field {
		width: auto;
		min-height: 2.75rem;
		padding-block: 0.375rem;
		color: var(--on-surface);
	}
	li {
		display: flex;
		align-items: center;
		padding-inline-end: 0.5rem;
	}
	.item {
		flex: 1;
		min-width: 0;
		color: inherit;
		text-decoration: none;
	}
	.item:hover b {
		text-decoration: underline;
	}
	.number {
		min-width: 1.25rem;
		text-align: center;
		font-variant-numeric: tabular-nums;
	}
	.likes {
		display: inline-flex;
		align-items: center;
		gap: 0.375rem;
		flex: none;
		min-height: 2.5rem;
		padding: 0 0.75rem;
		border-radius: 999px;
		color: var(--on-surface-variant);
		font-weight: 700;
		font-variant-numeric: tabular-nums;
	}
	.likes:hover:not(:disabled) {
		background: color-mix(in srgb, transparent, currentColor 10%);
	}
	.likes[aria-pressed='true'] {
		background: var(--secondary-container);
		color: var(--on-secondary-container);
	}
	textarea {
		resize: vertical;
	}
	.out {
		--ink: var(--error);
	}
</style>
