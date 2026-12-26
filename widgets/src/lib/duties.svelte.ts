import type { GameOp, Games, Result, Started } from './matches.ts';
import type { Store } from './store.svelte.ts';

/** How soon to do something again that didn't help, as it was lost on its way or refused (ms). */
const AGAIN = 10_000;

/** What a game's app does by itself, in all of the user's games: shuffling, or handing over a key. */
export function doDuties<D, O, R extends Result, A extends object>(store: Store<Games<D, O, R>, GameOp<O, A>>, me: () => string, duty: (match: Started<D, O, R>) => A | null) {
	/** What was done last in each game, and when. */
	const last = new Map<string, { what: string; at: number }>();
	let round = $state(0);
	$effect(() => {
		void round;
		if (store.busy || store.readOnly) return;
		const { games } = store.view;
		const look = () => {
			let soonest = Infinity;
			for (const match of games) {
				const move = match.st === 'on' && match.pl.includes(me()) ? duty(match) : null;
				if (!move) continue;
				const what = JSON.stringify(move);
				const before = last.get(match.id);
				const left = before?.what === what ? before.at + AGAIN - Date.now() : 0;
				if (left > 0) {
					soonest = Math.min(soonest, left);
					continue;
				}
				last.set(match.id, { what, at: Date.now() });
				store.dispatch({ t: 'also', id: match.id, ...move }, null, true);
				return;
			}
			if (soonest < Infinity) timer = setTimeout(() => round++, soonest);
		};
		// A moment later, so what just came is shown first.
		let timer = setTimeout(look, 30);
		return () => clearTimeout(timer);
	});
}
