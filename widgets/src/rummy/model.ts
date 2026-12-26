import { among, must, whole } from '../lib/check.ts';
import { chance } from '../lib/chance.ts';
import { JOKER, rankOf } from '../lib/cards.ts';
import { hash } from '../lib/deck.ts';
import { matches, type Game, type GameOp, type Games, type Result, type Started } from '../lib/matches.ts';
import { WORST, arrange, isWild } from './melds.ts';

/*
 * Indian rummy, 13 cards, for 2 to 6.
 *
 * Nobody has to be there while someone else plays. A player's cards follow from a secret on their
 * device and the ID the server gives the event: the start of the deal, or their taking a card. So
 * nobody can choose theirs or know them before, and nobody else can work them out. When a deal is
 * over everyone gives the secret, and all devices check the hand and each move in it.
 *
 * The secrets are a chain, each the hash of the one before it, given out from the end. Joining, a
 * player promises the last; the one for a deal shows it belongs there, and says nothing of the next.
 *
 * Since nobody knows what others hold, cards are dealt as if from many packs: a card isn't used up,
 * but nobody gets a third of one they have two of.
 */
const MINUTE = 60_000;
export const HAND = 13;
const LINKS = 60;
const PACKS = 2;
export const GOALS = ['one', 'three', '101', '201'] as const;
export const WAITS = [5, 60, 720, 4320];
export const DROP = { first: 20, middle: 40 };

export interface Options {
	/** Until when: one deal, three deals, or everyone but one has so many points. */
	goal: (typeof GOALS)[number];
	jokers: boolean;
	/** Minutes someone may take. */
	wait: number;
}
/** What someone did in a deal: took a hidden card (the event), took the open one, threw one away. */
type Step = { e: string } | { o: number } | { x: number };
export interface Seat {
	score: number;
	/** Left, or has too many points. */
	out: boolean;
	/** Gone for now: drops at once in every deal. */
	away: boolean;
	log: Step[];
	/** Their last known secret, and the deal it was for; what they promised is for deal 0. */
	link: string;
	of: number;
	/** What this deal cost them, once it's known. */
	points: number | null;
	dropped: boolean;
	/** Their cards, once shown. */
	hand: number[] | null;
}
export interface Data {
	deal: number;
	/** The event it was dealt with. */
	start: string;
	seats: Seat[];
	/** Who began. */
	first: number;
	turn: number;
	/** Whether they took a card. */
	drew: boolean;
	/** The open card they took, which they can't throw back at once. */
	took: number | null;
	pile: number[];
	/** The rank that's wild. */
	wild: number | null;
	/** The card that says so. */
	joker: number | null;
	st: 'play' | 'show' | 'over';
	winner: number | null;
	/** How the deal before went. Games from before there was any lack it. */
	before?: { winner: number; points: (number | null)[] } | null;
}
export type Move =
	| { draw: 'closed' | 'open' }
	| { drop: number }
	/** Everything's in groups but `last`. */
	| { show: string; last: number }
	| { fold: true }
	/** By itself, once someone has shown: the secret of this deal. */
	| { link: string }
	/** The deal after this one. */
	| { go: number }
	| { back: true };
export type State = Games<Data, Options, Result>;
export type Op = GameOp<Options, Move>;
export type Playing = Started<Data, Options, Result>;

const chain = (link: string, steps: number) => {
	for (let i = 0; i < steps; i++) link = hash('link', link);
	return link;
};
/** What to promise for a secret, and the link of it that a deal is dealt with. */
export const promiseOf = (secret: string) => chain(secret, LINKS);
export const linkFor = (secret: string, deal: number) => chain(secret, LINKS - deal);

/** The card that follows from a link and an event, for someone who has `hand`. */
function cardFrom(link: string, event: string, i: number, hand: number[], jokers: boolean) {
	for (let attempt = 0; ; attempt++) {
		const at = Number.parseInt(hash(link, event, `${i} ${attempt}`).slice(0, 12), 16) % (PACKS * (52 + Number(jokers)));
		const card = at < PACKS * 52 ? at % 52 : JOKER;
		if (hand.filter((other) => other === card).length < PACKS) return card;
	}
}
/** Someone's cards now, in the order they came; null if they threw away one they didn't have. */
export function handOf({ d, o }: Playing, seat: number, link: string): number[] | null {
	const hand: number[] = [];
	for (let i = 0; i < HAND; i++) hand.push(cardFrom(link, d.start, i, hand, o.jokers));
	for (const step of d.seats[seat].log) {
		if ('e' in step) hand.push(cardFrom(link, step.e, 0, hand, o.jokers));
		else if ('o' in step) hand.push(step.o);
		else {
			const at = hand.lastIndexOf(step.x);
			if (at < 0) return null;
			hand.splice(at, 1);
		}
	}
	return hand;
}

export const isIn = (seat: Seat) => !seat.out && !seat.dropped;
const players = (d: Data) => d.seats.map((_, seat) => seat).filter((seat) => isIn(d.seats[seat]));

function next(d: Data) {
	d.drew = false;
	d.took = null;
	do d.turn = (d.turn + 1) % d.seats.length;
	while (!isIn(d.seats[d.turn]));
}

function deal(match: Playing, event: string) {
	const { d, o } = match;
	d.before = d.winner === null ? null : { winner: d.winner, points: d.seats.map((seat) => seat.points) };
	d.deal++;
	d.start = event;
	for (const seat of d.seats) Object.assign(seat, { log: [], points: null, dropped: false, hand: null });
	const joker = o.jokers ? chance(`${event} joker`, 52) : null;
	Object.assign(d, { st: 'play', winner: null, drew: false, took: null, joker, wild: joker === null ? null : rankOf(joker), pile: [chance(`${event} open`, 52)] });
	do d.first = (d.first + 1) % d.seats.length;
	while (d.seats[d.first].out);
	d.turn = d.first;
	d.seats.forEach((seat, i) => seat.away && !seat.out && give(match, i));
	if (d.st === 'play' && !isIn(d.seats[d.turn])) next(d);
}

/** Someone drops out of the deal. */
function give(match: Playing, seat: number) {
	const { d } = match;
	const each = d.seats[seat];
	each.dropped = true;
	each.points = each.log.length ? DROP.middle : DROP.first;
	const left = players(d);
	if (left.length > 1) {
		if (d.turn === seat) next(d);
		return;
	}
	d.winner = left[0];
	d.seats[left[0]].points = 0;
	count(match);
}

/** Everyone's points are known. */
function count(match: Playing) {
	const { d, o } = match;
	d.st = 'over';
	for (const seat of d.seats) if (!seat.out) seat.score += seat.points ?? 0;
	const limit = o.goal === '101' ? 101 : o.goal === '201' ? 201 : null;
	if (limit) for (const seat of d.seats) seat.out ||= seat.score >= limit;
	over(match);
}
/** Ends the match, if that was the last deal. */
function over(match: Playing) {
	const { d, o } = match;
	const left = d.seats.map((_, seat) => seat).filter((seat) => !d.seats[seat].out);
	if (left.length === 1) match.res = { win: match.pl[left[0]] };
	// Whoever declared, even if someone else's hand counts nothing either.
	else if (d.st === 'over' && o.goal === 'one' && d.winner !== null) match.res = { win: match.pl[d.winner] };
	else if (d.st === 'over' && ((o.goal === 'three' && d.deal === 3) || d.deal === LINKS)) {
		const least = Math.min(...left.map((seat) => d.seats[seat].score));
		const best = left.filter((seat) => d.seats[seat].score === least);
		match.res = { win: best.length === 1 ? match.pl[best[0]] : null };
	}
}

/** Checks someone's secret for this deal, and gives their hand. */
function reveal(match: Playing, seat: number, link: unknown) {
	const { d } = match;
	const each = d.seats[seat];
	must(typeof link === 'string' && /^[0-9a-f]{64}$/.test(link) && chain(link, d.deal - each.of) === each.link);
	const hand = handOf(match, seat, link);
	return { hand, take: () => Object.assign(each, { link, of: d.deal, hand }) };
}

/** Who still has to show. */
const showing = (d: Data) => players(d).filter((seat) => d.seats[seat].points === null);

/** What a player's app has to do by itself: give the deal's secret, once someone has shown. */
export function duty(match: Playing, user: string, secret: string): Move | null {
	const seat = match.pl.indexOf(user);
	return match.st === 'on' && match.d.st === 'show' && showing(match.d).includes(seat) ? { link: linkFor(secret, match.d.deal) } : null;
}

export const game: Game<Data, Options> = {
	min: 2,
	max: 6,
	lateAfter: (match) => (match.d.st === 'over' ? Infinity : match.o.wait * MINUTE),
	options: ({ goal = 'one', jokers = true, wait = 720 }) => ({ goal: among(goal, GOALS), jokers: among(jokers, [true, false]), wait: among(wait, WAITS) }),
	promise(value) {
		must(typeof value === 'string' && /^[0-9a-f]{64}$/.test(value));
		return value;
	},
	start(match, { id }) {
		const seats = match.pl.map((user): Seat => ({ score: 0, out: false, away: false, log: [], link: match.k?.[user] ?? '', of: 0, points: null, dropped: false, hand: null }));
		const d: Data = { deal: 0, start: id, seats, first: chance(id, seats.length), turn: 0, drew: false, took: null, pile: [], wild: null, joker: null, st: 'play', winner: null };
		deal({ ...match, st: 'on', d }, id);
		return d;
	},
	turn({ d, pl }) {
		const seat = d.st === 'play' ? d.turn : d.st === 'show' ? showing(d)[0] : d.seats.findIndex((each) => !each.out && !each.away);
		return pl[Math.max(0, seat ?? 0)];
	},
	act(match, op, { sender, id }) {
		const { d } = match;
		const seat = d.seats[d.turn];
		must(d.st === 'play' && match.pl[d.turn] === sender);
		if (op.draw) {
			must(!d.drew);
			if (among(op.draw, ['closed', 'open']) === 'closed') {
				must(id);
				seat.log.push({ e: id });
			} else {
				const card = d.pile.at(-1);
				must(card !== undefined && !isWild(card, d.wild));
				d.pile.pop();
				d.took = card;
				seat.log.push({ o: card });
			}
			d.drew = true;
		} else if (op.fold) {
			must(!d.drew);
			give(match, d.turn);
		} else if (op.show !== undefined) {
			must(d.drew);
			const { hand, take } = reveal(match, d.turn, op.show);
			must(hand);
			const at = hand.indexOf(whole(op.last, 0, JOKER));
			must(at >= 0);
			must(arrange(hand.toSpliced(at, 1), d.wild).done);
			take();
			seat.hand = hand.toSpliced(at, 1);
			seat.points = 0;
			d.pile.push(hand[at]);
			d.winner = d.turn;
			d.st = 'show';
		} else {
			const card = whole(op.drop, 0, JOKER);
			must(d.drew && card !== d.took);
			seat.log.push({ x: card });
			d.pile.push(card);
			next(d);
		}
	},
	also(match, op, { sender, id }) {
		const { d } = match;
		const seat = match.pl.indexOf(sender);
		if (op.back) {
			must(d.seats[seat].away && !d.seats[seat].out);
			d.seats[seat].away = false;
		} else if (op.go !== undefined) {
			must(id && d.st === 'over' && op.go === d.deal);
			deal(match, id);
		} else {
			must(d.st === 'show' && showing(d).includes(seat));
			const { hand, take } = reveal(match, seat, op.link);
			take();
			// Threw away a card they didn't have: the most there is.
			d.seats[seat].points = hand ? arrange(hand, d.wild).points : WORST;
			if (!showing(d).length) count(match);
		}
	},
	quit(match, user) {
		const { d } = match;
		const seat = match.pl.indexOf(user);
		must(!d.seats[seat].out);
		gone(match, seat);
		d.seats[seat].out = true;
		if (!match.res) over(match);
	},
	/** Gone too long: drops, and does in every deal until they're back. */
	late(match, user) {
		const seat = match.pl.indexOf(user);
		match.d.seats[seat].away = true;
		gone(match, seat);
		const here = match.d.seats.map((_, other) => other).filter((other) => !match.d.seats[other].out && !match.d.seats[other].away);
		if (!match.res && here.length < 2) match.res = { win: match.pl[here[0] ?? 0], why: 'late' };
	}
};
function gone(match: Playing, seat: number) {
	const { d } = match;
	if (!isIn(d.seats[seat])) return;
	if (d.st === 'play') give(match, seat);
	else if (d.st === 'show' && d.seats[seat].points === null) {
		d.seats[seat].points = WORST;
		if (!showing(d).length) count(match);
	}
}

const table = matches(game);
export const { initial, reduce, isLate, hasRoom } = table;
