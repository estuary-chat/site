import { among, id, must, person, text, whole } from '../lib/check.ts';
import type { Meta, Raw } from '../lib/types.ts';

/* A sign-up sheet: things to bring or times to take, each for so many people, and who's in. */
const MAX_SLOTS = 100;
const MAX_AT_ONCE = 50;
export const MAX_SPOTS = 99;

export interface Slot {
	id: string;
	/** What it is. */
	v: string;
	/** How many it needs; null for as many as like. */
	n: number | null;
	by: string;
	who: { user: string; note: string }[];
}
export interface Settings {
	title: string;
	about: string;
	/** Each person can take one only. */
	one: boolean;
	/** Whether everyone may add to it, or only whoever set it up. */
	open: boolean;
}
export interface State extends Settings {
	/** Who set it up. */
	by: string | null;
	slots: Slot[];
}
export type NewSlot = Pick<Slot, 'id' | 'v' | 'n'>;
export type Op =
	| ({ t: 'set' } & Settings)
	| { t: 'add'; slots: NewSlot[] }
	| ({ t: 'edit' } & NewSlot)
	| { t: 'del'; id: string }
	/** Signing up, or changing the note. */
	| { t: 'in'; id: string; note: string }
	/** `user`: someone else, whom only those who run it may take off. */
	| { t: 'out'; id: string; user: string }
	/** Starting afresh. */
	| { t: 'clear' };

export const initial = (): State => ({ title: 'Sign-up sheet', about: '', one: false, open: true, by: null, slots: [] });

/** Whether someone runs the sheet: who set it up, and moderators. */
export const runs = (state: State, user: string, moderator: boolean) => moderator || state.by === null || state.by === user;
export const isFull = (slot: Slot) => slot.n !== null && slot.who.length >= slot.n;
export const mayJoin = (state: State, slot: Slot, user: string) =>
	!isFull(slot) && !slot.who.some((other) => other.user === user) && !(state.one && state.slots.some((other) => other.who.some((each) => each.user === user)));
/** How many are still needed, of the slots that say. */
export const missing = (state: State) => state.slots.reduce((sum, slot) => sum + Math.max(0, (slot.n ?? 0) - slot.who.length), 0);

const spots = (value: unknown, min = 1) => (value === null ? null : whole(value, min, MAX_SPOTS));

export function reduce(state: State, op: Raw, { sender, moderator }: Meta) {
	const running = runs(state, sender, moderator);
	const find = () => {
		const slot = state.slots.find((other) => other.id === op.id);
		must(slot);
		return slot;
	};
	switch (op.t) {
		case 'set':
			must(running);
			state.title = text(op.title, 80);
			state.about = op.about ? text(op.about, 500) : '';
			state.one = among(op.one, [true, false]);
			state.open = among(op.open, [true, false]);
			state.by ??= sender;
			break;
		case 'add': {
			must((running || state.open) && Array.isArray(op.slots) && op.slots.length > 0 && op.slots.length <= MAX_AT_ONCE);
			for (const { id: key, v, n } of op.slots) {
				must(state.slots.length < MAX_SLOTS && !state.slots.some((other) => other.id === key));
				state.slots.push({ id: id(key), v: text(v, 120), n: spots(n), by: sender, who: [] });
			}
			state.by ??= sender;
			break;
		}
		case 'edit': {
			const slot = find();
			must(running || slot.by === sender);
			slot.v = text(op.v, 120);
			// Not fewer than are in.
			slot.n = spots(op.n, Math.max(1, slot.who.length));
			break;
		}
		case 'del': {
			const slot = find();
			must(running || slot.by === sender);
			state.slots.splice(state.slots.indexOf(slot), 1);
			break;
		}
		case 'in': {
			const slot = find();
			const note = op.note ? text(op.note, 100) : '';
			const already = slot.who.find((other) => other.user === sender);
			if (already) already.note = note;
			else {
				must(mayJoin(state, slot, sender));
				slot.who.push({ user: sender, note });
			}
			break;
		}
		case 'out': {
			const slot = find();
			const user = person(op.user);
			must((user === sender || running) && slot.who.some((other) => other.user === user));
			slot.who = slot.who.filter((other) => other.user !== user);
			break;
		}
		case 'clear':
			must(running && state.slots.length > 0);
			Object.assign(state, initial());
			break;
		default:
			must(false);
	}
}
