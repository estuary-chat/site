import { id, must, person, text, whole } from '../lib/check.ts';
import type { Meta, Raw } from '../lib/types.ts';

const MAX_ITEMS = 300;
const MAX_EACH = 150;
/** Room between neighbours, to move items in between without touching the others. */
export const GAP = 1 << 20;

export interface Item {
	id: string;
	v: string;
	by: string;
	/** Its place: items are in the order of these numbers. */
	o: number;
	/** Who does it. */
	who: string | null;
	/** Who ticked it off. */
	done: string | null;
}
export interface State {
	title: string;
	items: Item[];
}
export type Op =
	| { t: 'title'; v: string }
	| { t: 'add'; id: string; v: string }
	| { t: 'clear' }
	| { t: 'done'; id: string; v: boolean }
	| { t: 'edit'; id: string; v: string; who: string | null }
	| { t: 'move'; id: string; o: number }
	| { t: 'del'; id: string };

export const initial = (): State => ({ title: 'Checklist', items: [] });

const byOrder = (a: Item, b: Item) => a.o - b.o || (a.id < b.id ? -1 : 1);

export function reduce(state: State, op: Raw, { sender }: Meta) {
	if (op.t === 'title') {
		state.title = text(op.v, 80);
		return;
	}
	if (op.t === 'add') {
		must(state.items.length < MAX_ITEMS && state.items.filter((item) => item.by === sender).length < MAX_EACH);
		must(!state.items.some((item) => item.id === op.id));
		const o = (state.items.at(-1)?.o ?? 0) + GAP;
		state.items.push({ id: id(op.id), v: text(op.v, 300), by: sender, o, who: null, done: null });
		return;
	}
	if (op.t === 'clear') {
		state.items = state.items.filter((item) => !item.done);
		return;
	}
	const item = state.items.find((other) => other.id === op.id);
	must(item);
	switch (op.t) {
		case 'done':
			must(typeof op.v === 'boolean');
			item.done = op.v ? (item.done ?? sender) : null;
			break;
		case 'edit':
			item.v = text(op.v, 300);
			item.who = op.who === null ? null : person(op.who);
			break;
		case 'move':
			item.o = whole(op.o, -Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER);
			state.items.sort(byOrder);
			// No room left between two of them: all get new numbers.
			if (state.items.some((other, i) => i > 0 && other.o - state.items[i - 1].o < 2)) state.items.forEach((other, i) => (other.o = (i + 1) * GAP));
			break;
		case 'del':
			state.items = state.items.filter((other) => other !== item);
			break;
		default:
			must(false);
	}
}

/** The order number that puts an item at `index` among `others` (the list without it). */
export function orderAt(others: Item[], index: number) {
	const before = others[index - 1]?.o;
	const after = others[index]?.o;
	if (before === undefined) return (after ?? 0) - GAP;
	if (after === undefined) return before + GAP;
	return Math.floor((before + after) / 2);
}
