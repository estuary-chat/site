import { among, isRaw, must, whole } from '../lib/check.ts';
import { chance } from '../lib/chance.ts';
import { best, compare } from '../lib/cards.ts';
import { hash, isReady, keysTo, lacking, newDeck, open, peek, shuffler, takeKeys, takeTurn, turnAt, type Deck } from '../lib/deck.ts';
import { matches, type Game, type GameOp, type Games, type Result, type Started } from '../lib/matches.ts';
import type { Meta } from '../lib/types.ts';

/*
 * Texas hold'em for 2 to 8, no limit, with play chips: whoever ends up with all of them wins.
 *
 * The deck is lib/deck.ts's, so the players' apps have things to do by themselves (`duty`): shuffle,
 * and hand over keys to the others' cards, to the shared ones when they're due, and at the end to
 * their own. Whoever folds hands over their keys to the shared cards, and isn't needed any more.
 * While a hand is played, the deck for the next one is shuffled.
 */
const MINUTE = 60_000;
export const CHIPS = [500, 1000, 2000, 5000];
export const BLINDS = [10, 20, 50, 100];
export const WAITS = [1, 3, 10, 720];
/** Shared cards there are by each street: none, the flop, the turn, the river. */
const SHARED = [0, 3, 4, 5];

export interface Options {
	/** What everyone starts with. */
	chips: number;
	/** The big blind. */
	blind: number;
	/** After how many hands the blinds double; 0 for never. */
	up: number;
	/** Minutes someone may take. */
	wait: number;
}
export interface Seat {
	chips: number;
	/** Gone for now: not dealt in until they're back. */
	away: boolean;
	/** Left for good, or out of chips. */
	out: boolean;
	/** In this hand, and not folded. */
	in: boolean;
	/** Whether they had their say since the last raise. */
	said: boolean;
	/** Put in on this street, and in the whole hand. */
	bet: number;
	put: number;
	/** What they did last. */
	did: string;
	/** Their cards, once shown. */
	cards: number[] | null;
}
export interface Ended {
	/** What each player got back or won. */
	won: number[];
	/** The value of each hand that was shown. */
	hands: (number[] | null)[];
	/** Taken back: a card was missing or wrong. */
	void: boolean;
	/** Whoever left, when that's why. */
	gone?: number[];
}
/** What's told of the hand before: who won it and how much, and the best hand, if any was shown. */
export interface Before {
	seats: number[];
	won: number;
	hand: number[] | null;
}
export interface Data {
	seats: Seat[];
	/** The number of the hand. */
	hand: number;
	button: number;
	big: number;
	/** Decks there have been, for their names. */
	decks: number;
	deck: Deck;
	/** For the next hand. */
	next: Deck | null;
	/** shuffling; betting; turning shared cards; showing hands; over, before the next hand */
	st: 'deck' | 'bet' | 'turn' | 'show' | 'over';
	street: number;
	board: number[];
	/** Whose turn it is to bet. */
	turn: number;
	/** The least a raise has to add. */
	raise: number;
	ended: Ended | null;
	/** Games from before there was any lack it. */
	before?: Before | null;
}
export type Move =
	| { fold: true; keys: Record<string, string> }
	| { call: true }
	/** To so much on this street. */
	| { raise: number }
	/** By itself, for the deck called `deck`. */
	| { deck: string; cards: string }
	| { deck: string; keys: Record<string, string> }
	/** Their own cards can't be opened, as these keys to them show. */
	| { deck: string; broken: Record<string, string> }
	/** The hand after this one. */
	| { go: number }
	| { back: true };
export type State = Games<Data, Options, Result>;
export type Op = GameOp<Options, Move>;
export type Playing = Started<Data, Options, Result>;

const seatOf = (match: Playing, user: string) => match.pl.indexOf(user);
const present = (d: Data) => d.seats.map((_, seat) => seat).filter((seat) => !d.seats[seat].out && !d.seats[seat].away && d.seats[seat].chips > 0);
const inHand = (d: Data) => d.seats.map((_, seat) => seat).filter((seat) => d.seats[seat].in);
export const pot = (d: Data) => d.seats.reduce((sum, seat) => sum + seat.put, 0);
export const highest = (d: Data) => Math.max(...d.seats.map((seat) => seat.bet));
/** Who won a hand and how much, the most first; those who only got their own bet back didn't. */
export function winners({ won, void: back }: Ended): Before['seats'] {
	return back ? [] : won.flatMap((sum, seat) => (sum > 0 ? [seat] : [])).sort((a, b) => won[b] - won[a]);
}
export const toCall = (d: Data, seat: number) => Math.min(highest(d) - d.seats[seat].bet, d.seats[seat].chips);
/** The least one may raise to, and the most; null if they can only call. */
export function raises(d: Data, seat: number): [least: number, most: number] | null {
	const { chips, bet, said } = d.seats[seat];
	const most = chips + bet;
	const top = highest(d);
	// After an all-in for less than a full raise, those who had their say can't raise again.
	if (most <= top || said || inHand(d).filter(canBet(d)).length < 2) return null;
	return [Math.min(top + d.raise, most), most];
}

/** What a player promises on joining, so that only the device with their secret plays for them. */
export const promiseOf = (secret: string) => hash('poker', secret);

/** Places in the deal: two for each player in the order they shuffled, then the shared ones. */
export const placesOf = (match: Playing, seat: number) => {
	const at = match.d.deck.who.indexOf(match.pl[seat]);
	return at < 0 ? [] : [2 * at, 2 * at + 1];
};
const sharedPlaces = (deck: Deck, upTo = 5) => Array.from({ length: upTo }, (_, i) => 2 * deck.who.length + i);

function after(d: Data, seat: number, fits: (seat: number) => boolean) {
	for (let step = 1; step <= d.seats.length; step++) {
		const other = (seat + step) % d.seats.length;
		if (fits(other)) return other;
	}
	return seat;
}
const deckFor = (match: Playing) => {
	const who = present(match.d).map((seat) => match.pl[seat]);
	return newDeck(`${match.id} ${++match.d.decks}`, who, 2 * who.length + 5);
};
const canBet = (d: Data) => (seat: number) => d.seats[seat].in && d.seats[seat].chips > 0;

function put(d: Data, seat: number, amount: number) {
	const each = d.seats[seat];
	const paid = Math.min(amount, each.chips);
	each.chips -= paid;
	each.bet += paid;
	each.put += paid;
}

/** The deck is ready: the blinds, and the first to bet. */
function deal(match: Playing) {
	const { d } = match;
	const dealt = (seat: number) => d.deck.who.includes(match.pl[seat]);
	d.seats.forEach((each, seat) => Object.assign(each, { in: dealt(seat), said: false, bet: 0, put: 0, did: '', cards: null }));
	d.button = after(d, d.button, dealt);
	const [first] = d.ended ? winners(d.ended) : [];
	const before: Before | null = d.ended && first !== undefined ? { seats: winners(d.ended).filter((seat) => d.ended?.won[seat] === d.ended?.won[first]), won: d.ended.won[first], hand: d.ended.hands[first] } : null;
	Object.assign(d, { st: 'bet', street: 0, board: [], raise: d.big, ended: null, before });
	// With two, the button has the small blind and bets first.
	const small = d.deck.who.length === 2 ? d.button : after(d, d.button, dealt);
	const big = after(d, small, dealt);
	put(d, small, d.big / 2);
	put(d, big, d.big);
	for (const seat of [small, big]) d.seats[seat].did = d.seats[seat].chips ? 'Blind' : 'All in';
	d.next = present(d).length > 1 ? deckFor(match) : null;
	d.turn = big;
	onward(match);
}

/** After someone had their say: the next one, the next street, or the end. */
function onward(match: Playing) {
	const { d } = match;
	const left = inHand(d);
	if (left.length === 1) return settle(match);
	const top = highest(d);
	const waiting = (seat: number) => canBet(d)(seat) && (d.seats[seat].bet < top || (!d.seats[seat].said && left.filter(canBet(d)).length > 1));
	if (left.some(waiting)) {
		d.turn = after(d, d.turn, waiting);
		return;
	}
	for (const each of d.seats) {
		Object.assign(each, { bet: 0, said: false });
		if (each.in && each.chips > 0) each.did = '';
	}
	d.raise = d.big;
	if (d.street === 3) d.st = 'show';
	else {
		// All that's left to come at once, when nobody can bet any more.
		d.street = left.filter(canBet(d)).length > 1 ? d.street + 1 : 3;
		d.st = 'turn';
	}
	unlock(match);
}

/** Goes on as soon as everyone's keys are there. */
function unlock(match: Playing) {
	const { d } = match;
	if (d.st === 'turn') {
		const places = sharedPlaces(d.deck, SHARED[d.street]).slice(d.board.length);
		if (lacking(d.deck, places).length) return;
		for (const place of places) {
			const card = open(d.deck, place);
			if (card === null || d.board.includes(card)) return takeBack(match, []);
			d.board.push(card);
		}
		d.st = 'bet';
		// The first after the button; `onward` goes to the next street if nobody can bet.
		d.turn = d.button;
		onward(match);
	} else if (d.st === 'show') {
		for (const seat of inHand(d)) {
			const places = placesOf(match, seat);
			if (d.seats[seat].cards || lacking(d.deck, places).length) continue;
			const cards = places.map((place) => open(d.deck, place)).filter((card) => card !== null);
			const seen = [...d.board, ...d.seats.flatMap((each) => each.cards ?? [])];
			// Theirs to have said before betting on it.
			if (new Set([...seen, ...cards]).size !== seen.length + 2) return drop(match, seat);
			d.seats[seat].cards = cards;
		}
		if (inHand(d).every((seat) => d.seats[seat].cards)) settle(match);
	}
}

/** Shares out what's in the pot, part by part: nobody wins more from someone than they put in. */
export function settle(match: Playing) {
	const { d } = match;
	const left = inHand(d);
	// What nobody matched goes back first: it was never at stake, so it isn't won.
	const [most, second] = d.seats.map((each) => each.put).sort((a, b) => b - a);
	const over = d.seats.find((each) => each.in && each.put === most);
	if (over && most > second) {
		over.chips += most - second;
		over.put = second;
	}
	const won = d.seats.map(() => 0);
	const hands = d.seats.map(({ cards, in: playing }) => (playing && cards ? best([...cards, ...d.board]).value : null));
	let done = 0;
	for (const level of [...new Set(d.seats.map((each) => each.put))].sort((a, b) => a - b)) {
		if (level === 0) continue;
		const part = d.seats.reduce((sum, each) => sum + Math.max(0, Math.min(each.put, level) - done), 0);
		done = level;
		const able = left.filter((seat) => d.seats[seat].put >= level);
		// Put in by someone who folded, beyond what anyone left matched.
		const among = able.length ? able : left;
		const top = among.map((seat) => hands[seat] ?? []).reduce((a, b) => (compare(a, b) >= 0 ? a : b));
		const winners = among.filter((seat) => compare(hands[seat] ?? [], top) === 0);
		// Chips that don't divide go to the first after the button.
		winners.sort((a, b) => ((a - d.button - 1 + won.length) % won.length) - ((b - d.button - 1 + won.length) % won.length));
		winners.forEach((seat, i) => (won[seat] += Math.floor(part / winners.length) + (i < part % winners.length ? 1 : 0)));
	}
	finish(match, { won, hands, void: false });
}

/** The hand can't be finished. Everyone gets back what they put in; what those `gone` did goes to who's left. */
function takeBack(match: Playing, gone: number[]) {
	const { d } = match;
	const won = d.seats.map((each, seat) => (gone.includes(seat) ? 0 : each.put));
	const left = inHand(d).filter((seat) => !gone.includes(seat));
	const lost = gone.reduce((sum, seat) => sum + d.seats[seat].put, 0);
	const to = left.length ? left : gone;
	to.forEach((seat, i) => (won[seat] += Math.floor(lost / to.length) + (i < lost % to.length ? 1 : 0)));
	finish(match, { won, hands: d.seats.map(() => null), void: true, gone });
}

function finish(match: Playing, ended: Ended) {
	const { d } = match;
	d.seats.forEach((each, seat) => {
		each.chips += ended.won[seat];
		each.bet = each.put = 0;
		each.in = false;
		if (each.chips === 0) each.out = true;
	});
	Object.assign(d, { st: 'over', ended });
	over(match);
}

/** Ends the match when nobody's left to play against. */
function over(match: Playing) {
	const left = match.d.seats.map((_, seat) => seat).filter((seat) => !match.d.seats[seat].out);
	if (left.length === 1) match.res = { win: match.pl[left[0]] };
}

/** The next hand, with who's here. */
function begin(match: Playing) {
	const { d, o } = match;
	const here = present(d);
	must(here.length > 1);
	d.hand++;
	d.big = o.blind * (o.up ? 2 ** Math.min(20, Math.floor((d.hand - 1) / o.up)) : 1);
	const who = here.map((seat) => match.pl[seat]);
	d.deck = d.next && d.next.who.join() === who.join() ? d.next : deckFor(match);
	d.next = null;
	d.st = 'deck';
	if (isReady(d.deck)) deal(match);
}

/** Who everyone's waiting for: to shuffle, for a key, or to bet. */
export function awaited(match: Playing): string[] {
	const { d } = match;
	if (d.st === 'deck') return [shuffler(d.deck) ?? match.pl[0]];
	if (d.st === 'turn') return lacking(d.deck, sharedPlaces(d.deck, SHARED[d.street]).slice(d.board.length));
	if (d.st === 'show') return inHand(d).filter((seat) => !d.seats[seat].cards).map((seat) => match.pl[seat]);
	if (d.st === 'over') return present(d).map((seat) => match.pl[seat]);
	const keys = lacking(d.deck, placesOf(match, d.turn)).filter((user) => user !== match.pl[d.turn]);
	return keys.length ? keys : [match.pl[d.turn]];
}

/** What a player's app has to do by itself now, if anything. Shuffling takes it a moment. */
export function duty(match: Playing, user: string, secret: string): Move | null {
	const { d } = match;
	const seat = seatOf(match, user);
	if (match.st !== 'on' || seat < 0 || match.k?.[user] !== promiseOf(secret)) return null;
	if (d.st === 'deck') return shuffler(d.deck) === user ? { deck: d.deck.id, cards: turnAt(d.deck, secret) } : null;
	if (d.deck.who.includes(user) && d.st !== 'over') {
		const due = d.deck.keys.map((_, place) => place).filter((place) => !(user in d.deck.keys[place]) && mayOpen(match, user, place));
		if (due.length) return { deck: d.deck.id, keys: keysTo(d.deck, secret, due) };
		const mine = placesOf(match, seat);
		if (d.st === 'bet' && d.seats[seat].in && !lacking(d.deck, mine).some((other) => other !== user) && !(user in d.deck.keys[mine[0]]) && !peek(d.deck, user, secret, mine))
			return { deck: d.deck.id, broken: keysTo(d.deck, secret, mine) };
	}
	return d.next && shuffler(d.next) === user ? { deck: d.next.id, cards: turnAt(d.next, secret) } : null;
}
/** Whether it's time for a player's key to the card at `place`: never early, or others could look. */
function mayOpen(match: Playing, user: string, place: number) {
	const { d } = match;
	const seat = seatOf(match, user);
	const shared = place - 2 * d.deck.who.length;
	if (shared >= 0) return !d.seats[seat].in || (d.st === 'turn' && shared < SHARED[d.street]) || shared < d.board.length;
	return !placesOf(match, seat).includes(place) || (d.st === 'show' && d.seats[seat].in);
}
/** For folding: the keys to the shared cards still to come. */
export const partingKeys = (match: Playing, user: string, secret: string) =>
	isReady(match.d.deck) ? keysTo(match.d.deck, secret, sharedPlaces(match.d.deck).filter((place) => !(user in match.d.deck.keys[place]))) : {};

/** Takes someone out of the hand. If the shared cards can't be opened without them, it ends there. */
function drop(match: Playing, seat: number) {
	const { d } = match;
	const each = d.seats[seat];
	if (d.st === 'deck' || d.st === 'over') return;
	const needed = d.deck.who.includes(match.pl[seat]) && lacking(d.deck, [...sharedPlaces(d.deck).slice(d.board.length), ...inHand(d).filter((other) => other !== seat).flatMap((other) => placesOf(match, other))]).includes(match.pl[seat]);
	const wasIn = each.in;
	each.in = false;
	if (inHand(d).length <= 1) settle(match);
	else if (needed) {
		each.in = wasIn;
		takeBack(match, [seat]);
	} else if (d.st !== 'bet') unlock(match);
	else if (d.turn === seat) onward(match);
}

export const game: Game<Data, Options> = {
	min: 2,
	max: 8,
	// Between hands anyone can go on.
	lateAfter: (match) => (match.d.st === 'over' ? Infinity : match.o.wait * MINUTE),
	options: ({ chips = 1000, blind = 20, up = 10, wait = 3 }) => ({ chips: among(chips, CHIPS), blind: among(blind, BLINDS), up: among(up, [0, 5, 10, 20]), wait: among(wait, WAITS) }),
	promise(value) {
		must(typeof value === 'string' && /^[0-9a-f]{64}$/.test(value));
		return value;
	},
	start(match, { id }) {
		const seats = match.pl.map((): Seat => ({ chips: match.o.chips, away: false, out: false, in: false, said: false, bet: 0, put: 0, did: '', cards: null }));
		return { seats, hand: 1, button: chance(id, seats.length), big: match.o.blind, decks: 0, deck: newDeck(`${match.id} 0`, match.pl, 2 * seats.length + 5), next: null, st: 'deck', street: 0, board: [], turn: 0, raise: match.o.blind, ended: null };
	},
	turn: (match) => awaited(match)[0] ?? match.pl[0],
	act(match, op, { sender }) {
		const { d } = match;
		const seat = seatOf(match, sender);
		must(d.st === 'bet' && d.turn === seat);
		const each = d.seats[seat];
		if (op.fold) {
			takeKeys(d.deck, sender, op.keys, (place) => place >= 2 * d.deck.who.length);
			each.did = 'Fold';
			drop(match, seat);
			return;
		}
		if (op.call) {
			const more = toCall(d, seat);
			put(d, seat, more);
			each.did = more === 0 ? 'Check' : each.chips === 0 ? 'All in' : 'Call';
		} else {
			const range = raises(d, seat);
			must(range);
			const to = whole(op.raise, ...range);
			const by = to - highest(d);
			put(d, seat, to - each.bet);
			// Only a full raise lets the others raise again.
			if (by >= d.raise) {
				d.raise = by;
				for (const other of d.seats) other.said = false;
			}
			each.did = each.chips === 0 ? 'All in' : by === to ? `Bet ${to}` : `Raise to ${to}`;
		}
		each.said = true;
		onward(match);
	},
	also(match, op, { sender, id }: Meta) {
		const { d } = match;
		const seat = seatOf(match, sender);
		if (op.back) {
			must(d.seats[seat].away && !d.seats[seat].out);
			d.seats[seat].away = false;
		} else if (op.go !== undefined) {
			must(d.st === 'over' && op.go === d.hand);
			begin(match);
		} else if (typeof op.cards === 'string') {
			must(id);
			const deck = [d.st === 'deck' ? d.deck : null, d.next].find((other) => other?.id === op.deck);
			must(deck);
			takeTurn(deck, sender, op.cards, id);
			if (deck === d.deck && isReady(deck)) deal(match);
		} else if (op.broken) {
			const mine = placesOf(match, seat);
			must(op.deck === d.deck.id && d.st === 'bet' && d.seats[seat].in && !lacking(d.deck, mine).some((user) => user !== sender));
			takeKeys(d.deck, sender, op.broken, (place) => mine.includes(place));
			must(!lacking(d.deck, mine).length && mine.some((place) => open(d.deck, place) === null));
			takeBack(match, []);
		} else {
			must(op.deck === d.deck.id && isRaw(op.keys) && d.st !== 'deck' && d.st !== 'over');
			takeKeys(d.deck, sender, op.keys, (place) => mayOpen(match, sender, place));
			unlock(match);
		}
	},
	quit(match, user) {
		const { d } = match;
		const seat = seatOf(match, user);
		must(!d.seats[seat].out);
		leave(match, seat);
		d.seats[seat].out = true;
		d.seats[seat].did = 'Left';
		over(match);
	},
	/** Gone too long: out of this hand, and not dealt in again before they're back. */
	late(match, user) {
		const { d } = match;
		must(d.st !== 'over');
		const seat = seatOf(match, user);
		leave(match, seat);
		d.seats[seat].did = 'Away';
		if (!match.res && present(d).length < 2) match.res = { win: match.pl[present(d)[0] ?? 0], why: 'late' };
	}
};
function leave(match: Playing, seat: number) {
	const { d } = match;
	d.seats[seat].away = true;
	drop(match, seat);
	const user = match.pl[seat];
	if (match.res) return;
	const enough = present(d).length > 1;
	// Decks they were to shuffle are no use now.
	if (d.next?.who.includes(user)) d.next = enough ? deckFor(match) : null;
	if (d.st !== 'deck') return;
	if (enough) d.deck = deckFor(match);
	// Nobody to deal to, until someone's back.
	else Object.assign(d, { st: 'over', ended: null });
}

const table = matches(game);
export const { initial, reduce, isLate, hasRoom } = table;
