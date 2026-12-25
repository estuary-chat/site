import { among, id, listOf, must, person, text } from '../lib/check.ts';
import type { Meta, Raw } from '../lib/types.ts';

/*
 * Questions and answers. The room's admins (moderators) say who may ask and answer, name helpers
 * who count as they do here, and sort questions into categories.
 *
 * What still has to be approved is kept from the others by the widget only: it's in the room like
 * everything else, so someone who looks at the room's raw data can read it.
 */
const MAX_QUESTIONS = 300;
const MAX_ANSWERS = 1000;
/** Of one person's, waiting to be approved. */
const MAX_WAITING = 10;
export const MAX_CATEGORIES = 20;
export const MAX_HELPERS = 30;
export const LENGTH = { title: 80, about: 500, category: 40, question: 200, more: 2000, answer: 2000 };

/** Everyone; everyone, but it has to be approved; only admins and helpers. */
export const RIGHTS = ['all', 'check', 'team'] as const;
export type Right = (typeof RIGHTS)[number];

interface Entry {
	id: string;
	by: string;
	ts: number;
	v: string;
	/** Who it helps too. */
	up: string[];
	/** Approved, or needn't be. */
	ok: boolean;
}
export type Answer = Entry;
export interface Question extends Entry {
	more: string;
	cat: string | null;
	/** Stays at the top. */
	pin: boolean;
	answers: Answer[];
	/** The answer that helped. */
	best: string | null;
}
export interface Category {
	id: string;
	name: string;
}
export interface Settings {
	title: string;
	about: string;
	ask: Right;
	answer: Right;
	cats: Category[];
	helpers: string[];
}
export interface State extends Settings {
	list: Question[];
}
/** `a`: the answer, or else it's about the question. */
interface Target {
	id: string;
	a?: string;
}
export type Op =
	| ({ t: 'set' } & Settings)
	| { t: 'ask'; id: string; v: string; more: string; cat: string | null }
	| { t: 'answer'; id: string; a: string; v: string }
	/** One's own; `more` and `cat` for a question. */
	| ({ t: 'edit'; v: string; more?: string; cat?: string | null } & Target)
	| ({ t: 'up'; on: boolean } & Target)
	| ({ t: 'ok' | 'del' } & Target)
	| { t: 'best'; id: string; a: string | null }
	| { t: 'cat'; id: string; cat: string | null }
	| { t: 'pin'; id: string; on: boolean };

export const initial = (): State => ({ title: 'Q&A', about: '', ask: 'all', answer: 'all', cats: [], helpers: [], list: [] });

/** Whether someone runs it: admins, and the helpers they named. */
export const runs = (state: Settings, user: string, moderator: boolean) => moderator || state.helpers.includes(user);
export const sees = (entry: Entry, user: string, team: boolean) => entry.ok || team || entry.by === user;
/** The answers someone sees: the one that helped, then those that helped most people, then the oldest. */
export const answersOf = (question: Question, user: string, team: boolean) =>
	question.answers.filter((answer) => sees(answer, user, team)).sort((a, b) => Number(b.id === question.best) - Number(a.id === question.best) || b.up.length - a.up.length || a.ts - b.ts);
export const waiting = (state: State) => state.list.reduce((sum, { ok, answers }) => sum + Number(!ok) + answers.filter((answer) => !answer.ok).length, 0);
export const isFull = (state: State) => state.list.length >= MAX_QUESTIONS || state.list.reduce((sum, { answers }) => sum + answers.length, 0) >= MAX_ANSWERS;

export type Order = 'top' | 'new' | 'open';
/** The questions someone sees. `open`: those without an answer. */
export function shown(state: State, user: string, team: boolean, { cat = null, order = 'top', find = '' }: { cat?: string | null; order?: Order; find?: string } = {}) {
	const words = find.toLowerCase().split(/\s+/).filter(Boolean);
	return state.list
		.filter((question) => sees(question, user, team) && (cat === null || question.cat === cat))
		.filter((question) => order !== 'open' || !question.answers.some((answer) => answer.ok))
		.filter(({ v, more, answers }) => {
			const all = [v, more, ...answers.filter((answer) => sees(answer, user, team)).map((answer) => answer.v)].join('\n').toLowerCase();
			return words.every((word) => all.includes(word));
		})
		.sort((a, b) => Number(b.pin) - Number(a.pin) || (order === 'top' ? b.up.length - a.up.length : 0) || b.ts - a.ts);
}

export function reduce(state: State, op: Raw, { sender, moderator, ts }: Meta) {
	const team = runs(state, sender, moderator);
	const find = () => {
		const question = state.list.find((other) => other.id === op.id);
		must(question && sees(question, sender, team));
		return question;
	};
	/** What it's about: an answer, or the question. */
	const target = (question: Question): Entry => {
		if (op.a === undefined) return question;
		const answer = question.answers.find((other) => other.id === op.a);
		must(answer && sees(answer, sender, team));
		return answer;
	};
	const category = (value: unknown) => {
		must(value === null || state.cats.some((cat) => cat.id === value));
		return value === null ? null : id(value);
	};
	/** Whether what someone writes shows at once; throws if they may not write it. */
	const allowed = (right: Right) => {
		must(team || right !== 'team');
		return team || right === 'all';
	};
	const mayWait = () => {
		const mine = state.list.flatMap((question) => [question, ...question.answers]).filter((entry) => !entry.ok && entry.by === sender);
		must(mine.length < MAX_WAITING);
	};
	switch (op.t) {
		case 'set': {
			// Who runs it is for the room's admins to say, not for helpers.
			must(moderator);
			const cats = listOf(op.cats, 0, MAX_CATEGORIES, (cat) => {
				must(typeof cat === 'object' && cat !== null && 'id' in cat && 'name' in cat);
				return { id: id(cat.id), name: text(cat.name, LENGTH.category) };
			});
			must(new Set(cats.map((cat) => cat.id)).size === cats.length);
			Object.assign(state, {
				title: text(op.title, LENGTH.title),
				about: op.about ? text(op.about, LENGTH.about) : '',
				ask: among(op.ask, RIGHTS),
				answer: among(op.answer, RIGHTS),
				cats,
				helpers: listOf(op.helpers, 0, MAX_HELPERS, person)
			});
			for (const question of state.list) {
				if (!cats.some((cat) => cat.id === question.cat)) question.cat = null;
				// Nothing has to wait any more.
				if (state.ask === 'all') question.ok = true;
				if (state.answer === 'all') for (const answer of question.answers) answer.ok = true;
			}
			break;
		}
		case 'ask': {
			must(!isFull(state) && !state.list.some((other) => other.id === op.id));
			const ok = allowed(state.ask);
			if (!ok) mayWait();
			state.list.push({ id: id(op.id), by: sender, ts, v: text(op.v, LENGTH.question), more: op.more ? text(op.more, LENGTH.more) : '', cat: category(op.cat), up: [], ok, pin: false, answers: [], best: null });
			break;
		}
		case 'answer': {
			const question = find();
			must(!isFull(state) && question.ok && !question.answers.some((other) => other.id === op.a));
			const ok = allowed(state.answer);
			if (!ok) mayWait();
			question.answers.push({ id: id(op.a), by: sender, ts, v: text(op.v, LENGTH.answer), up: [], ok });
			break;
		}
		case 'edit': {
			const question = find();
			const entry = target(question);
			must(entry.by === sender);
			const ok = allowed(entry === question ? state.ask : state.answer);
			if (entry === question) {
				const more = op.more ? text(op.more, LENGTH.more) : '';
				Object.assign(question, { cat: category(op.cat), v: text(op.v, LENGTH.question), more });
			} else entry.v = text(op.v, LENGTH.answer);
			// Changed since it was approved.
			entry.ok = ok;
			break;
		}
		case 'up': {
			const entry = target(find());
			must(entry.ok && entry.by !== sender);
			entry.up = entry.up.filter((user) => user !== sender);
			if (among(op.on, [true, false])) entry.up.push(sender);
			break;
		}
		case 'ok': {
			const entry = target(find());
			must(team && !entry.ok);
			entry.ok = true;
			break;
		}
		case 'del': {
			const question = find();
			const entry = target(question);
			must(team || entry.by === sender);
			if (entry === question) state.list.splice(state.list.indexOf(question), 1);
			else {
				question.answers = question.answers.filter((other) => other !== entry);
				if (question.best === entry.id) question.best = null;
			}
			break;
		}
		case 'best': {
			const question = find();
			must(team || question.by === sender);
			must(op.a === null || question.answers.some((answer) => answer.id === op.a && answer.ok));
			question.best = op.a === null ? null : id(op.a);
			break;
		}
		case 'cat':
			must(team);
			find().cat = category(op.cat);
			break;
		case 'pin':
			must(team);
			find().pin = among(op.on, [true, false]);
			break;
		default:
			must(false);
	}
}
