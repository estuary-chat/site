import { hmac } from '@noble/hashes/hmac.js';
import { sha256, sha512 } from '@noble/hashes/sha2.js';
import { bytesToHex, concatBytes, utf8ToBytes } from '@noble/hashes/utils.js';
import { ristretto255, ristretto255_hasher } from '@noble/curves/ed25519.js';
import { must } from './check.ts';
import { draw } from './chance.ts';

/*
 * A deck nobody can look into, in a room where everyone can read everything ("mental poker", by
 * Shamir, Rivest and Adleman, here on an elliptic curve).
 *
 * A card is a point on the curve, and a lock is a secret number it's multiplied by; locks come off
 * in any order. First each player in turn shuffles the deck and puts one lock on all of it. Then
 * each in turn takes that off again and puts one of their own on every card. So every card has a
 * lock from every player, and nobody knows where any card went. A card opens to whoever has all of
 * its keys: for someone's own cards the others publish theirs, and the last key stays with them.
 *
 * Which place in the deck is whose comes from the ID of the last event, so putting a card
 * somewhere on purpose is no use. With each lock comes its fingerprint (as much of a fixed point),
 * so a key that doesn't fit is refused. A card that was tampered with opens to nothing (`open`
 * gives null), and the game takes the hand back.
 */
const { Point } = ristretto255;
const { Fn } = Point;
type Card = InstanceType<typeof Point>;
export const CARDS = 52;
/** Characters of a card or a key: 32 bytes. */
const SIZE = 64;

export interface Deck {
	/** Different for every deck: what everyone's locks follow from. */
	id: string;
	/** Who shuffles, in turn. */
	who: string[];
	/** How many cards the hand can use. */
	need: number;
	/** How many turns there have been, of two for each player. */
	pass: number;
	cards: string;
	/** The fingerprints of each player's locks. */
	locks: Record<string, string>;
	/** Once it's ready: the places in the deck, in the order they're dealt. */
	order: number[];
	/** For each card dealt, the keys given out. */
	keys: Record<string, string>[];
}

const text = (value: string) => utf8ToBytes(value);
/** What a card is as a point: nobody knows how one is a multiple of another. */
const faces = Array.from({ length: CARDS }, (_, card) => ristretto255_hasher.hashToCurve(text(`estuary card ${card}`)));
const known = new Map(faces.map((point, card) => [point.toHex(), card]));

const split = (cards: string) => Array.from({ length: cards.length / SIZE }, (_, i) => cards.slice(i * SIZE, (i + 1) * SIZE));
const lockAll = (points: Card[], lock: bigint) => points.map((point) => point.multiplyUnsafe(lock));

/** A lock of a player's: a number that follows from their secret, the deck and what it's for. */
function lockOf(secret: string, deck: Deck, what: string) {
	const key = text(secret);
	const wide = hmac(sha512, key, text(`${deck.id} ${what}`));
	return Fn.create(BigInt(`0x${bytesToHex(wide)}`) % (Fn.ORDER - 1n) + 1n);
}
const shuffleLock = (secret: string, deck: Deck) => lockOf(secret, deck, 'shuffle');
const cardLock = (secret: string, deck: Deck, place: number) => lockOf(secret, deck, `card ${place}`);

/** Numbers below `count` in an order only who knows the secret can tell. */
function shuffled(secret: string, deck: Deck, count: number) {
	const keys = Array.from({ length: count }, (_, i) => bytesToHex(hmac(sha256, text(secret), text(`${deck.id} order ${i}`))));
	return keys.map((_, i) => i).sort((a, b) => (keys[a] < keys[b] ? -1 : 1));
}

export const newSecret = () => bytesToHex(crypto.getRandomValues(new Uint8Array(32)));
export const newDeck = (id: string, who: string[], need: number): Deck => ({ id, who, need, pass: 0, cards: '', locks: {}, order: [], keys: [] });
export const isReady = (deck: Deck) => deck.pass === 2 * deck.who.length;
/** Who has to shuffle or lock it next. */
export const shuffler = (deck: Deck) => (isReady(deck) ? null : deck.who[deck.pass % deck.who.length]);

/** A player's turn at the deck: what they send. The second time, their locks' fingerprints are after the cards. */
export function turnAt(deck: Deck, secret: string) {
	const lock = shuffleLock(secret, deck);
	if (deck.pass < deck.who.length) {
		const points = lockAll(deck.pass ? split(deck.cards).map((card) => Point.fromHex(card)) : faces, lock);
		return shuffled(secret, deck, CARDS).map((from) => points[from].toHex()).join('');
	}
	const off = Fn.inv(lock);
	const locks = Array.from({ length: deck.need }, (_, place) => cardLock(secret, deck, place));
	const cards = split(deck.cards)
		.slice(0, deck.need)
		.map((card, place) => Point.fromHex(card).multiplyUnsafe(Fn.mul(off, locks[place])));
	return [...cards, ...locks.map((lock) => Point.BASE.multiply(lock))].map((point) => point.toHex()).join('');
}

/** Takes a player's turn at the deck, or throws. */
export function takeTurn(deck: Deck, user: string, cards: unknown, event: string) {
	must(shuffler(deck) === user && typeof cards === 'string');
	const second = deck.pass >= deck.who.length;
	const count = second ? 2 * deck.need : CARDS;
	must(cards.length === count * SIZE && /^[0-9a-f]+$/.test(cards));
	const all = split(cards);
	must(new Set(all).size === count && all.every((card) => !Point.fromHex(card).is0()));
	if (second) deck.locks[user] = cards.slice(deck.need * SIZE);
	deck.cards = second ? cards.slice(0, deck.need * SIZE) : cards;
	deck.pass++;
	if (!isReady(deck)) return;
	deck.order = draw(`${event} deal`, deck.need, deck.need);
	deck.keys = deck.order.map(() => ({}));
}

/** A player's keys to the cards dealt at `places`. */
export const keysTo = (deck: Deck, secret: string, places: number[]) => Object.fromEntries(places.map((place) => [place, Fn.toBytes(cardLock(secret, deck, deck.order[place])).toHex()]));

/** Takes keys that fit, for the cards `may` allows, or throws. */
export function takeKeys(deck: Deck, user: string, keys: unknown, may: (place: number) => boolean) {
	must(isReady(deck) && deck.who.includes(user) && typeof keys === 'object' && keys !== null);
	for (const [name, key] of Object.entries(keys)) {
		const place = Number(name);
		must(deck.keys[place] && may(place) && typeof key === 'string' && /^[0-9a-f]{64}$/.test(key));
		// Once given it stays.
		if (user in deck.keys[place]) continue;
		const lock = numberIn(key);
		must(Fn.isValidNot0(lock) && Point.BASE.multiply(lock).toHex() === split(deck.locks[user])[deck.order[place]]);
		deck.keys[place][user] = key;
	}
}
const numberIn = (key: string) => BigInt(`0x${key.match(/../g)?.reverse().join('')}`);

/** Whose keys to the cards at `places` are still missing. */
export const lacking = (deck: Deck, places: number[]) => deck.who.filter((user) => places.some((place) => !(user in (deck.keys[place] ?? {}))));

/** The card at `place`; null if it isn't one. All its keys have to be there, or be in `own`. */
export function open(deck: Deck, place: number, own: Record<string, string> = {}) {
	const keys = { ...deck.keys[place], ...own };
	const lock = deck.who.reduce((product, user) => Fn.mul(product, numberIn(keys[user])), 1n);
	const face = Point.fromHex(split(deck.cards)[deck.order[place]]).multiplyUnsafe(Fn.inv(lock));
	return known.get(face.toHex()) ?? null;
}

/** What someone's own cards are, with the key only they have; null while others' keys are missing, or if one was tampered with. */
export function peek(deck: Deck, user: string, secret: string, places: number[]) {
	if (!isReady(deck) || lacking(deck, places).some((other) => other !== user)) return null;
	const own = keysTo(deck, secret, places);
	const cards = places.map((place) => open(deck, place, { [user]: own[place] }));
	return cards.every((card) => card !== null) ? cards : null;
}
export const hash = (...parts: string[]) => bytesToHex(sha256(concatBytes(...parts.map((part) => text(`${part}\n`)))));
