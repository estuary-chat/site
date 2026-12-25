import { among, id, isRaw, isUpi, must, person, text, whole } from '../lib/check.ts';
import type { Meta, Raw } from '../lib/types.ts';

/* Amounts are whole numbers of the currency's smallest unit (paise, cents), never fractions. */
const MAX_ENTRIES = 1000;
const MAX_AMOUNT = 1e11;

export const CURRENCIES = ['INR', 'USD', 'EUR', 'GBP', 'JPY', 'AUD', 'CAD', 'CHF', 'CNY', 'SGD', 'AED', 'BRL', 'SEK', 'NZD', 'ZAR', 'KRW', 'MXN', 'IDR', 'THB', 'TRY'];

const MAX_UPI = 500;

interface Entry {
	id: string;
	by: string;
	ts: number;
	/** The amount, and who paid it. */
	a: number;
	p: string;
}
/** What someone paid for others: `s` is each person's share, `eq` whether they're equal. */
export interface Expense extends Entry {
	to?: undefined;
	v: string;
	s: Record<string, number>;
	eq: boolean;
}
/** What someone paid back to someone. */
export interface Payment extends Entry {
	to: string;
}
export interface State {
	cur: string;
	items: (Expense | Payment)[];
	/** People's UPI IDs. Data from before there were any lacks it. */
	upi?: Partial<Record<string, string>>;
}
export type Op =
	| { t: 'cur'; v: string }
	| { t: 'upi'; v: string | null }
	| { t: 'put'; id: string; v: string; a: number; p: string; s: Record<string, number>; eq: boolean }
	| { t: 'pay'; id: string; a: number; p: string; to: string }
	| { t: 'del'; id: string };

export const initial = (): State => ({ cur: 'INR', items: [], upi: {} });

export function reduce(state: State, op: Raw, { sender, ts, moderator }: Meta) {
	if (op.t === 'cur') {
		// Amounts already there would mean something else.
		must(state.items.length === 0);
		state.cur = among(op.v, CURRENCIES);
		return;
	}
	if (op.t === 'upi') {
		// Only ever one's own: nobody, moderators included, can point someone's payments elsewhere.
		state.upi ??= {};
		if (op.v === null) delete state.upi[sender];
		else {
			must(isUpi(op.v) && (state.upi[sender] || Object.keys(state.upi).length < MAX_UPI));
			state.upi[sender] = op.v;
		}
		return;
	}
	const at = state.items.findIndex((item) => item.id === op.id);
	const old = state.items[at];
	if (old) must(old.by === sender || (op.t === 'del' && moderator));
	switch (op.t) {
		case 'put': {
			must(old ? !old.to : state.items.length < MAX_ENTRIES);
			const amount = whole(op.a, 1, MAX_AMOUNT);
			must(isRaw(op.s));
			const shares = Object.entries(op.s).map(([user, share]): [string, number] => [person(user), whole(share, 1, MAX_AMOUNT)]);
			must(shares.length >= 1 && shares.length <= 100);
			must(shares.reduce((sum, [, share]) => sum + share, 0) === amount);
			const item: Expense = { id: id(op.id), by: sender, ts: old?.ts ?? ts, v: text(op.v, 100), a: amount, p: person(op.p), s: Object.fromEntries(shares), eq: op.eq === true };
			if (old) state.items[at] = item;
			else state.items.push(item);
			break;
		}
		case 'pay':
			must(!old && state.items.length < MAX_ENTRIES && op.p !== op.to);
			// Only the two people it's between can say it was paid.
			must(sender === op.p || sender === op.to);
			state.items.push({ id: id(op.id), by: sender, ts, a: whole(op.a, 1, MAX_AMOUNT), p: person(op.p), to: person(op.to) });
			break;
		case 'del':
			must(old);
			state.items.splice(at, 1);
			break;
		default:
			must(false);
	}
}

/** `amount` in equal shares; what doesn't divide goes one unit each to the first ones. */
export function splitEqually(amount: number, users: string[]): Record<string, number> {
	const each = Math.floor(amount / users.length);
	const extra = amount % users.length;
	return Object.fromEntries(users.toSorted().map((user, i) => [user, each + (i < extra ? 1 : 0)]));
}

/** What each person is owed (positive) or owes (negative). */
export function balances(items: State['items']) {
	const sums = new Map<string, number>();
	const add = (user: string, amount: number) => sums.set(user, (sums.get(user) ?? 0) + amount);
	for (const item of items) {
		add(item.p, item.a);
		if (item.to !== undefined) add(item.to, -item.a);
		else for (const [user, share] of Object.entries(item.s)) add(user, -share);
	}
	return sums;
}

/** Few payments that settle everything: the one who owes most pays the one who's owed most. */
export function settle(sums: Map<string, number>) {
	const owed = [...sums].filter(([, sum]) => sum > 0).map(([user, sum]) => ({ user, sum }));
	const owing = [...sums].filter(([, sum]) => sum < 0).map(([user, sum]) => ({ user, sum: -sum }));
	const order = (a: { user: string; sum: number }, b: { user: string; sum: number }) => b.sum - a.sum || (a.user < b.user ? -1 : 1);
	const payments: { from: string; to: string; a: number }[] = [];
	while (owed.length && owing.length) {
		owed.sort(order);
		owing.sort(order);
		const amount = Math.min(owed[0].sum, owing[0].sum);
		payments.push({ from: owing[0].user, to: owed[0].user, a: amount });
		for (const side of [owed, owing]) {
			side[0].sum -= amount;
			if (side[0].sum === 0) side.shift();
		}
	}
	return payments;
}
