import { id, must } from './check.js';

/*
 * What the games share: a table of matches people open, join and play, several at a time.
 *
 * A move carries the number of the turn it's for, so one that comes twice, late, or as a second
 * try at an old turn is ignored. Every client works the game out from the same moves and refuses
 * those against the rules, so a changed client can't cheat the others.
 */
const MAX_GOING = 20;
const MAX_EACH = 3;
const MAX_DONE = 10;

/** A number from an event's ID: a hash its server makes, that no one knows before sending. */
export function chance(text, sides) {
	let hash = 2166136261;
	for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 16777619);
	hash = Math.imul(hash ^ (hash >>> 16), 2246822507);
	hash = Math.imul(hash ^ (hash >>> 13), 3266489909);
	return ((hash ^ (hash >>> 16)) >>> 0) % sides;
}

/**
 * @param game min, max (players); options(opts) → checked options; start(match, meta) → its data;
 *   turn(match) → whose turn; act(match, op, meta), which may set match.res; quit(match, user);
 *   late(match, user), when a player hasn't played for `lateAfter` ms
 */
export function matches(game) {
	const finish = (state, match) => {
		if (!match.res) return;
		match.st = 'done';
		const done = state.games.filter((other) => other.st === 'done').sort((a, b) => b.last - a.last);
		done.slice(MAX_DONE).forEach((old) => state.games.splice(state.games.indexOf(old), 1));
	};
	const start = (match, meta) => {
		// The die or colours come from the event's ID, known once it's sent.
		must(meta.id);
		match.st = 'on';
		match.d = game.start(match, meta);
	};

	return {
		initial: () => ({ games: [] }),
		isLate: (match, now) => match.st === 'on' && now - match.last > game.lateAfter,
		reduce(state, op, meta) {
			const { sender, ts, moderator } = meta;
			if (op.t === 'new') {
				const going = state.games.filter((match) => match.st !== 'done');
				must(going.length < MAX_GOING && going.filter((match) => match.by === sender).length < MAX_EACH);
				must(!state.games.some((match) => match.id === op.id));
				state.games.unshift({ id: id(op.id), by: sender, st: 'open', pl: [sender], o: game.options(op.o ?? {}), n: 0, last: ts, res: null, d: null });
				return;
			}
			const match = state.games.find((other) => other.id === op.id);
			must(match);
			const plays = match.pl.includes(sender);
			switch (op.t) {
				case 'join':
					must(match.st === 'open' && !plays && match.pl.length < game.max);
					match.pl.push(sender);
					match.last = ts;
					if (match.pl.length === game.max && game.min === game.max) start(match, meta);
					break;
				case 'leave':
					must(match.st === 'open' && plays && sender !== match.by);
					match.pl = match.pl.filter((user) => user !== sender);
					break;
				case 'start':
					must(match.st === 'open' && sender === match.by && match.pl.length >= game.min);
					start(match, meta);
					match.last = ts;
					break;
				case 'del':
					must((match.st === 'open' && sender === match.by) || moderator);
					state.games.splice(state.games.indexOf(match), 1);
					break;
				case 'act':
					must(match.st === 'on' && plays && op.n === match.n);
					game.act(match, op, meta);
					match.n++;
					match.last = ts;
					finish(state, match);
					break;
				case 'quit':
					must(match.st === 'on' && plays);
					game.quit(match, sender);
					match.n++;
					match.last = ts;
					finish(state, match);
					break;
				case 'late': {
					const user = game.turn(match);
					must(match.st === 'on' && plays && op.n === match.n && user !== sender && ts - match.last > game.lateAfter);
					game.late(match, user);
					match.n++;
					match.last = ts;
					finish(state, match);
					break;
				}
				default:
					must(false);
			}
		}
	};
}
