import type { IconName } from './src/lib/icons.ts';

export interface Widget {
	name: string;
	title: string;
	icon: IconName;
	about: string;
	/** For games. */
	players?: string;
}

/*
 * The room widgets there are, in the order the library (/widgets) shows them. `name` is the
 * widget's folder in src/, its page in widget/ and its address. The tests check that every widget
 * is here, and that its page exists and has the same title.
 */
export const GROUPS: { title: string; widgets: Widget[] }[] = [
	{
		title: 'Plan together',
		widgets: [
			{
				name: 'availability',
				title: 'Find a time',
				icon: 'event_available',
				about: "Pick some days, and everyone marks when they're free. The best times show up by themselves."
			},
			{
				name: 'checklist',
				title: 'Checklist',
				icon: 'checklist',
				about: 'One list for the whole room. Put a name next to an item, drag to reorder, tick things off.'
			},
			{
				name: 'signup',
				title: 'Sign-up sheet',
				icon: 'how_to_reg',
				about: "Who brings what, or who takes which time. Everyone sees what's still missing."
			},
			{
				name: 'qna',
				title: 'Q&A',
				icon: 'help',
				about: 'Questions in categories, and the answers that helped at the top. You say who may answer, and what an admin has to approve.'
			},
			{
				name: 'expenses',
				title: 'Split expenses',
				icon: 'payments',
				about: "Add what each person paid. It works out who owes whom, and keeps everyone's UPI ID to copy."
			},
			{
				name: 'playlist',
				title: 'Shared playlist',
				icon: 'queue_music',
				about: 'Everyone adds songs from YouTube and likes the best ones. Play them all, each in the app you use.'
			},
			{
				name: 'countdown',
				title: 'Countdown',
				icon: 'timer',
				about: "How long until the trip, the birthday or the deadline, and how long it's been since."
			},
			{
				name: 'random',
				title: 'Pick at random',
				icon: 'shuffle',
				about: 'Who goes first, where to eat, heads or tails, any number. Nobody can fix what comes up.'
			},
			{
				name: 'wheel',
				title: 'Spin the wheel',
				icon: 'attractions',
				about: 'Put choices on a wheel and watch it decide. Everyone can add to it, and it stops at the same place for all.'
			}
		]
	},
	{
		title: 'Games',
		widgets: [
			{
				name: 'chess',
				title: 'Chess',
				icon: 'chess',
				about: 'The usual rules and no clock: move when you have a minute. Others in the room can watch.',
				players: '2 players'
			},
			{
				name: 'connect4',
				title: 'Connect 4',
				icon: 'grid_view',
				about: 'Drop discs in turn. The first to get four in a row wins.',
				players: '2 players'
			},
			{
				name: 'ludo',
				title: 'Ludo',
				icon: 'casino',
				about: 'Race your four tokens home, and send the others back on the way.',
				players: '2 to 6 players'
			},
			{
				name: 'snakes',
				title: 'Snakes and Ladders',
				icon: 'stairs',
				about: 'Climb the ladders, mind the snakes. On the classic board, or a new one every game.',
				players: '2 to 6 players'
			},
			{
				name: 'tambola',
				title: 'Tambola',
				icon: 'confirmation_number',
				about: 'Everyone gets a ticket, and the numbers are called one by one. You choose the prizes.',
				players: '2 to 100 players'
			},
			{
				name: 'rummy',
				title: 'Rummy',
				icon: 'style',
				about: 'Thirteen cards into sequences and sets. One deal or a pool, with nobody dealing but the maths.',
				players: '2 to 6 players'
			},
			{
				name: 'poker',
				title: 'Poker',
				icon: 'playing_cards',
				about: "Texas hold'em with play chips. The deck is locked so well that nobody can look, not even us.",
				players: '2 to 8 players'
			}
		]
	}
];

/**
 * The address to add to a room, with the placeholders Matrix clients fill in. `/widgets/` is the
 * one to give out; `/widget/`, which rooms may already have, is the same page (deploy/Caddyfile).
 */
export const addressFor = (name: string, origin: string) =>
	`${origin}/widgets/${name}#?user=$matrix_user_id&theme=$org.matrix.msc2873.client_theme&colors=$chat.estuary.client_colors`;
