<script lang="ts">
	import Avatar from '../lib/Avatar.svelte';
	import Copy from '../lib/Copy.svelte';
	import Dialog from '../lib/Dialog.svelte';
	import Icon from '../lib/Icon.svelte';
	import Share from '../lib/Share.svelte';
	import Tell from '../lib/Tell.svelte';
	import { isUpi, newId } from '../lib/check.ts';
	import { listed, message } from '../lib/message.ts';
	import type { AppProps } from '../lib/types.ts';
	import { CURRENCIES, balances, settle, splitEqually, type Expense, type Op, type State } from './model.ts';

	let { store, room, me }: AppProps<State, Op> = $props();
	const items = $derived(store.view.items);
	const recent = $derived(items.toSorted((a, b) => b.ts - a.ts));
	const sums = $derived(balances(items));
	const mine = $derived(sums.get(me) ?? 0);
	const payments = $derived(settle(sums));

	const format = $derived(new Intl.NumberFormat(undefined, { style: 'currency', currency: store.view.cur, currencyDisplay: 'narrowSymbol' }));
	const digits = $derived(format.resolvedOptions().maximumFractionDigits ?? 2);
	const money = (amount: number) => format.format(amount / 10 ** digits);
	const plain = (amount: number) => (amount / 10 ** digits).toFixed(digits);
	/** What's typed, in smallest units; NaN if it isn't an amount. */
	function parse(text: string) {
		const clean = text.trim().replace(/\s/g, '').replace(/,(?=\d{1,2}$)/, '.').replace(/,/g, '');
		if (!/^\d+(\.\d*)?$|^\.\d+$/.test(clean)) return NaN;
		const [units, part = ''] = clean.split('.');
		if (part.length > digits) return NaN;
		return Number(units || 0) * 10 ** digits + Number(part.padEnd(digits, '0') || 0);
	}
	const name = (user: string) => (user === me ? 'You' : room.name(user));
	const day = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' });

	interface Form {
		id: string;
		/** Whether it's there already. */
		old: boolean;
		v: string;
		/** The amount and shares, as typed. */
		a: string;
		p: string;
		eq: boolean;
		users: string[];
		/** People in it who may have left the room since. */
		known: string[];
		s: Record<string, string>;
	}
	let form = $state<Form | null>(null);
	let paying = $state.raw<(typeof payments)[number] | null>(null);
	let removing = $state.raw<State['items'][number] | null>(null);
	const people = $derived([...new Set([me, ...room.joined, ...(form?.known ?? [])])]);

	function open(item?: Expense) {
		const users = item ? Object.keys(item.s) : room.joined.length <= 12 ? [...new Set([me, ...room.joined])] : [me];
		form = {
			id: item?.id ?? newId(),
			old: !!item,
			v: item?.v ?? '',
			a: item ? plain(item.a) : '',
			p: item?.p ?? me,
			eq: item?.eq ?? true,
			users,
			known: item ? [item.p, ...users] : [],
			s: item ? Object.fromEntries(users.map((user) => [user, plain(item.s[user])])) : {}
		};
	}
	const amount = $derived(form ? parse(form.a) : NaN);
	const shares = $derived.by(() => {
		if (!form || !(amount > 0)) return null;
		if (form.eq) return form.users.length ? splitEqually(amount, form.users) : null;
		const typed = Object.entries(form.s)
			.filter(([, share]) => share.trim() !== '')
			.map(([user, share]): [string, number] => [user, parse(share)]);
		return typed.some(([, share]) => Number.isNaN(share)) ? null : Object.fromEntries(typed.filter(([, share]) => share > 0));
	});
	const left = $derived(form && !form.eq && amount > 0 ? amount - Object.values(form.s).reduce((sum, share) => sum + (parse(share) || 0), 0) : 0);
	const valid = $derived(form?.v.trim() && shares && Object.keys(shares).length > 0 && Object.values(shares).every((share) => share > 0) && Object.values(shares).reduce((a, b) => a + b, 0) === amount);
	const toggled = (users: string[], user: string) => (users.includes(user) ? users.filter((other) => other !== user) : [...users, user]);
	const save = () => form && shares && store.dispatch({ t: 'put', id: form.id, v: form.v.trim(), a: amount, p: form.p, s: shares, eq: form.eq }, tell && !form.old ? told : null);

	/* UPI IDs: each person's own, for the others to copy and pay to. */
	const upi = $derived(store.view.upi ?? {});
	const others = $derived(
		Object.entries(upi)
			.flatMap(([user, theirs]) => (user !== me && theirs ? [{ user, name: room.name(user), theirs }] : []))
			.sort((a, b) => a.name.localeCompare(b.name))
	);
	let myUpi = $state<string | null>(null);
	const typedUpi = $derived(myUpi?.trim() ?? '');
	/** What's wrong with it, once there's something after the @. */
	const upiHint = $derived.by(() => {
		if (!/@./.test(typedUpi) || isUpi(typedUpi)) return null;
		return /@.*\./.test(typedUpi) ? "That's an email address. A UPI ID looks like name@bank." : 'A UPI ID looks like name@bank.';
	});

	/* What's posted in the chat, in the user's own words. */
	let tell = $state(false);
	const who = (user: string, self = 'me') => (user === me ? self : room.name(user));
	const told = $derived.by(() => {
		if (!valid || !form || !shares) return null;
		const users = Object.keys(shares);
		const split = users.length === 1 ? `for ${who(users[0])}` : `split between ${listed([...users.filter((user) => user !== me).map((user) => who(user)), ...(users.includes(me) ? ['me'] : [])])}`;
		const each = form.eq && users.length > 1 ? ` (${money(Math.max(...Object.values(shares)))} each)` : '';
		return message(`${who(form.p, 'I')} paid ${money(amount)} for “${form.v.trim()}”, ${split}${each}.`);
	});
	const paid = $derived(paying && message(`${who(paying.from, 'I')} paid ${who(paying.to)} ${money(paying.a)}.`));
	const summary = () =>
		message('To settle up:', ...payments.flatMap(({ from, to, a }) => ['\n• ', from === me ? 'I' : room.tag(from), ` ${from === me ? 'pay' : 'pays'} ${who(to)} ${money(a)}`]));
</script>

<div class="page">
	<header class="top">
		<h1>Expenses</h1>
		{#if !store.readOnly}<button class="btn filled" onclick={() => open()}><Icon name="add" /> Add</button>{/if}
	</header>

	{#snippet upiIds()}
		<section>
			<h2>UPI IDs</h2>
			<ul class="list">
				<li class="item">
					<Avatar {room} user={me} size={36} />
					<span class="grow"><b>You</b><br /><span class="small">{upi[me] ?? 'Add yours, so the others can pay you.'}</span></span>
					{#if !store.readOnly}<button class="btn {upi[me] ? 'text' : 'tonal'}" onclick={() => (myUpi = upi[me] ?? '')}>{upi[me] ? 'Change' : 'Add'}</button>{/if}
				</li>
				{#each others as { user, name, theirs } (user)}
					<li class="item">
						<Avatar {room} {user} size={36} />
						<span class="grow"><b>{name}</b><br /><span class="small">{theirs}</span></span>
						<Copy text={theirs} label="{name}'s UPI ID" />
					</li>
				{/each}
			</ul>
		</section>
	{/snippet}

	{#if items.length}
		<section class="hero" class:owing={mine < 0}>
			<span>{mine > 0 ? "You're owed" : mine < 0 ? 'You owe' : "You're all settled up"}</span>
			{#if mine}<strong>{money(Math.abs(mine))}</strong>{/if}
		</section>

		{#if payments.length}
			<section>
				<div class="heading"><h2>To settle up</h2><Share {store} message={summary} kind="text" /></div>
				<ul class="list">
					{#each payments as payment (payment.from + payment.to)}
						{@const theirs = payment.from === me ? upi[payment.to] : undefined}
						<li class="item payment">
							<span class="pair"><Avatar {room} user={payment.from} size={36} /><Icon name="arrow_forward" size={16} /><Avatar {room} user={payment.to} size={36} /></span>
							<span class="grow">
								{name(payment.from)} {payment.from === me ? 'pay' : 'pays'} {payment.to === me ? 'you' : name(payment.to)}<br /><b>{money(payment.a)}</b>
								{#if theirs}<br /><span class="small">{theirs}</span>{/if}
							</span>
							<span class="acts">
								{#if theirs}<Copy text={theirs} label="{room.name(payment.to)}'s UPI ID" />{/if}
								{#if [payment.from, payment.to].includes(me) && !store.readOnly}
									<button class="btn tonal" onclick={() => (paying = payment)}>Paid</button>
								{/if}
							</span>
						</li>
					{/each}
				</ul>
			</section>
		{/if}

		{#if store.view.cur === 'INR'}{@render upiIds()}{/if}

		<section>
			<h2>Everything so far</h2>
			<ul class="list">
				{#each recent as item (item.id)}
					{@const share = item.to !== undefined ? 0 : (item.p === me ? item.a : 0) - (item.s[me] ?? 0)}
					{@const editable = !store.readOnly && (item.by === me || room.isModerator(me))}
					<li>
						<button class="item" disabled={!editable} onclick={() => (item.to !== undefined || item.by !== me ? (removing = item) : open(item))}>
							<span class="kind" class:pay={item.to}><Icon name={item.to ? 'swap_horiz' : 'receipt_long'} size={22} /></span>
							<span class="grow">
								<b>{item.to !== undefined ? `${name(item.p)} paid ${item.to === me ? 'you' : name(item.to)}` : item.v}</b><br />
								<span class="small">{day.format(item.ts)}{item.to ? '' : ` · ${name(item.p)} paid`}</span>
							</span>
							<span class="sum">
								<b>{money(item.a)}</b>
								{#if share}<br /><span class="small" class:plus={share > 0} class:minus={share < 0}>{share > 0 ? '+' : '−'}{money(Math.abs(share))}</span>{/if}
							</span>
						</button>
					</li>
				{/each}
			</ul>
		</section>
	{:else}
		<div class="note">
			<div class="badge"><Icon name="payments" size={36} /></div>
			<h2>No expenses yet</h2>
			<p>Add what someone paid for the group. This works out who owes whom, with as few payments as possible.</p>
			{#if !store.readOnly}
				<label class="stack">
					Currency
					<select class="field" value={store.view.cur} onchange={(event) => store.dispatch({ t: 'cur', v: event.currentTarget.value })}>
						{#each CURRENCIES as code}<option value={code}>{code} · {new Intl.DisplayNames(undefined, { type: 'currency' }).of(code)}</option>{/each}
					</select>
				</label>
			{/if}
		</div>
		{#if store.view.cur === 'INR'}{@render upiIds()}{/if}
	{/if}
</div>

{#if form}
	{@const { id, old } = form}
	<Dialog title={form.old ? 'Edit expense' : 'Add an expense'} action="Save" disabled={!valid} onsubmit={save} onclose={() => (form = null)}>
		<label class="stack">What for<input class="field" maxlength="100" placeholder="Dinner, tickets…" bind:value={form.v} /></label>
		<div class="row">
			<label class="stack">Amount ({store.view.cur})<input class="field" inputmode="decimal" autocomplete="off" placeholder={plain(0)} bind:value={form.a} /></label>
			<label class="stack">
				Paid by
				<select class="field" bind:value={form.p}>{#each people as user (user)}<option value={user}>{name(user)}</option>{/each}</select>
			</label>
		</div>
		<div class="seg">
			<button type="button" aria-pressed={form.eq} onclick={() => form && (form.eq = true)}>Equally</button>
			<button type="button" aria-pressed={!form.eq} onclick={() => form && (form.eq = false)}>By amount</button>
		</div>
		{#if form.eq}
			<div class="chips" role="group" aria-label="Split between">
				{#each people as user (user)}
					{@const on = form.users.includes(user)}
					<button type="button" class="chip" aria-pressed={on} onclick={() => form && (form.users = toggled(form.users, user))}>{#if on}<Icon name="check" size={16} />{/if}{name(user)}</button>
				{/each}
			</div>
			<p class="small">{shares ? `${money(Math.max(...Object.values(shares)))} each, between ${form.users.length}` : 'Choose who shares it.'}</p>
		{:else}
			{#each people as user (user)}
				<label class="share"><Avatar {room} {user} size={32} /><span class="grow">{name(user)}</span><input class="field" inputmode="decimal" autocomplete="off" placeholder={plain(0)} bind:value={form.s[user]} /></label>
			{/each}
			<p class="small" class:minus={left !== 0}>{left === 0 ? 'Adds up.' : left > 0 ? `${money(left)} left to share out` : `${money(-left)} too much`}</p>
		{/if}
		{#if !old}<Tell {store} message={told} bind:on={tell} />{/if}
		{#snippet extra(close)}
			{#if old}<button type="button" class="btn text delete" onclick={() => { store.dispatch({ t: 'del', id }); close(); }}><Icon name="delete" /> Delete</button>{/if}
		{/snippet}
	</Dialog>
{/if}
{#if paying}
	{@const { from, to, a } = paying}
	<Dialog title="Record a payment" action="Record" onsubmit={() => store.dispatch({ t: 'pay', id: newId(), a, p: from, to }, tell ? paid : null)} onclose={() => (paying = null)}>
		<p>{name(from)} paid {to === me ? 'you' : name(to)} <b>{money(a)}</b>.</p>
		<p class="small">This only notes it down. No money moves.</p>
		<Tell {store} message={paid} bind:on={tell} />
	</Dialog>
{/if}
{#if myUpi !== null}
	<Dialog title="Your UPI ID" action="Save" disabled={!isUpi(typedUpi) || typedUpi === upi[me]} onsubmit={() => store.dispatch({ t: 'upi', v: typedUpi })} onclose={() => (myUpi = null)}>
		<label class="stack">UPI ID<input class="field" maxlength="100" placeholder="name@bank" autocomplete="off" autocapitalize="off" spellcheck="false" bind:value={myUpi} /></label>
		{#if upiHint}<p class="small minus">{upiHint}</p>{/if}
		<p class="small">Everyone in this room can see and copy it, and only you can change it. It stays in the room's history after you remove it.</p>
		{#snippet extra(close)}
			{#if upi[me]}<button type="button" class="btn text delete" onclick={() => { store.dispatch({ t: 'upi', v: null }); close(); }}><Icon name="delete" /> Remove</button>{/if}
		{/snippet}
	</Dialog>
{/if}
{#if removing}
	{@const item = removing}
	<Dialog title="Delete this?" action="Delete" danger onsubmit={() => store.dispatch({ t: 'del', id: item.id })} onclose={() => (removing = null)}>
		<p>{item.to !== undefined ? 'The payment' : item.v} ({money(item.a)}), for everyone.</p>
	</Dialog>
{/if}

<style>
	section {
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
	}
	.heading {
		display: flex;
		align-items: center;
		justify-content: space-between;
	}
	section h2 {
		color: var(--on-surface-variant);
		font-size: 0.9375rem;
	}
	.hero {
		gap: 0;
		padding: 1.25rem 1.5rem;
		border-radius: var(--radius-xl);
		background: var(--tertiary-container);
		color: var(--on-tertiary-container);
		font-weight: 700;
	}
	.hero.owing {
		background: var(--primary-container);
		color: var(--on-primary-container);
	}
	.hero strong {
		font-size: 2.25rem;
		line-height: 1.2;
		overflow-wrap: anywhere;
	}
	/* On a narrow screen the buttons go below the words. */
	.payment {
		flex-wrap: wrap;
	}
	.payment .grow {
		flex: 1 1 9rem;
	}
	.acts {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		margin-inline-start: auto;
	}
	.acts:empty {
		display: none;
	}
	.pair {
		display: flex;
		align-items: center;
		gap: 0.25rem;
	}
	.kind {
		display: grid;
		place-items: center;
		flex: none;
		width: 2.5rem;
		height: 2.5rem;
		border-radius: var(--radius-s);
		background: var(--secondary-container);
		color: var(--on-secondary-container);
	}
	.kind.pay {
		border-radius: 50%;
		background: var(--surface-container-highest);
		color: var(--on-surface);
	}
	.sum {
		text-align: end;
		font-variant-numeric: tabular-nums;
	}
	.sum .plus {
		color: var(--tertiary);
	}
	.minus {
		color: var(--primary);
	}
	.share {
		display: flex;
		align-items: center;
		gap: 0.75rem;
	}
	.share .grow {
		flex: 1;
		min-width: 0;
	}
	.share .field {
		width: 8rem;
		text-align: end;
	}
	:global(.widget) .btn.delete {
		--ink: var(--error);
	}
</style>
