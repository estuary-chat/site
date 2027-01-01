import { chance, draw } from '../lib/chance.ts';
import { id, listOf, must, text } from '../lib/check.ts';
import type { Meta, Raw } from '../lib/types.ts';

/*
 * Wheels with choices on them, to spin again and again. Where one stops follows from the ID the
 * server gives the spin, which nobody knows before sending it, so nobody can choose it, and it
 * stops at the same place for everyone. Anyone may spin a wheel and add a choice; the rest is for
 * who made it, and moderators. Spins can't be taken back, so trying again until it suits shows.
 */
const MAX_WHEELS = 20;
const MAX_EACH = 10;
const MAX_SPINS = 10;
export const MAX_CHOICES = 40;
export const MAX_TEXT = 40;

export interface Spin {
	id: string;
	by: string;
	ts: number;
	/** What came up, and of how many. */
	o: string;
	n: number;
}
/** The wheel as it was spun last, and where it stopped. */
export interface Stop {
	from: string[];
	/** The choice at the pointer. */
	i: number;
	/** How far into that choice's part of the wheel, in percent. */
	at: number;
}
export interface Wheel {
	id: string;
	by: string;
	v: string;
	/** In the order they're on the wheel. */
	from: string[];
	/** What comes up is taken off until someone puts it back. */
	once: boolean;
	/** Those taken off. */
	off: string[];
	/** The latest first. */
	spins: Spin[];
	stop: Stop | null;
}
export interface State {
	wheels: Wheel[];
}
export type Op =
	| { t: 'put'; id: string; v: string; from: string[]; once: boolean }
	| { t: 'add'; id: string; o: string }
	| { t: 'spin'; id: string; s: string }
	| { t: 'back'; id: string }
	| { t: 'del'; id: string };

export const initial = (): State => ({ wheels: [] });

/** What's on a wheel now. */
export const live = ({ from, off }: Pick<Wheel, 'from' | 'off'>) => from.filter((choice) => !off.includes(choice));

const choice = (value: unknown) => text(value, MAX_TEXT);

export function reduce(state: State, op: Raw, { sender, id: event, ts, moderator }: Meta) {
	const at = state.wheels.findIndex((wheel) => wheel.id === op.id);
	const wheel = state.wheels[at];
	if (op.t === 'put') {
		if (wheel) must(wheel.by === sender || moderator);
		else must(state.wheels.length < MAX_WHEELS && state.wheels.filter((other) => other.by === sender).length < MAX_EACH);
		const put = { id: id(op.id), v: text(op.v, 80), from: listOf(op.from, 2, MAX_CHOICES, choice), once: op.once === true };
		// What was taken off stays off, unless nothing would be left or it isn't done any more.
		const off = put.once && wheel ? wheel.off.filter((gone) => put.from.includes(gone)) : [];
		const next: Wheel = { ...put, by: wheel?.by ?? sender, off: off.length < put.from.length ? off : [], spins: wheel?.spins ?? [], stop: wheel?.stop ?? null };
		if (wheel) state.wheels[at] = next;
		else state.wheels.push(next);
		return;
	}
	must(wheel);
	if (op.t === 'add') {
		const added = choice(op.o);
		must(wheel.from.length < MAX_CHOICES && !wheel.from.includes(added));
		wheel.from.push(added);
	} else if (op.t === 'spin') {
		const s = id(op.s);
		const from = live(wheel);
		must(from.length >= 2 && !wheel.spins.some((spin) => spin.id === s));
		// Known once it's sent.
		must(event);
		const [i] = draw(event, from.length, 1);
		// Not right at an edge, where it'd be hard to see whose it is.
		wheel.stop = { from, i, at: 12 + chance(`${event} at`, 77) };
		wheel.spins.unshift({ id: s, by: sender, ts, o: from[i], n: from.length });
		wheel.spins.length = Math.min(wheel.spins.length, MAX_SPINS);
		if (wheel.once) wheel.off.push(from[i]);
	} else if (op.t === 'back') {
		must(wheel.off.length);
		wheel.off = [];
	} else {
		must(op.t === 'del' && (wheel.by === sender || moderator));
		state.wheels.splice(at, 1);
	}
}

const same = (a: string[], b: string[]) => a.length === b.length && a.every((one, i) => one === b[i]);

/**
 * What to draw: the wheel as it stopped, with what came up, for as long as nothing else about it
 * changed (a choice that was taken off for coming up is still on it); otherwise what's on it now.
 */
export function face(wheel: Wheel): { from: string[]; stop: Stop | null } {
	const { stop } = wheel;
	const now = live(wheel);
	if (!stop) return { from: now, stop: null };
	const left = stop.from.filter((_, i) => i !== stop.i);
	return same(now, stop.from) || (wheel.once && same(now, left)) ? { from: stop.from, stop } : { from: now, stop: null };
}

/** How far a wheel of `count` choices is turned, in degrees, when `stop` is at the pointer (on the right; the first choice begins there). */
export const angleOf = ({ i, at }: Stop, count: number) => 360 - ((i + at / 100) * 360) / count;

/** The wheel spun last: the one to show first. */
export const latest = (wheels: Wheel[]) =>
	wheels.reduce<Wheel | undefined>((best, wheel) => (!best || (wheel.spins[0]?.ts ?? 0) > (best.spins[0]?.ts ?? 0) ? wheel : best), undefined);
