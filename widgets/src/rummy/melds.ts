import { JOKER, rankOf, suitOf } from '../lib/cards.ts';

/*
 * The best way to arrange a hand at Indian rummy: into runs (three or more in a row, of one suit)
 * and sets (three or four of a rank, of different suits). Jokers stand for any card: the printed
 * ones, and every card of the wild rank. A run without them is pure. It takes a pure run and one
 * more run for the other groups to count.
 */
export type Kind = 'pure' | 'run' | 'set';
export interface Meld {
	kind: Kind;
	cards: number[];
}
export interface Arranged {
	melds: Meld[];
	/** What's in no group. */
	loose: number[];
	/** What the hand counts against its player. */
	points: number;
	/** Everything is in a group, as it has to be to win. */
	done: boolean;
	/** With a card too many: the one to throw away. */
	spare: number | null;
}
export const WORST = 80;

export const isWild = (card: number, wild: number | null) => card === JOKER || (wild !== null && rankOf(card) === wild);
/** Aces, kings, queens and jacks are 10, jokers nothing. */
export const pointsOf = (card: number, wild: number | null) => (isWild(card, wild) ? 0 : Math.min(10, rankOf(card) + 2));
const sum = (cards: number[], wild: number | null) => cards.reduce((all, card) => all + pointsOf(card, wild), 0);

/** Where cards of a suit are in a row of `size`, with room for jokers between; an ace is first or last. */
function inRow(cards: number[], size: number): { start: number; at: number[] } | null {
	if (new Set(cards.map(suitOf)).size > 1) return null;
	for (const ace of [12, -1]) {
		const at = cards.map((card) => (rankOf(card) === 12 ? ace : rankOf(card)));
		const [least, most] = [Math.min(...at), Math.max(...at)];
		if (new Set(at).size === at.length && most - least < size) return { start: Math.max(-1, Math.min(least, 13 - size)), at };
	}
	return null;
}

/** What three to five cards make together, in the order to show them; null if nothing. */
export function meldOf(cards: number[], wild: number | null): Meld | null {
	const size = cards.length;
	if (!cards.includes(JOKER)) {
		const row = inRow(cards, size);
		if (row) return { kind: 'pure', cards: cards.map((card, i) => ({ card, at: row.at[i] })).sort((a, b) => a.at - b.at).map(({ card }) => card) };
	}
	const natural = cards.filter((card) => !isWild(card, wild));
	const jokers = cards.filter((card) => isWild(card, wild));
	const row = natural.length ? inRow(natural, size) : { start: 0, at: [] };
	if (row) {
		const left = [...jokers];
		return { kind: 'run', cards: Array.from({ length: size }, (_, i) => natural[row.at.indexOf(row.start + i)] ?? left.pop() ?? JOKER) };
	}
	if (size < 5 && new Set(natural.map(rankOf)).size === 1 && new Set(natural.map(suitOf)).size === natural.length) return { kind: 'set', cards: [...natural.sort((a, b) => a - b), ...jokers] };
	return null;
}

/** `spare`: there's a card too many, to be thrown away. */
export function arrange(hand: number[], wild: number | null, spare = false): Arranged {
	const cards = [...hand].sort((a, b) => a - b);
	const all = (1 << cards.length) - 1;
	/** Every group there could be, by its first card. Longer runs are two of these. */
	const groups: { mask: number; meld: Meld }[][] = cards.map(() => []);
	const choose = (from: number, chosen: number[]) => {
		if (chosen.length > 2) {
			const meld = meldOf(chosen.map((i) => cards[i]), wild);
			if (meld) groups[chosen[0]].push({ mask: chosen.reduce((mask, i) => mask | (1 << i), 0), meld });
		}
		if (chosen.length < 5) for (let i = from; i < cards.length; i++) choose(i + 1, [...chosen, i]);
	};
	choose(0, []);

	/** Points first; then, as jokers are worth none, how many cards are in no group. */
	const LOOSE = 16;
	interface Way {
		cost: number;
		/** The first card's part in it, and what's left after. */
		meld: Meld | null;
		spare: boolean;
		next: number;
	}
	/** The least the cards in `mask` can cost. `strict`: only with the runs it takes. */
	const solve = (strict: boolean) => {
		const known = new Map<number, Way>();
		const key = (mask: number, pure: boolean, runs: number, free: boolean) => ((mask * 3 + runs) * 2 + Number(pure)) * 2 + Number(free);
		const go = (mask: number, pure: boolean, runs: number, free: boolean): number => {
			if (mask === 0) return free || (strict && !(pure && runs > 1)) ? Infinity : 0;
			const at = key(mask, pure, runs, free);
			const found = known.get(at);
			if (found) return found.cost;
			const first = 31 - Math.clz32(mask & -mask);
			const rest = mask & (mask - 1);
			let way: Way = { cost: LOOSE * pointsOf(cards[first], wild) + 1 + go(rest, pure, runs, free), meld: null, spare: false, next: key(rest, pure, runs, free) };
			const consider = (cost: number, meld: Meld | null, next: number) => {
				if (cost < way.cost) way = { cost, meld, spare: !meld, next };
			};
			if (free) consider(go(rest, pure, runs, false), null, key(rest, pure, runs, false));
			for (const { mask: group, meld } of groups[first]) {
				if ((group & mask) !== group) continue;
				const [nowPure, nowRuns] = [pure || meld.kind === 'pure', Math.min(2, runs + (meld.kind === 'set' ? 0 : 1))];
				consider(go(mask & ~group, nowPure, nowRuns, free), meld, key(mask & ~group, nowPure, nowRuns, free));
			}
			known.set(at, way);
			return way.cost;
		};
		const points = Math.floor(go(all, false, 0, spare) / LOOSE);
		const melds: Meld[] = [];
		const loose: number[] = [];
		let thrown: number | null = null;
		let mask = all;
		for (let way = known.get(key(all, false, 0, spare)); way; way = known.get(way.next)) {
			const card = cards[31 - Math.clz32(mask & -mask)];
			if (way.meld) melds.push(way.meld);
			else if (way.spare) thrown = card;
			else loose.push(card);
			mask = Math.floor(way.next / 12);
		}
		return { points, melds, loose, spare: thrown };
	};
	const order: Kind[] = ['pure', 'run', 'set'];
	const sorted = (melds: Meld[]) => melds.sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind));
	const strict = solve(true);
	if (strict.points < Infinity) return { ...strict, melds: sorted(strict.melds), points: Math.min(WORST, strict.points), done: strict.loose.length === 0 };
	// Not enough runs: a pure one counts, the rest is against them. Shown is still what goes together.
	const loosely = solve(false);
	const kept = spare && loosely.spare !== null ? cards.toSpliced(cards.indexOf(loosely.spare), 1) : cards;
	const best = Math.max(0, ...groups.flat().filter(({ meld }) => meld.kind === 'pure').map(({ meld }) => sum(meld.cards, wild)));
	return { ...loosely, melds: sorted(loosely.melds), points: Math.min(WORST, Math.max(0, sum(kept, wild) - best)), done: false };
}
