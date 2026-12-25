import { newId } from '../lib/check.ts';
import { ANANYA, DAY, HOUR, KABIR, ME, ZOYA, type DemoScript } from '../lib/demo.ts';
import type { Op, State } from './model.ts';

const script: DemoScript<State, Op> = {
	begin(play) {
		const [homework, exam, other] = ['Homework', 'Exam', 'Everything else'].map((name) => ({ id: newId(), name }));
		play(ME, { t: 'set', title: 'Course Q&A', about: 'Look here before you ask in the chat.', ask: 'all', answer: 'check', cats: [homework, exam, other], helpers: [ANANYA] }, 6 * DAY);
		const ask = (user: string, cat: { id: string }, v: string, more: string, ago: number) => {
			const id = newId();
			play(user, { t: 'ask', id, v, more, cat: cat.id }, ago);
			return id;
		};
		const answer = (user: string, id: string, v: string, ago: number) => {
			const a = newId();
			play(user, { t: 'answer', id, a, v }, ago);
			return a;
		};
		const late = ask(KABIR, homework, 'Can I hand it in late?', 'I missed Friday because I was travelling.', 5 * DAY);
		const days = answer(ANANYA, late, 'Yes, you have three late days for the whole course. After those it costs 10% a day.', 5 * DAY - HOUR);
		for (const user of [KABIR, ZOYA]) play(user, { t: 'up', id: late, a: days, on: true }, 4 * DAY);
		play(ZOYA, { t: 'up', id: late, on: true }, 4 * DAY);
		play(KABIR, { t: 'best', id: late, a: days }, 4 * DAY);
		const book = ask(ZOYA, exam, 'Is the exam open book?', '', 2 * DAY);
		for (const user of [KABIR, ANANYA]) play(user, { t: 'up', id: book, on: true }, DAY);
		answer(KABIR, book, 'Last year one page of notes was allowed.', 5 * HOUR);
		ask(ANANYA, other, 'Who has the slides from Tuesday?', '', 3 * HOUR);
	}
};
export default script;
