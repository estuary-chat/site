import { id, must, text, whole } from '../lib/check.ts';
import type { Meta, Raw } from '../lib/types.ts';

/*
 * Moments to count down to, and up from once they've passed. Each is either a day, which begins at
 * midnight wherever you are (`day`, "2027-01-26"; `y` if it comes every year), or an exact time,
 * the same moment everywhere (`at`, ms since 1970).
 */
const MAX_ITEMS = 50;
const MAX_EACH = 25;
const DAY = 86_400_000;

interface Common {
	id: string;
	by: string;
	v: string;
}
export type Item = Common & ({ day: string; y: boolean; at?: undefined } | { at: number; day?: undefined; y?: undefined });
export interface State {
	items: Item[];
}
export type Op = { t: 'del'; id: string } | { t: 'put'; id: string; v: string; day: string; y: boolean } | { t: 'put'; id: string; v: string; at: number };

export const initial = (): State => ({ items: [] });

const isDay = (value: unknown): value is string => {
	if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
	const date = new Date(`${value}T00:00:00Z`);
	return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
};

export function reduce(state: State, op: Raw, { sender, moderator }: Meta) {
	const at = state.items.findIndex((item) => item.id === op.id);
	const old = state.items[at];
	if (old) must(old.by === sender || moderator);
	if (op.t === 'del') {
		must(old);
		state.items.splice(at, 1);
		return;
	}
	must(op.t === 'put');
	const common = { id: id(op.id), by: old?.by ?? sender, v: text(op.v, 80) };
	let item: Item;
	if (op.day) {
		must(isDay(op.day));
		item = { ...common, day: op.day, y: op.y === true };
	} else item = { ...common, at: whole(op.at, 0, 4_102_444_800_000) };
	if (old) state.items[at] = item;
	else {
		must(state.items.length < MAX_ITEMS && state.items.filter((other) => other.by === sender).length < MAX_EACH);
		state.items.push(item);
	}
}

/** Midnight here that begins the day, or the exact time; for one that comes every year, the next one. */
export function momentOf(item: Item, now: number) {
	if (item.day === undefined) return item.at;
	const [year, month, day] = item.day.split('-').map(Number);
	if (!item.y) return new Date(year, month - 1, day).getTime();
	const today = new Date(now);
	today.setHours(0, 0, 0, 0);
	const next = new Date(Math.max(year, today.getFullYear()), month - 1, day);
	if (next < today) next.setFullYear(next.getFullYear() + 1, month - 1, day);
	return next.getTime();
}

/** How many days off a day is: 0 all of that day, negative once it's past. */
export function daysUntil(item: Item, now: number) {
	const today = new Date(now);
	today.setHours(0, 0, 0, 0);
	// Rounded: a day with a clock change is 23 or 25 hours.
	return Math.round((momentOf(item, now) - today.getTime()) / DAY);
}

/** How far off an exact time is, or how long ago it was. */
export function clock(at: number, now: number) {
	const seconds = Math.floor(Math.abs(at - now) / 1000);
	return { d: Math.floor(seconds / 86_400), h: Math.floor(seconds / 3600) % 24, m: Math.floor(seconds / 60) % 60, s: seconds % 60 };
}

export const isPast = (item: Item, now: number) => (item.day === undefined ? item.at <= now : daysUntil(item, now) < 0);

const many = (count: number, unit: string) => `${count} ${unit}${count === 1 ? '' : 's'}`;

/** In words: "in 3 days", "today", "2 hours ago". */
export function inWords(item: Item, now: number) {
	if (item.day !== undefined) {
		const days = daysUntil(item, now);
		if (days === 0) return 'today';
		if (days === 1) return 'tomorrow';
		if (days === -1) return 'yesterday';
		return days > 0 ? `in ${many(days, 'day')}` : `${many(-days, 'day')} ago`;
	}
	const left = clock(item.at, now);
	const past = isPast(item, now);
	const words = left.d ? many(left.d, 'day') : left.h ? many(left.h, 'hour') : left.m ? many(left.m, 'minute') : null;
	if (!words) return past ? 'now' : 'in less than a minute';
	return past ? `${words} ago` : `in ${words}`;
}

/** What's still to come, soonest first, then what has been, latest first. */
export function sorted(items: Item[], now: number) {
	const all = items.map((item) => ({ item, moment: momentOf(item, now), past: isPast(item, now) }));
	return {
		coming: all.filter((one) => !one.past).sort((a, b) => a.moment - b.moment).map((one) => one.item),
		been: all.filter((one) => one.past).sort((a, b) => b.moment - a.moment).map((one) => one.item)
	};
}
