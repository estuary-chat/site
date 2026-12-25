import assert from 'node:assert/strict';
import test from 'node:test';
import { isRaw, must } from '../src/lib/check.ts';
import * as qna from '../src/qna/model.ts';

const [ADMIN, HELPER, A, B] = ['@admin:x', '@helper:x', '@a:x', '@b:x'];
const uid = (n: number) => n.toString(16).padStart(16, '0');
const CATS = [{ id: uid(101), name: 'Homework' }, { id: uid(102), name: 'Exams' }];

function room(settings: Partial<qna.Settings> = {}) {
	const state = qna.initial();
	let ts = 0;
	/** Whether it was taken. */
	const say = (sender: string, op: unknown) => {
		must(isRaw(op));
		const next = structuredClone(state);
		try {
			qna.reduce(next, op, { sender, id: '$x', ts: (ts += 1000), moderator: sender === ADMIN });
		} catch {
			return false;
		}
		Object.assign(state, next);
		return true;
	};
	const set = (more: Partial<qna.Settings>, sender = ADMIN) => say(sender, { t: 'set', title: 'Q&A', about: '', ask: 'all', answer: 'all', cats: CATS, helpers: [HELPER], ...more });
	assert.ok(set(settings));
	const ask = (sender: string, n: number, more: object = {}) => say(sender, { t: 'ask', id: uid(n), v: `Question ${n}?`, more: '', cat: null, ...more });
	const answer = (sender: string, n: number, a: number) => say(sender, { t: 'answer', id: uid(n), a: uid(a), v: `Answer ${a}` });
	const seen = (user: string) => qna.shown(state, user, qna.runs(state, user, user === ADMIN)).map((question) => Number.parseInt(question.id, 16));
	return { state, say, set, ask, answer, seen };
}

test('q&a: asking, answering, and what helped', () => {
	const { state, say, ask, answer } = room();
	assert.ok(ask(A, 1, { v: ' When is it due? ', cat: CATS[0].id }) && answer(B, 1, 11) && answer(ADMIN, 1, 12) && answer(A, 1, 13));
	assert.equal(state.list[0].v, 'When is it due?');
	assert.ok(!ask(B, 1), 'the same one twice');
	assert.ok(!ask(B, 2, { cat: uid(7) }), 'no such category');
	assert.ok(!ask(B, 2, { v: '  ' }) && !ask(B, 2, { v: 'x'.repeat(201) }));
	assert.ok(say(A, { t: 'up', id: uid(1), a: uid(12), on: true }) && say(A, { t: 'up', id: uid(1), a: uid(12), on: true }));
	assert.equal(state.list[0].answers[1].up.length, 1, 'once each');
	assert.ok(!say(A, { t: 'up', id: uid(1), on: true }), 'not your own');
	assert.ok(!say(B, { t: 'best', id: uid(1), a: uid(11) }), 'not for others to say');
	const order = () => qna.answersOf(state.list[0], A, false).map((each) => Number.parseInt(each.id, 16) - 16);
	assert.deepEqual(order().map((n) => n + 16), [12, 11, 13]);
	assert.ok(say(A, { t: 'best', id: uid(1), a: uid(13) }));
	assert.deepEqual(order().map((n) => n + 16), [13, 12, 11]);
	assert.ok(!say(B, { t: 'del', id: uid(1), a: uid(13) }) && say(A, { t: 'del', id: uid(1), a: uid(13) }));
	assert.equal(state.list[0].best, null);
	assert.ok(!say(B, { t: 'del', id: uid(1) }) && say(ADMIN, { t: 'del', id: uid(1) }));
	assert.equal(state.list.length, 0);
});

test('q&a: who may ask and answer', () => {
	const { state, say, set, ask, answer } = room({ ask: 'team', answer: 'team' });
	assert.ok(!ask(A, 1) && ask(HELPER, 1) && ask(ADMIN, 2));
	assert.ok(!answer(A, 1, 11) && answer(HELPER, 2, 12));
	assert.ok(!set({ ask: 'all' }, HELPER) && !set({ ask: 'all' }, A), 'only admins change that');
	assert.ok(!say(A, { t: 'pin', id: uid(1), on: true }) && say(HELPER, { t: 'pin', id: uid(1), on: true }));
	assert.ok(!say(A, { t: 'cat', id: uid(1), cat: CATS[1].id }) && say(HELPER, { t: 'cat', id: uid(1), cat: CATS[1].id }));
	assert.ok(set({ ask: 'all', answer: 'team', helpers: [] }));
	assert.ok(ask(A, 3) && !answer(HELPER, 3, 13), 'not a helper any more');
	assert.equal(state.list.length, 3);
	assert.ok(!set({ helpers: ['someone'] }) && !set({ cats: [CATS[0], CATS[0]] }) && !say(ADMIN, { t: 'set', title: 'x', ask: 'nobody', answer: 'all', cats: [], helpers: [] }));
});

test('q&a: with approval, others see it only once approved', () => {
	const { state, say, set, ask, answer, seen } = room({ ask: 'check', answer: 'check' });
	assert.ok(ask(A, 1) && ask(HELPER, 2));
	assert.deepEqual([seen(A), seen(B), seen(HELPER), seen(ADMIN)], [[2, 1], [2], [2, 1], [2, 1]]);
	assert.equal(qna.waiting(state), 1);
	assert.ok(!answer(B, 1, 11) && !say(B, { t: 'up', id: uid(1), on: true }), 'as good as not there');
	assert.ok(!say(A, { t: 'ok', id: uid(1) }) && say(HELPER, { t: 'ok', id: uid(1) }) && !say(ADMIN, { t: 'ok', id: uid(1) }));
	assert.deepEqual(seen(B), [2, 1]);
	assert.ok(answer(B, 1, 11));
	assert.deepEqual([A, B, ADMIN].map((user) => qna.answersOf(state.list[0], user, user === ADMIN).length), [0, 1, 1]);
	assert.ok(!say(A, { t: 'best', id: uid(1), a: uid(11) }), 'before it is approved');
	assert.ok(say(ADMIN, { t: 'ok', id: uid(1), a: uid(11) }) && say(A, { t: 'best', id: uid(1), a: uid(11) }));
	assert.ok(say(B, { t: 'edit', id: uid(1), a: uid(11), v: 'Something else' }));
	assert.equal(qna.waiting(state), 1, 'changed: to be approved again');
	assert.ok(!say(A, { t: 'edit', id: uid(1), a: uid(11), v: 'Mine' }));
	assert.ok(set({ ask: 'check', answer: 'all' }));
	assert.equal(qna.waiting(state), 0, 'nothing has to wait any more');
	for (let n = 20; n < 30; n++) assert.ok(ask(A, n));
	assert.ok(!ask(A, 30) && ask(B, 30), 'so many waiting, and no more');
});

test('q&a: finding, sorting and categories', () => {
	const { state, say, set, ask, answer } = room();
	ask(A, 1, { v: 'Is the exam open book?', cat: CATS[1].id });
	ask(A, 2, { v: 'Where do I submit?', more: 'The portal shows an error', cat: CATS[0].id });
	ask(B, 3, { v: 'Late days?', cat: CATS[0].id });
	answer(ADMIN, 1, 11);
	say(B, { t: 'up', id: uid(1), on: true });
	const find = (more: Parameters<typeof qna.shown>[3]) => qna.shown(state, A, false, more).map((question) => Number.parseInt(question.id, 16));
	assert.deepEqual([find({}), find({ order: 'new' }), find({ order: 'open' }), find({ cat: CATS[0].id }), find({ find: 'PORTAL error' }), find({ find: 'answer' })], [[1, 3, 2], [3, 2, 1], [3, 2], [3, 2], [2], [1]]);
	say(ADMIN, { t: 'pin', id: uid(2), on: true });
	assert.deepEqual(find({}), [2, 1, 3]);
	assert.ok(say(A, { t: 'edit', id: uid(1), v: 'Is it open book?', more: '', cat: CATS[0].id }));
	assert.ok(set({ cats: [CATS[1]] }));
	assert.deepEqual(state.list.map((question) => question.cat), [null, null, null], 'the category is gone');
});
