/*
 * Playing cards as numbers: 0 to 12 are the clubs from 2 to ace, then the diamonds, hearts and
 * spades. 52 is a joker.
 */
export const JOKER = 52;
export const rankOf = (card: number) => card % 13;
export const suitOf = (card: number) => Math.floor(card / 13);
export const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
export const SUITS = ['♣', '♦', '♥', '♠'];
const NAMES = ['two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'jack', 'queen', 'king', 'ace'];
const SUIT_NAMES = ['clubs', 'diamonds', 'hearts', 'spades'];
export const nameOf = (card: number) => (card === JOKER ? 'joker' : `${NAMES[rankOf(card)]} of ${SUIT_NAMES[suitOf(card)]}`);
const many = (rank: number) => (rank === 4 ? 'sixes' : `${NAMES[rank]}s`);

/** How good five cards are at poker: the kind of hand, then the ranks that decide between equals. */
function rate(cards: number[]) {
	const ranks = cards.map(rankOf).sort((a, b) => b - a);
	const flush = cards.every((card) => suitOf(card) === suitOf(cards[0]));
	// The most frequent first, then the highest.
	const groups = [...Map.groupBy(ranks, (rank) => rank)].map(([rank, all]) => ({ rank, count: all.length })).sort((a, b) => b.count - a.count || b.rank - a.rank);
	const order = groups.map(({ rank }) => rank);
	const [first, second] = groups.map(({ count }) => count);
	// An ace can also be the one below two.
	const wheel = ranks.join() === '12,3,2,1,0';
	const straight = first === 1 && (ranks[0] - ranks[4] === 4 || wheel);
	const kind = straight && flush ? 8 : first === 4 ? 7 : first === 3 && second === 2 ? 6 : flush ? 5 : straight ? 4 : first === 3 ? 3 : first === 2 && second === 2 ? 2 : first === 2 ? 1 : 0;
	return [kind, ...(wheel ? [3] : order)];
}
export function compare(a: number[], b: number[]) {
	for (let i = 0; i < Math.max(a.length, b.length); i++) if (a[i] !== b[i]) return (a[i] ?? 0) - (b[i] ?? 0);
	return 0;
}

export interface Hand {
	value: number[];
	/** The five cards that make it. */
	cards: number[];
}
/** The best five of up to seven cards. */
export function best(cards: number[]): Hand {
	let found: Hand | null = null;
	const choose = (from: number, chosen: number[]) => {
		if (chosen.length === 5) {
			const value = rate(chosen);
			if (!found || compare(value, found.value) > 0) found = { value, cards: chosen };
			return;
		}
		for (let i = from; i < cards.length; i++) choose(i + 1, [...chosen, cards[i]]);
	};
	choose(0, []);
	return found ?? { value: [], cards: [] };
}

/** What a hand is called; also for two cards, before there are five. */
export function called([kind, first, second]: number[]) {
	switch (kind) {
		case 8:
			return first === 12 ? 'Royal flush' : 'Straight flush';
		case 7:
			return `Four ${many(first)}`;
		case 6:
			return `Full house, ${many(first)} and ${many(second)}`;
		case 5:
			return 'Flush';
		case 4:
			return `Straight to the ${NAMES[first]}`;
		case 3:
			return `Three ${many(first)}`;
		case 2:
			return `Two pair, ${many(first)} and ${many(second)}`;
		case 1:
			return `Pair of ${many(first)}`;
		default:
			return `${NAMES[first][0].toUpperCase()}${NAMES[first].slice(1)} high`;
	}
}
export const pairOrHigh = ([a, b]: number[]) => called(rankOf(a) === rankOf(b) ? [1, rankOf(a)] : [0, Math.max(rankOf(a), rankOf(b))]);
