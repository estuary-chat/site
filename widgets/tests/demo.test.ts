import assert from 'node:assert/strict';
import test from 'node:test';
import { Chess } from 'chess.js';
import availabilityRoom from '../src/availability/demo.ts';
import * as availability from '../src/availability/model.ts';
import checklistRoom from '../src/checklist/demo.ts';
import * as checklist from '../src/checklist/model.ts';
import chessRoom from '../src/chess/demo.ts';
import * as chess from '../src/chess/model.ts';
import connect4Room from '../src/connect4/demo.ts';
import * as connect4 from '../src/connect4/model.ts';
import countdownRoom from '../src/countdown/demo.ts';
import * as countdown from '../src/countdown/model.ts';
import expensesRoom from '../src/expenses/demo.ts';
import * as expenses from '../src/expenses/model.ts';
import { isRaw, must, newId } from '../src/lib/check.ts';
import { HOUR, ME, demoHost, oneOf, type DemoScript } from '../src/lib/demo.ts';
import { secretOf } from '../src/lib/local.ts';
import type { GameModel, GameOp, Games, Result, Started } from '../src/lib/matches.ts';
import type { Model, RoomEvent } from '../src/lib/types.ts';
import ludoRoom from '../src/ludo/demo.ts';
import * as ludo from '../src/ludo/model.ts';
import playlistRoom from '../src/playlist/demo.ts';
import * as playlist from '../src/playlist/model.ts';
import pokerRoom from '../src/poker/demo.ts';
import * as poker from '../src/poker/model.ts';
import qnaRoom from '../src/qna/demo.ts';
import * as qna from '../src/qna/model.ts';
import randomRoom from '../src/random/demo.ts';
import * as random from '../src/random/model.ts';
import rummyRoom from '../src/rummy/demo.ts';
import { arrange } from '../src/rummy/melds.ts';
import * as rummy from '../src/rummy/model.ts';
import signupRoom from '../src/signup/demo.ts';
import * as signup from '../src/signup/model.ts';
import snakesRoom from '../src/snakes/demo.ts';
import * as snakes from '../src/snakes/model.ts';
import tambolaRoom from '../src/tambola/demo.ts';
import * as tambola from '../src/tambola/model.ts';
import wheelRoom from '../src/wheel/demo.ts';
import * as wheel from '../src/wheel/model.ts';

const raw = (op: unknown) => {
	must(isRaw(op));
	return op;
};

/** What a pretend room has when it's opened. Every change in it must be one the widget takes. */
function opened<State, Op extends object>(model: Model<State>, { begin }: DemoScript<State, Op>) {
	const state = model.initial();
	const play = (sender: string, op: Op, ago = HOUR) => {
		model.reduce(state, raw(op), { sender, id: `$${newId()}`, ts: Date.now() - ago, moderator: sender === ME });
		return structuredClone(state);
	};
	begin?.(play);
	return { state, play };
}

test('trying it out: every room has something in it, all of it allowed', () => {
	assert.equal(opened(availability, availabilityRoom).state.polls.length, 1);
	assert.ok(availability.best(opened(availability, availabilityRoom).state.polls[0]).length, 'a time that suits');
	assert.equal(opened(checklist, checklistRoom).state.items.length, 5);
	assert.equal(opened(countdown, countdownRoom).state.items.length, 4);
	assert.equal(opened(random, randomRoom).state.picks.length, 2);
	assert.deepEqual(opened(wheel, wheelRoom).state.wheels.map(({ from, off, spins }) => [from.length, off.length, spins.length]), [[4, 1, 1], [6, 0, 1]]);
	const sheet = opened(signup, signupRoom).state;
	assert.deepEqual([sheet.slots.length, signup.missing(sheet)], [4, 3]);
	assert.equal(opened(tambola, tambolaRoom).state.games[0].pl.length, 4);
	assert.deepEqual(playlist.sorted(opened(playlist, playlistRoom).state.songs, 'liked').map((song) => song.up.length), [2, 1, 0, 0]);
	const asked = opened(qna, qnaRoom).state;
	assert.deepEqual([asked.list.length, asked.cats.length, qna.waiting(asked), qna.shown(asked, ME, true, { order: 'open' }).length], [3, 3, 1, 2]);
	const { items, upi } = opened(expenses, expensesRoom).state;
	assert.equal(items.length, 3);
	const mine = expenses.settle(expenses.balances(items)).filter(({ from }) => from === ME);
	assert.ok(mine.length > 0 && mine.every(({ to }) => upi?.[to]), 'you owe someone with a UPI ID');
});

/** Plays a pretend room's game to its end, with moves at random for you too. */
function finish<D, O, R extends Result, A extends object>(model: GameModel<D, O, R>, script: DemoScript<Games<D, O, R>, GameOp<O, NoInfer<A>>>, moves: (match: Started<D, O, R>) => A[]) {
	const { state, play } = opened(model, script);
	for (let steps = 0; steps < 3000; steps++) {
		const [match] = state.games;
		assert.ok(match.st !== 'open', 'it has begun');
		if (match.st === 'done') return match;
		const theirs = script.reply?.(state);
		if (theirs) play(...theirs);
		else {
			assert.equal(model.game.turn(match), ME, "it's never stuck on someone else");
			play(ME, { t: 'act', id: match.id, n: match.n, ...oneOf(moves(match)) });
		}
	}
	throw new Error("The game doesn't end");
}

test('trying it out: the others play every game to its end', () => {
	for (let round = 0; round < 10; round++) {
		assert.ok(finish(connect4, connect4Room, ({ d }): connect4.Move[] => Array.from({ length: connect4.COLUMNS }, (_, c) => ({ c })).filter(({ c }) => d.board[c + connect4.COLUMNS * (connect4.ROWS - 1)] === null)).res);
		assert.ok(finish(ludo, ludoRoom, ({ d }): ludo.Move[] => (d.die === null ? [{ roll: true }] : ludo.movable(d, d.turn, d.die).map((token) => ({ token })))).res);
	}
	assert.ok(finish(snakes, snakesRoom, (): snakes.Move[] => [{ roll: true }]).res);
	assert.ok(finish(chess, chessRoom, ({ d }): chess.Move[] => new Chess(d.fen).moves({ verbose: true }).map(({ lan }) => ({ m: lan }))).res);
});

/** Plays a pretend room's card game to its end. `mine` is what your app does by itself, or you do. */
function finishCards<D, O, R extends Result, A extends object>(model: GameModel<D, O, R>, script: DemoScript<Games<D, O, R>, GameOp<O, NoInfer<A>>>, mine: (match: Started<D, O, R>) => ['act' | 'also', A] | null) {
	const { state, play } = opened(model, script);
	for (let steps = 0; steps < 5000; steps++) {
		const [match] = state.games;
		assert.ok(match.st !== 'open', 'it has begun');
		if (match.st === 'done') return match;
		const [t, move] = mine(match) ?? [];
		if (t === 'act' && move) play(ME, { t, id: match.id, n: match.n, ...move });
		else if (t && move) play(ME, { t: 'also', id: match.id, ...move });
		else {
			const theirs = script.reply?.(state);
			assert.ok(theirs, 'someone has something to do');
			play(...theirs);
		}
	}
	throw new Error("The game doesn't end");
}

test('trying it out: card games, with hidden cards, come to an end too', () => {
	const secret = (match: { id: string }, game: string) => secretOf(game, match.id, ME);
	const poor = finishCards(poker, pokerRoom, (match): ['act' | 'also', poker.Move] | null => {
		const { d } = match;
		const duty = poker.duty(match, ME, secret(match, 'poker'));
		if (duty) return ['also', duty];
		if (d.st === 'over') return ['also', { go: d.hand }];
		if (d.st !== 'bet' || poker.awaited(match)[0] !== ME) return null;
		const range = poker.raises(d, d.turn);
		return ['act', range && Math.random() < 0.6 ? { raise: range[1] } : { call: true }];
	});
	assert.ok(poor.res?.win);
	const deal = finishCards(rummy, rummyRoom, (match): ['act' | 'also', rummy.Move] | null => {
		const { d } = match;
		const own = secret(match, 'rummy');
		const duty = rummy.duty(match, ME, own);
		if (duty) return ['also', duty];
		if (d.st !== 'play' || match.pl[d.turn] !== ME) return null;
		if (!d.drew) return ['act', { draw: 'closed' }];
		const link = rummy.linkFor(own, d.deal);
		const { done, spare } = arrange(rummy.handOf(match, match.pl.indexOf(ME), link) ?? [], d.wild, true);
		assert.ok(spare !== null);
		return ['act', done ? { show: link, last: spare } : { drop: spare }];
	});
	assert.ok(deal.res?.win);
});

test('trying it out: a game you open gets a player', () => {
	const state = chess.initial();
	chess.reduce(state, { t: 'new', id: newId() }, { sender: ME, id: '$a', ts: 0, moderator: true });
	const [user, op] = chessRoom.reply?.(state) ?? [];
	assert.ok(user && user !== ME && op?.t === 'join');
});

test('trying it out: the pretend client answers as a real one does', async () => {
	const host = demoHost(checklistRoom, checklist, 'test');
	const [pointer] = await host.state('test', host.widgetId);
	const root = String(pointer.content?.root);
	const all: RoomEvent[] = [];
	let from: string | undefined;
	do {
		const page = await host.relations(root, '', from, 5);
		assert.ok(page.events.length <= 5);
		all.push(...page.events);
		from = page.next;
	} while (from);
	assert.equal(new Set(all.map((event) => event.event_id)).size, all.length);
	assert.equal(all.at(-1)?.content?.k, 'snap', 'newest first');
	assert.equal((await host.state('m.room.member')).length, 4);
	const said: string[] = [];
	host.onSaid((message) => said.push(message.body));
	await host.say({ msgtype: 'm.text', body: 'hello', 'm.mentions': {} });
	assert.deepEqual(said, ['hello']);
});
