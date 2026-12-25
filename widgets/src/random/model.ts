import { among, id, listOf, must, person, text, whole } from '../lib/check.ts';
import { chance } from '../lib/matches.ts';
import type { Meta, Raw } from '../lib/types.ts';

/*
 * Picks at random, of people, from a list or between two numbers. What comes out follows from the
 * ID the server gives the event, which nobody knows before sending it, so nobody can choose the
 * outcome, and everyone's device works out the same one. Picks can't be taken back by whoever made
 * them, so trying again until it suits shows.
 */
const MAX_PICKS = 20;
export const MAX_FROM = 50;
export const MAX_OUT = 50;
export const LIMIT = 1e6;

interface Common {
	id: string;
	by: string;
	ts: number;
	/** What it's for. */
	q: string;
}
export type Pick = Common & ({ kind: 'people' | 'list'; from: string[]; out: string[] } | { kind: 'number'; lo: number; hi: number; out: number[] });
export interface State {
	picks: Pick[];
}
/** `n`: how many to pick. */
export type Choice = { q: string; n: number } & ({ kind: 'people' | 'list'; from: string[] } | { kind: 'number'; lo: number; hi: number });
export type Op = ({ t: 'pick'; id: string } & Choice) | { t: 'del'; id: string };

export const initial = (): State => ({ picks: [] });

/** `n` different numbers below `count`, in the order they come up. */
export function draw(seed: string, count: number, n: number) {
	const drawn = new Set<number>();
	for (let i = 0; drawn.size < n; i++) drawn.add(chance(`${seed} ${i}`, count));
	return [...drawn];
}

export function reduce(state: State, op: Raw, { sender, id: event, ts, moderator }: Meta) {
	if (op.t === 'del') {
		must(moderator && state.picks.some((pick) => pick.id === op.id));
		state.picks = state.picks.filter((pick) => pick.id !== op.id);
		return;
	}
	must(op.t === 'pick' && !state.picks.some((pick) => pick.id === op.id));
	const common = { id: id(op.id), by: sender, ts, q: op.q ? text(op.q, 100) : '' };
	/** The places drawn, out of `count`. */
	const drawn = (count: number) => {
		const n = whole(op.n, 1, Math.min(count, MAX_OUT));
		// Known once it's sent.
		must(event);
		return draw(event, count, n);
	};
	const kind = among(op.kind, ['people', 'list', 'number']);
	if (kind === 'number') {
		const lo = whole(op.lo, -LIMIT, LIMIT);
		const hi = whole(op.hi, lo + 1, LIMIT);
		state.picks.unshift({ ...common, kind, lo, hi, out: drawn(hi - lo + 1).map((i) => lo + i) });
	} else {
		const from = listOf(op.from, 2, MAX_FROM, kind === 'people' ? person : (value) => text(value, 60));
		state.picks.unshift({ ...common, kind, from, out: drawn(from.length).map((i) => from[i]) });
	}
	state.picks.length = Math.min(state.picks.length, MAX_PICKS);
}
