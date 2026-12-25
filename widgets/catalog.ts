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
				name: 'expenses',
				title: 'Split expenses',
				icon: 'payments',
				about: "Add what each person paid. It works out who owes whom, and keeps everyone's UPI ID to copy."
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
