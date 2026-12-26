import { among, id, listOf, must, text, whole } from '../lib/check.ts';
import type { Meta, Raw } from '../lib/types.ts';

/*
 * Polls: each has a column per day (its start, in minutes since 1970, so it's the same moment
 * everywhere) of `len` slots of `step` minutes. An answer is one bit per slot, in hex: a person's
 * newest answer replaces their last.
 */
const MAX_POLLS = 20;
const MAX_EACH = 5;
/** Whether someone may add another. */
export const mayAdd = (state: State, user: string) => state.polls.length < MAX_POLLS && state.polls.filter((poll) => poll.by === user).length < MAX_EACH;

export interface Poll {
	id: string;
	title: string;
	by: string;
	starts: number[];
	len: number;
	step: number;
	/** Each person's answer. */
	ans: Record<string, string>;
	/** The time chosen: its first slot and how many. */
	pick: [at: number, n: number] | null;
}
export interface State {
	polls: Poll[];
}
export type Op =
	| { t: 'new'; id: string; title: string; starts: number[]; len: number; step: number }
	| { t: 'ans'; id: string; b: string }
	| { t: 'pick'; id: string; at: null }
	| { t: 'pick'; id: string; at: number; n: number }
	| { t: 'del'; id: string };

export const initial = (): State => ({ polls: [] });

export const slotsOf = (poll: Poll) => poll.starts.length * poll.len;
export const slotStart = (poll: Poll, slot: number) => poll.starts[Math.floor(slot / poll.len)] + (slot % poll.len) * poll.step;

export function toHex(bits: boolean[]) {
	let hex = '';
	for (let i = 0; i < bits.length; i += 4)
		hex += ((bits[i] ? 8 : 0) | (bits[i + 1] ? 4 : 0) | (bits[i + 2] ? 2 : 0) | (bits[i + 3] ? 1 : 0)).toString(16);
	return hex;
}

export const fromHex = (hex: string, length: number) =>
	Array.from({ length }, (_, i) => ((parseInt(hex[i >> 2] ?? '0', 16) >> (3 - (i % 4))) & 1) === 1);

export function reduce(state: State, op: Raw, { sender, moderator }: Meta) {
	if (op.t === 'new') {
		must(mayAdd(state, sender));
		must(!state.polls.some((poll) => poll.id === op.id));
		const starts = listOf(op.starts, 1, 31, (start) => whole(start, 0, 1e8));
		const step = among(op.step, [15, 30, 60]);
		const len = whole(op.len, 1, 1440 / step);
		must(starts.every((start, i) => i === 0 || start > starts[i - 1]));
		state.polls.unshift({ id: id(op.id), title: text(op.title, 100), by: sender, starts, len, step, ans: {}, pick: null });
		return;
	}
	const poll = state.polls.find((item) => item.id === op.id);
	must(poll);
	switch (op.t) {
		case 'ans':
			must(typeof op.b === 'string' && /^[0-9a-f]+$/.test(op.b) && op.b.length === Math.ceil(slotsOf(poll) / 4));
			must(sender in poll.ans || Object.keys(poll.ans).length < 200);
			poll.ans[sender] = op.b;
			break;
		case 'pick':
			must(sender === poll.by);
			if (op.at === null) poll.pick = null;
			else {
				const at = whole(op.at, 0, slotsOf(poll) - 1);
				poll.pick = [at, whole(op.n, 1, poll.len - (at % poll.len))];
			}
			break;
		case 'del':
			must(sender === poll.by || moderator);
			state.polls = state.polls.filter((item) => item !== poll);
			break;
		default:
			must(false);
	}
}

/** Who can come to each slot. */
export function tally(poll: Poll) {
	const slots = Array.from({ length: slotsOf(poll) }, (): string[] => []);
	for (const [user, hex] of Object.entries(poll.ans)) fromHex(hex, slots.length).forEach((free, slot) => free && slots[slot].push(user));
	return slots;
}

/** The times most people can come: runs of slots with the same people, most people and longest first. */
export function best(poll: Poll, count = 3) {
	const slots = tally(poll);
	const runs: { at: number; n: number; users: string[]; key: string }[] = [];
	slots.forEach((users, slot) => {
		const last = runs.at(-1);
		const key = users.toSorted().join(' ');
		if (last && last.key === key && slot % poll.len !== 0) last.n++;
		else runs.push({ at: slot, n: 1, users, key });
	});
	return runs
		.filter((run) => run.users.length > 0)
		.sort((a, b) => b.users.length - a.users.length || b.n - a.n || a.at - b.at)
		.slice(0, count);
}
