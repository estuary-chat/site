<script lang="ts">
	import Avatar from '../lib/Avatar.svelte';
	import Dialog from '../lib/Dialog.svelte';
	import Icon from '../lib/Icon.svelte';
	import Tell from '../lib/Tell.svelte';
	import { message } from '../lib/message.ts';
	import { newId } from '../lib/check.ts';
	import type { AppProps } from '../lib/types.ts';
	import { orderAt, type Item, type Op, type State } from './model.ts';

	let { store, room, me }: AppProps<State, Op> = $props();
	const items = $derived(store.view.items);
	const open = $derived(items.filter((item) => !item.done));
	const done = $derived(items.filter((item) => item.done));

	let adding = $state('');
	let editing = $state<Item | null>(null);
	let titling = $state<string | null>(null);
	let clearing = $state(false);
	let showDone = $state(true);

	function add(event: SubmitEvent) {
		event.preventDefault();
		if (!adding.trim()) return;
		store.dispatch({ t: 'add', id: newId(), v: adding.trim() });
		adding = '';
	}

	/* Given to someone: the chat can hear about it, and the person gets notified. */
	let tell = $state(false);
	const told = $derived.by(() => {
		if (!editing) return null;
		const { id, who } = editing;
		const v = editing.v.trim();
		if (!who || !v || who === items.find((item) => item.id === id)?.who) return null;
		const what = `“${v}” (${store.view.title})`;
		return who === me ? message(`I'll do this one: ${what}.`) : message(room.tag(who), `, this one's yours: ${what}.`);
	});

	/* Moving: by its handle, or the arrow keys on it. */
	let drag = $state.raw<{ id: string; to: number } | null>(null);
	let list = $state<HTMLElement>();
	const shown = $derived.by(() => {
		if (!drag) return open;
		const { id, to } = drag;
		const others = open.filter((item) => item.id !== id);
		const item = open.find((other) => other.id === id);
		return item ? others.toSpliced(to, 0, item) : open;
	});
	function move(id: string, to: number) {
		const others = open.filter((item) => item.id !== id);
		const from = open.findIndex((item) => item.id === id);
		if (to === from || to < 0 || to > others.length) return;
		store.dispatch({ t: 'move', id, o: orderAt(others, to) });
	}
	function dragMove(event: PointerEvent) {
		if (!drag || !list) return;
		const { id } = drag;
		const others = [...list.children].filter((row) => row instanceof HTMLElement && row.dataset.id !== id);
		const to = others.filter((row) => {
			const box = row.getBoundingClientRect();
			return event.clientY > box.top + box.height / 2;
		}).length;
		if (to !== drag.to) drag = { ...drag, to };
	}
	function dragEnd() {
		if (drag) move(drag.id, drag.to);
		drag = null;
	}
</script>

{#snippet row(item: Item)}
	<li class="entry" class:dragged={drag?.id === item.id} data-id={item.id}>
		<label class="tick">
			<input type="checkbox" checked={!!item.done} disabled={store.readOnly} onchange={(event) => store.dispatch({ t: 'done', id: item.id, v: event.currentTarget.checked })} />
			<span class="visually-hidden">{item.v}</span>
			<span class="box"><Icon name="check" size={18} /></span>
		</label>
		<button class="words" disabled={store.readOnly} onclick={() => (editing = { ...item })}>
			<span class:done={item.done}>{item.v}</span>
			{#if item.done}<span class="small">{item.done === me ? 'You' : room.name(item.done)}</span>{/if}
		</button>
		{#if item.who}<Avatar {room} user={item.who} size={28} />{/if}
		{#if !item.done && !store.readOnly}
			<button
				class="icon handle"
				aria-label="Move {item.v} (arrow up or down)"
				onpointerdown={(event) => {
					event.currentTarget.setPointerCapture(event.pointerId);
					drag = { id: item.id, to: open.findIndex((other) => other.id === item.id) };
				}}
				onpointermove={dragMove}
				onpointerup={dragEnd}
				onpointercancel={() => (drag = null)}
				onkeydown={(event) => {
					const step = event.key === 'ArrowUp' ? -1 : event.key === 'ArrowDown' ? 1 : 0;
					if (!step) return;
					event.preventDefault();
					move(item.id, open.findIndex((other) => other.id === item.id) + step);
				}}><Icon name="drag_indicator" size={22} /></button>
		{/if}
	</li>
{/snippet}

<div class="page">
	<header class="top">
		<h1>{store.view.title}</h1>
		{#if !store.readOnly}<button class="icon" aria-label="Rename the list" onclick={() => (titling = store.view.title)}><Icon name="edit" /></button>{/if}
	</header>
	{#if items.length}
		<div class="progress" role="progressbar" aria-valuemin="0" aria-valuemax={items.length} aria-valuenow={done.length} aria-label="Done">
			<span class="bar"><span class="fill" style:width="{(done.length / items.length) * 100}%"></span></span>
			<span class="small">{done.length} of {items.length}</span>
		</div>
	{/if}
	{#if !store.readOnly}
		<form class="add" onsubmit={add}>
			<input class="field" placeholder="Add an item" aria-label="Add an item" maxlength="300" enterkeyhint="done" bind:value={adding} />
			<button class="btn filled" aria-label="Add" disabled={!adding.trim()}><Icon name="add" size={24} /></button>
		</form>
	{/if}
	{#if shown.length}
		<ul class="list" bind:this={list}>{#each shown as item (item.id)}{@render row(item)}{/each}</ul>
	{:else}
		<div class="note">
			<div class="badge"><Icon name="checklist" size={36} /></div>
			<h2>{done.length ? 'All done' : 'Nothing here yet'}</h2>
			<p>{done.length ? 'Everything on the list is ticked off.' : 'Add things to do, buy or bring. Everyone in the room can tick them off.'}</p>
		</div>
	{/if}
	{#if done.length}
		<div class="top">
			<button class="btn text" aria-expanded={showDone} onclick={() => (showDone = !showDone)}>
				<span class="arrow" class:closed={!showDone}><Icon name="keyboard_arrow_down" /></span> Done ({done.length})
			</button>
			<span class="gap"></span>
			{#if !store.readOnly}<button class="btn text" onclick={() => (clearing = true)}>Clear done</button>{/if}
		</div>
		{#if showDone}<ul class="list">{#each done as item (item.id)}{@render row(item)}{/each}</ul>{/if}
	{/if}
</div>

{#if editing}
	{@const { id, by } = editing}
	<Dialog
		title="Edit item"
		action="Save"
		disabled={!editing.v.trim()}
		onsubmit={() => editing && store.dispatch({ t: 'edit', id, v: editing.v.trim(), who: editing.who }, tell ? told : null)}
		onclose={() => (editing = null)}
	>
		<label class="stack">Item<input class="field" maxlength="300" bind:value={editing.v} /></label>
		<label class="stack">
			Who does it
			<select class="field" bind:value={editing.who}>
				<option value={null}>Anyone</option>
				{#each new Set([me, editing.who, ...room.joined].filter((user) => user !== null)) as user (user)}<option value={user}>{user === me ? 'You' : room.name(user)}</option>{/each}
			</select>
		</label>
		{#if told}<Tell {store} message={told} bind:on={tell} />{/if}
		<p class="small">Added by {by === me ? 'you' : room.name(by)}</p>
		{#snippet extra(close)}
			<button type="button" class="btn text delete" onclick={() => { store.dispatch({ t: 'del', id }); close(); }}><Icon name="delete" /> Delete</button>
		{/snippet}
	</Dialog>
{/if}
{#if titling !== null}
	<Dialog title="Rename the list" action="Save" disabled={!titling.trim()} onsubmit={() => titling && store.dispatch({ t: 'title', v: titling.trim() })} onclose={() => (titling = null)}>
		<input class="field" aria-label="Name" maxlength="80" bind:value={titling} />
	</Dialog>
{/if}
{#if clearing}
	<Dialog title="Clear what's done?" action="Clear" danger onsubmit={() => store.dispatch({ t: 'clear' })} onclose={() => (clearing = false)}>
		<p>{done.length === 1 ? 'One item goes' : `${done.length} items go`} from the list, for everyone.</p>
	</Dialog>
{/if}

<style>
	.progress {
		display: flex;
		align-items: center;
		gap: 0.75rem;
	}
	.bar {
		flex: 1;
		height: 0.75rem;
		border-radius: 999px;
		background: var(--surface-container-highest);
		overflow: hidden;
	}
	.fill {
		display: block;
		height: 100%;
		border-radius: 999px;
		background: var(--primary);
		transition: width 0.4s cubic-bezier(0.2, 0.9, 0.3, 1);
	}
	.add {
		display: flex;
		gap: 0.5rem;
	}
	.add .btn {
		width: 3rem;
		min-height: 3rem;
		padding: 0;
		border-radius: var(--radius-m);
	}
	.entry {
		display: flex;
		align-items: center;
		gap: 0.25rem;
		min-height: 3.5rem;
		padding-inline: 0.25rem;
	}
	/* Without its handle: done, or in a room where you can only look. */
	.entry > :global(.avatar:last-child) {
		margin-inline-end: 0.75rem;
	}
	.entry.dragged {
		background: var(--secondary-container);
		color: var(--on-secondary-container);
	}
	.tick {
		display: grid;
		place-items: center;
		width: 3rem;
		height: 3rem;
		cursor: pointer;
	}
	.tick input {
		position: absolute;
		opacity: 0;
	}
	.box {
		display: grid;
		place-items: center;
		width: 1.5rem;
		height: 1.5rem;
		border: 2px solid var(--outline);
		border-radius: 8px;
		color: transparent;
		transition: 0.2s;
	}
	input:checked ~ .box {
		border-color: var(--primary);
		background: var(--primary);
		color: var(--on-primary);
	}
	input:focus-visible ~ .box {
		outline: 3px solid var(--primary);
		outline-offset: 2px;
	}
	.words {
		display: flex;
		flex-direction: column;
		flex: 1;
		min-width: 0;
		align-self: stretch;
		justify-content: center;
		padding: 0.5rem 0.25rem;
		text-align: start;
		overflow-wrap: anywhere;
	}
	.done {
		color: var(--on-surface-variant);
		text-decoration: line-through;
	}
	.handle {
		touch-action: none;
		cursor: grab;
	}
	.gap {
		flex: 1;
	}
	.arrow {
		display: grid;
		transition: rotate 0.2s;
	}
	.arrow.closed {
		rotate: -90deg;
	}
	:global(.widget) .btn.delete {
		--ink: var(--error);
	}
</style>
