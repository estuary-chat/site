<script lang="ts">
	import Lobby from '../lib/Lobby.svelte';
	import Table from '../lib/Table.svelte';
	import Board from './Board.svelte';
	import type { Seat, Started } from '../lib/matches.ts';
	import type { AppProps } from '../lib/types.ts';
	import * as model from './model.ts';

	let { store, room, me }: AppProps<model.State, model.Op> = $props();
	type Playing = Started<model.Data, model.Options, model.Outcome>;

	const who = (match: Playing, seat: number) => (match.pl[seat] === me ? 'You' : room.name(match.pl[seat]));
	/** Each player next to their own corner. The arms go around from the top right. */
	const spots = ({ d }: Playing) => (d.arms === 4 ? [3, 0, null, null, 2, 1] : [5, 0, 4, 1, 3, 2]).map((arm) => (arm !== null && d.seat.includes(arm) ? d.seat.indexOf(arm) : null));
	const note = ({ d }: Playing, seat: number) => (d.out.includes(seat) ? 'left' : `${d.tok[seat].filter((place) => place === model.homeOf(d.arms)).length}/4 home`);

	function told(match: Playing) {
		const { last, die, turn } = match.d;
		if (match.st === 'on' && match.pl[turn] === me) {
			if (die !== null) return `You rolled ${die}. Choose a token.`;
			if (last?.seat !== turn) return `${last ? `${done(match, last)} ` : ''}Tap your die.`;
			return `${done(match, last)} Roll again.`;
		}
		return last ? done(match, last) : 'A six brings a token out.';
	}
	function done(match: Playing, last: NonNullable<model.Data['last']>) {
		const name = who(match, last.seat);
		if (last.hit.length) {
			const victim = who(match, last.hit[0][0]);
			return `${name} rolled ${last.die} and sent ${victim === 'You' ? 'you' : victim} back!`;
		}
		if (last.token === null && match.d.die === null) return `${name} rolled ${last.die}: no move.`;
		if (last.to === model.homeOf(match.d.arms)) return `${name} rolled ${last.die} and brought a token home.`;
		return `${name} rolled ${last.die}.`;
	}
</script>

{#snippet rules()}
	<p>Tap your die to roll it. Bring all four of your tokens around the board and home. A six brings a token out of the yard. Land on someone's token to send it back, except on the coloured starts and the stars, which are safe.</p>
	<p>A six, sending someone back or bringing a token home gives you another turn. A third six in a row loses it. Home needs the exact number.</p>
	<p class="small">2 to 4 play on the classic board, 5 or 6 on one with six arms. The die comes from the ID the server gives each roll, so nobody can choose it, and everyone's app checks it. If someone's been away for 12 hours, any player can skip their turn.</p>
{/snippet}

{#snippet status(match: Playing)}{told(match)}{/snippet}

{#snippet board(match: Playing, { act, turn }: Seat<model.Move>)}
	{@const { d } = match}
	<Table
		spots={spots(match)}
		name={(seat) => who(match, seat)}
		note={(seat) => note(match, seat)}
		color={(seat) => d.seat[seat]}
		turn={match.st === 'on' ? d.turn : null}
		last={d.last}
		die={d.die}
		n={match.n}
		rolling={store.saving && turn && d.die === null}
		roll={turn ? () => act({ roll: true }) : undefined}
	>
		<Board {match} seat={turn ? match.pl.indexOf(me) : null} choose={(token) => act({ token })} />
	</Table>
{/snippet}

<Lobby {store} {room} {me} {model} title="Ludo" icon="casino" lateLabel="Skip their turn" seated {rules} {status} {board} />
