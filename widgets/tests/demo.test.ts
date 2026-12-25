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
import type { GameModel, GameOp, Games, Result, Started } from '../src/lib/matches.ts';
import type { Model, RoomEvent } from '../src/lib/types.ts';
import ludoRoom from '../src/ludo/demo.ts';
import * as ludo from '../src/ludo/model.ts';
import randomRoom from '../src/random/demo.ts';
import * as random from '../src/random/model.ts';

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
	const { items, upi } = opened(expenses, expensesRoom).state;
	assert.equal(items.length, 3);
	const mine = expenses.settle(expenses.balances(items)).filter(({ from }) => from === ME);
	assert.ok(mine.length > 0 && mine.every(({ to }) => upi?.[to]), 'you owe someone with a UPI ID');
});

/** Plays a pretend room's game to its end, with moves at random for you too. */
function finish<D, O, R extends Result, A extends object>(model: GameModel<D, O, R>, script: DemoScript<Games<D, O, R>, GameOp<O, A>>, moves: (match: Started<D, O, R>) => A[]) {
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
	assert.ok(finish(chess, chessRoom, ({ d }): chess.Move[] => new Chess(d.fen).moves({ verbose: true }).map(({ lan }) => ({ m: lan }))).res);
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
