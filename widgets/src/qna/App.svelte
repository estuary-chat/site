<script lang="ts">
	import Avatar from '../lib/Avatar.svelte';
	import Dialog from '../lib/Dialog.svelte';
	import Icon from '../lib/Icon.svelte';
	import Tell from '../lib/Tell.svelte';
	import Text from '../lib/Text.svelte';
	import { newId } from '../lib/check.ts';
	import { message } from '../lib/message.ts';
	import type { AppProps } from '../lib/types.ts';
	import { LENGTH, MAX_CATEGORIES, MAX_HELPERS, answersOf, isFull, runs, sees, shown, waiting, type Answer, type Op, type Order, type Right, type Settings, type State } from './model.ts';

	let { store, room, me }: AppProps<State, Op> = $props();
	const all = $derived(store.view);
	const admin = $derived(!store.readOnly && room.isModerator(me));
	const team = $derived(!store.readOnly && runs(all, me, admin));
	const may = (right: Right) => !store.readOnly && (team || right !== 'team');
	const name = (user: string) => (user === me ? 'You' : room.name(user));
	const role = (user: string) => (room.isModerator(user) ? 'Admin' : all.helpers.includes(user) ? 'Helper' : '');
	const category = (id: string | null) => all.cats.find((cat) => cat.id === id)?.name;
	const day = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' });

	let openId = $state<string | null>(null);
	const question = $derived(all.list.find((other) => other.id === openId && sees(other, me, team)));
	let cat = $state<string | null>(null);
	let order = $state<Order>('top');
	let find = $state('');
	const list = $derived(shown(all, me, team, { cat: category(cat) ? cat : null, order, find }));

	/* What has to be approved, for those who may. */
	const pending = $derived(waiting(all));
	let approving = $state(false);
	const undecided = $derived(all.list.flatMap((question) => [...(question.ok ? [] : [{ question, answer: null }]), ...question.answers.filter((answer) => !answer.ok).map((answer) => ({ question, answer }))]));

	/* Asking, or changing what one asked. */
	let asking = $state<{ id: string | null; v: string; more: string; cat: string | null } | null>(null);
	let tell = $state(false);
	const asked = $derived.by(() => {
		if (!asking || asking.id || !asking.v.trim()) return null;
		return team || all.ask === 'all' ? message(`I have a question: ${asking.v.trim()}\nAnswer it in ${all.title}, in the widget here.`) : message(`I've asked something in ${all.title}. An admin can approve it in the widget here.`);
	});
	const likely = $derived(asking && !asking.id && asking.v.trim().length > 3 ? shown(all, me, team, { find: asking.v }).slice(0, 3) : []);
	function ask() {
		if (!asking) return;
		const [v, more] = [asking.v.trim(), asking.more.trim()];
		if (asking.id) store.dispatch({ t: 'edit', id: asking.id, v, more, cat: asking.cat });
		else store.dispatch({ t: 'ask', id: newId(), v, more, cat: asking.cat }, tell ? asked : null);
	}

	/* Answering. */
	let reply = $state('');
	let tellAsker = $state(false);
	const short = (text: string, most = 200) => (text.length > most ? `${text.slice(0, most - 1).trimEnd()}…` : text);
	const replied = $derived.by(() => {
		if (!question || question.by === me || !reply.trim() || !(team || all.answer === 'all')) return null;
		return message(room.tag(question.by), `, about “${question.v}”: ${short(reply.trim())}`);
	});
	function answer(event: SubmitEvent) {
		event.preventDefault();
		if (!question || !reply.trim()) return;
		store.dispatch({ t: 'answer', id: question.id, a: newId(), v: reply.trim() }, tellAsker ? replied : null);
		reply = '';
	}
	let editing = $state<{ id: string; a: string; v: string } | null>(null);
	let deleting = $state<{ id: string; a?: string; what: string } | null>(null);

	let settings = $state<Settings | null>(null);
	let newCat = $state('');
	const names = $derived(settings?.cats.map((cat) => cat.name.trim()) ?? []);
	function addCat() {
		const name = newCat.trim();
		if (!settings || !name || settings.cats.length >= MAX_CATEGORIES) return;
		settings.cats.push({ id: newId(), name });
		newCat = '';
	}
	function save() {
		addCat();
		if (settings) store.dispatch({ t: 'set', ...$state.snapshot(settings), title: settings.title.trim(), about: settings.about.trim(), cats: settings.cats.map(({ id, name }) => ({ id, name: name.trim() })) });
	}
	const RIGHTS: [Right, string][] = [['all', 'Everyone'], ['check', 'Approved'], ['team', 'Admins']];
	const RIGHTS_TOLD: Record<Right, string> = { all: 'It shows at once.', check: 'Everyone can write, and it shows once an admin or helper approves it.', team: 'Only admins, and the helpers below.' };
</script>

{#snippet votes(entry: Answer, target: { id: string; a?: string })}
	{@const on = entry.up.includes(me)}
	{#if entry.ok}
		<button class="votes" aria-pressed={on} disabled={store.readOnly || entry.by === me} aria-label="Helpful, {entry.up.length} so far" onclick={() => store.dispatch({ t: 'up', ...target, on: !on })}><Icon name="thumb_up" size={18} /> {entry.up.length}</button>
	{/if}
{/snippet}

{#snippet byline(entry: Answer)}
	<span class="small byline"><Avatar {room} user={entry.by} size={20} /> {name(entry.by)}{#if role(entry.by)}<span class="role">{role(entry.by)}</span>{/if} · {day.format(entry.ts)}</span>
{/snippet}

{#snippet approval(entry: Answer, target: { id: string; a?: string })}
	{#if !entry.ok}
		<div class="chips">
			<span class="chip waits"><Icon name="hourglass_empty" size={16} /> Waiting for approval</span>
			{#if team}
				<button class="btn tonal small-btn" onclick={() => store.dispatch({ t: 'ok', ...target })}><Icon name="check" size={18} /> Approve</button>
				{#if entry.by !== me}<button class="btn text small-btn" onclick={() => (deleting = { ...target, what: entry.v })}>Decline</button>{/if}
			{/if}
		</div>
	{/if}
{/snippet}

<div class="page">
	{#if question}
		{@const target = { id: question.id }}
		{@const mine = question.by === me && !store.readOnly}
		<header class="top">
			<button class="icon" aria-label="All questions" onclick={() => { openId = null; reply = ''; }}><Icon name="arrow_back" size={24} /></button>
			<span class="heading small">{category(question.cat) ?? all.title}</span>
			{#if team}<button class="icon" class:on={question.pin} aria-pressed={question.pin} aria-label="Keep at the top" title="Keep at the top" onclick={() => store.dispatch({ t: 'pin', ...target, on: !question.pin })}><Icon name="keep" /></button>{/if}
			{#if mine && may(all.ask)}<button class="icon" aria-label="Edit the question" onclick={() => (asking = { id: question.id, v: question.v, more: question.more, cat: question.cat })}><Icon name="edit" /></button>{/if}
			{#if mine || team}<button class="icon" aria-label="Delete the question" onclick={() => (deleting = { ...target, what: question.v })}><Icon name="delete" /></button>{/if}
		</header>
		<article class="question">
			<h1><Text text={question.v} /></h1>
			{#if question.more}<p><Text text={question.more} /></p>{/if}
			<div class="foot">{@render byline(question)}{@render votes(question, target)}</div>
			{@render approval(question, target)}
			{#if team && !mine && all.cats.length}
				<label class="small move">Category
					<select class="field" value={question.cat ?? ''} onchange={(event) => store.dispatch({ t: 'cat', ...target, cat: event.currentTarget.value || null })}><option value="">None</option>{#each all.cats as cat (cat.id)}<option value={cat.id}>{cat.name}</option>{/each}</select>
				</label>
			{/if}
		</article>

		{@const answers = answersOf(question, me, team)}
		{#if answers.length}
			<ul class="list">
				{#each answers as each (each.id)}
					{@const which = { id: question.id, a: each.id }}
					{@const best = question.best === each.id}
					<li class="answer" class:best>
						{#if best}<p class="helped"><Icon name="check_circle" size={18} /> This helped</p>{/if}
						<p><Text text={each.v} /></p>
						<div class="foot">{@render byline(each)}{@render votes(each, which)}</div>
						{@render approval(each, which)}
						{#if !store.readOnly && (each.by === me || team || question.by === me)}
							<div class="more">
								{#if each.ok && (team || question.by === me)}<button class="btn text small-btn" onclick={() => store.dispatch({ t: 'best', id: question.id, a: best ? null : each.id })}>{best ? 'Not this one' : 'This helped'}</button>{/if}
								{#if each.by === me && may(all.answer)}<button class="btn text small-btn" onclick={() => (editing = { ...which, v: each.v })}>Edit</button>{/if}
								{#if each.by === me || (team && each.ok)}<button class="btn text small-btn" onclick={() => (deleting = { ...which, what: each.v })}>Delete</button>{/if}
							</div>
						{/if}
					</li>
				{/each}
			</ul>
		{:else if question.ok}<p class="small">No answers yet.</p>{/if}

		{#if question.ok && may(all.answer) && !isFull(all)}
			<form class="reply" onsubmit={answer}>
				<textarea class="field" rows="3" maxlength={LENGTH.answer} aria-label="Your answer" placeholder="Your answer" bind:value={reply}></textarea>
				{#if replied}<Tell {store} message={replied} bind:on={tellAsker} />{/if}
				<div class="foot">
					<span class="small">{team || all.answer === 'all' ? '' : 'It shows once an admin approves it.'}</span>
					<button class="btn filled" disabled={!reply.trim()}>Answer</button>
				</div>
			</form>
		{:else if question.ok && !store.readOnly && !may(all.answer)}
			<p class="small">Only admins{all.helpers.length ? ' and helpers' : ''} can answer here.</p>
		{/if}
	{:else}
		<header class="top">
			<h1>{all.title}</h1>
			{#if admin}<button class="icon" aria-label="Settings" title="Settings" onclick={() => (settings = { title: all.title, about: all.about, ask: all.ask, answer: all.answer, cats: $state.snapshot(all.cats), helpers: [...all.helpers] })}><Icon name="settings" /></button>{/if}
			{#if may(all.ask) && all.list.length && !isFull(all)}<button class="btn filled" onclick={() => (asking = { id: null, v: '', more: '', cat })}><Icon name="add" /> Ask</button>{/if}
		</header>
		{#if all.about}<p><Text text={all.about} /></p>{/if}
		{#if isFull(all)}<p class="small">It's full. {team ? 'Delete what nobody needs any more to make room.' : 'An admin has to make room first.'}</p>{/if}

		{#if team && pending}
			<section class="card pending">
				<div class="foot"><b>{pending} waiting for approval</b><button class="btn text small-btn" aria-expanded={approving} onclick={() => (approving = !approving)}>{approving ? 'Hide' : 'Show'}</button></div>
				{#if approving}
					{#each undecided as { question, answer } (answer?.id ?? question.id)}
						{@const entry = answer ?? question}
						<div class="undecided">
							{#if answer}<button class="btn text about" onclick={() => (openId = question.id)}>On: {question.v}</button>{/if}
							<p><Text text={entry.v} /></p>
							{#if !answer && question.more}<p class="small"><Text text={question.more} /></p>{/if}
							{@render byline(entry)}
							{@render approval(entry, answer ? { id: question.id, a: answer.id } : { id: question.id })}
						</div>
					{/each}
				{/if}
			</section>
		{/if}

		{#if !all.list.length}
			<div class="note">
				<div class="badge"><Icon name="help" size={36} /></div>
				<h2>No questions yet</h2>
				<p>{may(all.ask) ? 'Ask the first one. Answers stay here, so nobody has to ask twice.' : 'Only admins and helpers can add them here.'}</p>
				{#if may(all.ask)}<button class="btn filled" onclick={() => (asking = { id: null, v: '', more: '', cat: null })}><Icon name="add" /> Ask</button>{/if}
			</div>
		{:else}
			{#if all.cats.length}
				<div class="chips" role="group" aria-label="Category">
					<button class="chip" aria-pressed={!category(cat)} onclick={() => (cat = null)}>All</button>
					{#each all.cats as each (each.id)}<button class="chip" aria-pressed={cat === each.id} onclick={() => (cat = cat === each.id ? null : each.id)}>{each.name}</button>{/each}
				</div>
			{/if}
			<div class="tools">
				<label class="search"><Icon name="search" /><input class="field" type="search" aria-label="Search" placeholder="Search" bind:value={find} /></label>
				<div class="seg">{#each [['top', 'Top'], ['new', 'New'], ['open', 'Unanswered']] as const as [key, label]}<button aria-pressed={order === key} onclick={() => (order = key)}>{label}</button>{/each}</div>
			</div>
			<ul class="list">
				{#each list as each (each.id)}
					<li class="row-item">
						<button class="item" onclick={() => (openId = each.id)}>
							<span class="grow">
								<b>{#if each.pin}<Icon name="keep" size={16} /> {/if}{each.v}</b><br />
								<span class="small">{[category(each.cat), name(each.by), !each.ok ? 'waiting for approval' : each.best ? 'solved' : each.answers.length ? `${answersOf(each, me, team).length || 'no'} ${answersOf(each, me, team).length === 1 ? 'answer' : 'answers'}` : 'no answers yet'].filter(Boolean).join(' · ')}</span>
							</span>
							{#if each.best}<span class="solved"><Icon name="check_circle" /></span>{/if}
						</button>
						{@render votes(each, { id: each.id })}
					</li>
				{:else}
					<li class="none small">{find ? 'Nothing found.' : order === 'open' ? 'Everything has an answer.' : 'Nothing here yet.'}</li>
				{/each}
			</ul>
		{/if}
	{/if}
</div>

{#if asking}
	<Dialog title={asking.id ? 'Edit the question' : 'Ask'} action={asking.id ? 'Save' : 'Ask'} disabled={!asking.v.trim()} onsubmit={ask} onclose={() => (asking = null)}>
		<label class="stack">Question<input class="field" maxlength={LENGTH.question} placeholder="Is the exam open book?" bind:value={asking.v} /></label>
		{#if likely.length}
			<div class="likely">
				<p class="small">Asked before?</p>
				{#each likely as each (each.id)}<button type="button" class="btn text" onclick={() => { openId = each.id; asking = null; }}>{each.v}</button>{/each}
			</div>
		{/if}
		<label class="stack">Details (optional)<textarea class="field" rows="3" maxlength={LENGTH.more} bind:value={asking.more}></textarea></label>
		{#if all.cats.length}
			<label class="stack">Category<select class="field" bind:value={asking.cat}><option value={null}>None</option>{#each all.cats as each (each.id)}<option value={each.id}>{each.name}</option>{/each}</select></label>
		{/if}
		{#if !team && all.ask === 'check'}<p class="small">It shows once an admin approves it.</p>{/if}
		{#if asked}<Tell {store} message={asked} bind:on={tell} />{/if}
	</Dialog>
{/if}
{#if editing}
	<Dialog title="Edit the answer" action="Save" disabled={!editing.v.trim()} onsubmit={() => editing && store.dispatch({ t: 'edit', id: editing.id, a: editing.a, v: editing.v.trim() })} onclose={() => (editing = null)}>
		<textarea class="field" rows="5" maxlength={LENGTH.answer} aria-label="Your answer" bind:value={editing.v}></textarea>
		{#if !team && all.answer === 'check'}<p class="small">It has to be approved again.</p>{/if}
	</Dialog>
{/if}
{#if deleting}
	{@const { what, ...target } = deleting}
	<Dialog title={target.a ? 'Delete this answer?' : 'Delete this question?'} action="Delete" danger onsubmit={() => store.dispatch({ t: 'del', ...target })} onclose={() => (deleting = null)}><p>“{short(what)}”{target.a ? '' : ' and its answers'}, for everyone.</p></Dialog>
{/if}
{#if settings}
	<Dialog title="Settings" action="Save" disabled={!settings.title.trim() || names.some((name) => !name)} onsubmit={save} onclose={() => (settings = null)}>
		<label class="stack">Name<input class="field" maxlength={LENGTH.title} bind:value={settings.title} /></label>
		<label class="stack">What it's for (optional)<textarea class="field" rows="2" maxlength={LENGTH.about} bind:value={settings.about}></textarea></label>
		{#each [['ask', 'Who can ask'], ['answer', 'Who can answer']] as const as [key, label]}
			<div>
				<p class="small label">{label}</p>
				<div class="seg">{#each RIGHTS as [right, title]}<button type="button" aria-pressed={settings[key] === right} onclick={() => settings && (settings[key] = right)}>{title}</button>{/each}</div>
				<p class="small under">{RIGHTS_TOLD[settings[key]]}</p>
			</div>
		{/each}
		{#if settings.ask === 'check' || settings.answer === 'check'}<p class="small">The widget keeps what's waiting from the others. It's in the room's data though, so someone who knows where to look can read it.</p>{/if}
		<div>
			<p class="small label">Helpers, who can answer and approve like admins</p>
			<div class="chips">
				{#each settings.helpers as user (user)}<button type="button" class="chip person" aria-label="Remove {room.name(user)}" onclick={() => settings && (settings.helpers = settings.helpers.filter((other) => other !== user))}><Avatar {room} {user} size={24} /> {room.name(user)} <Icon name="close" size={16} /></button>{/each}
			</div>
			{#if settings.helpers.length < MAX_HELPERS}
				{@const { helpers } = settings}
				<select class="field" aria-label="Add a helper" value="" onchange={(event) => { if (event.currentTarget.value) settings?.helpers.push(event.currentTarget.value); event.currentTarget.value = ''; }}>
					<option value="">Add someone</option>
					{#each room.joined.filter((user) => !helpers.includes(user) && !room.isModerator(user)) as user (user)}<option value={user}>{room.name(user)}</option>{/each}
				</select>
			{/if}
		</div>
		<div>
			<p class="small label">Categories</p>
			<div class="cats">
				{#each settings.cats as each, i (each.id)}
					<div class="cat"><input class="field" maxlength={LENGTH.category} aria-label="Category {i + 1}" bind:value={each.name} /><button type="button" class="icon" aria-label="Remove {each.name}" onclick={() => settings?.cats.splice(i, 1)}><Icon name="close" /></button></div>
				{/each}
				{#if settings.cats.length < MAX_CATEGORIES}
					<div class="cat"><input class="field" maxlength={LENGTH.category} aria-label="New category" placeholder="New category" bind:value={newCat} onkeydown={(event) => { if (event.key === 'Enter') { event.preventDefault(); addCat(); } }} /><button type="button" class="icon" aria-label="Add the category" disabled={!newCat.trim()} onclick={addCat}><Icon name="add" /></button></div>
				{/if}
			</div>
		</div>
	</Dialog>
{/if}

<style>
	.heading {
		flex: 1;
		min-width: 0;
		font-weight: 700;
	}
	.question {
		display: grid;
		gap: 0.75rem;
	}
	.foot {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.75rem;
	}
	.byline {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.375rem;
	}
	.role {
		padding: 0 0.5rem;
		border-radius: 999px;
		background: var(--tertiary-container);
		color: var(--on-tertiary-container);
		font-size: 0.75rem;
		font-weight: 700;
	}
	.votes {
		display: inline-flex;
		align-items: center;
		gap: 0.375rem;
		flex: none;
		min-width: 3.5rem;
		min-height: 2.5rem;
		padding: 0 0.75rem;
		border-radius: 999px;
		color: var(--on-surface-variant);
		font-weight: 700;
		font-variant-numeric: tabular-nums;
	}
	.votes:hover:not(:disabled) {
		background: color-mix(in srgb, transparent, currentColor 10%);
	}
	.votes[aria-pressed='true'] {
		background: var(--secondary-container);
		color: var(--on-secondary-container);
	}
	.icon.on {
		background: var(--secondary-container);
		color: var(--on-secondary-container);
	}
	.waits {
		border-style: dashed;
	}
	.small-btn {
		min-height: 2.25rem;
		padding: 0 0.875rem;
		font-size: 0.875rem;
	}
	.move {
		display: flex;
		align-items: center;
		gap: 0.75rem;
	}
	.move .field {
		flex: 1;
		max-width: 16rem;
	}
	.answer {
		display: grid;
		gap: 0.5rem;
		padding: 0.875rem 1rem;
	}
	.answer.best {
		background: var(--surface-container-high);
	}
	.helped {
		display: flex;
		align-items: center;
		gap: 0.375rem;
		color: var(--primary);
		font-size: 0.875rem;
		font-weight: 700;
	}
	.more {
		display: flex;
		flex-wrap: wrap;
		margin-inline-start: -0.875rem;
	}
	.reply {
		display: grid;
		gap: 0.5rem;
	}
	textarea {
		resize: vertical;
	}
	.pending {
		display: grid;
		gap: 0.75rem;
		background: var(--surface-container-high);
	}
	.undecided {
		display: grid;
		gap: 0.375rem;
		padding-top: 0.75rem;
		border-top: 1px solid var(--outline-variant);
	}
	.undecided .about {
		justify-content: start;
		justify-self: start;
		min-height: 0;
		padding: 0;
		font-size: 0.875rem;
		text-align: start;
	}
	.tools {
		display: flex;
		flex-wrap: wrap;
		gap: 0.75rem;
	}
	.search {
		position: relative;
		flex: 1 1 12rem;
	}
	.search > :global(svg) {
		position: absolute;
		inset-block-start: 0.75rem;
		inset-inline-start: 0.875rem;
		color: var(--on-surface-variant);
	}
	.search .field {
		padding-inline-start: 2.75rem;
	}
	.tools .seg {
		flex: 1 1 16rem;
	}
	.row-item {
		display: flex;
		align-items: center;
		padding-inline-end: 0.5rem;
	}
	.row-item .item {
		flex: 1;
		min-width: 0;
	}
	.item b :global(svg) {
		vertical-align: -0.125rem;
	}
	.solved {
		color: var(--primary);
	}
	.none {
		padding: 1.25rem 1rem;
		text-align: center;
	}
	.likely {
		display: grid;
		justify-items: start;
	}
	.likely .btn {
		min-height: 2.25rem;
		padding: 0;
		text-align: start;
	}
	.label {
		margin-bottom: 0.375rem;
	}
	.under {
		margin-top: 0.375rem;
	}
	.person {
		padding-inline-start: 0.375rem;
	}
	.chips + .field {
		margin-top: 0.5rem;
	}
	.cats {
		display: grid;
		gap: 0.5rem;
	}
	.cat {
		display: flex;
		align-items: center;
		gap: 0.25rem;
	}
</style>
