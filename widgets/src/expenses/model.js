import { id, must, person, text, whole } from '../lib/check.js';

/* Amounts are whole numbers of the currency's smallest unit (paise, cents), never fractions. */
const MAX_ENTRIES = 1000;
const MAX_AMOUNT = 1e11;

export const CURRENCIES = ['INR', 'USD', 'EUR', 'GBP', 'JPY', 'AUD', 'CAD', 'CHF', 'CNY', 'SGD', 'AED', 'BRL', 'SEK', 'NZD', 'ZAR', 'KRW', 'MXN', 'IDR', 'THB', 'TRY'];

export const initial = () => ({ cur: 'INR', items: [] });

export function reduce(state, op, { sender, ts, moderator }) {
	if (op.t === 'cur') {
		// Amounts already there would mean something else.
		must(state.items.length === 0 && CURRENCIES.includes(op.v));
		state.cur = op.v;
		return;
	}
	const at = state.items.findIndex((item) => item.id === op.id);
	const old = state.items[at];
	if (old) must(old.by === sender || (op.t === 'del' && moderator));
	switch (op.t) {
		case 'put': {
			must(old ? !old.to : state.items.length < MAX_ENTRIES);
			const amount = whole(op.a, 1, MAX_AMOUNT);
			must(op.s && typeof op.s === 'object');
			const shares = Object.entries(op.s);
			must(shares.length >= 1 && shares.length <= 100);
			shares.forEach(([user, share]) => {
				person(user);
				whole(share, 1, MAX_AMOUNT);
			});
			must(shares.reduce((sum, [, share]) => sum + share, 0) === amount);
			const item = { id: id(op.id), by: sender, ts: old?.ts ?? ts, v: text(op.v, 100), a: amount, p: person(op.p), s: Object.fromEntries(shares), eq: op.eq === true };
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
export function splitEqually(amount, users) {
	const each = Math.floor(amount / users.length);
	const extra = amount % users.length;
	return Object.fromEntries(users.toSorted().map((user, i) => [user, each + (i < extra ? 1 : 0)]));
}

/** What each person is owed (positive) or owes (negative). */
export function balances(items) {
	const sums = new Map();
	const add = (user, amount) => sums.set(user, (sums.get(user) ?? 0) + amount);
	for (const item of items) {
		add(item.p, item.a);
		if (item.to) add(item.to, -item.a);
		else for (const [user, share] of Object.entries(item.s)) add(user, -share);
	}
	return sums;
}

/** Few payments that settle everything: the one who owes most pays the one who's owed most. */
export function settle(sums) {
	const owed = [...sums].filter(([, sum]) => sum > 0).map(([user, sum]) => ({ user, sum }));
	const owing = [...sums].filter(([, sum]) => sum < 0).map(([user, sum]) => ({ user, sum: -sum }));
	const order = (a, b) => b.sum - a.sum || (a.user < b.user ? -1 : 1);
	const payments = [];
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
