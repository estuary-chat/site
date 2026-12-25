import { among, must, text } from '../lib/check.ts';
import type { Meta, Raw } from '../lib/types.ts';
import { isVideo } from './youtube.ts';

/* A list of songs the room makes together: links to YouTube, and who likes which. */
const MAX_SONGS = 500;
export const MAX_AT_ONCE = 50;
export const LENGTH = { title: 80, name: 200 };

export interface Song {
	/** YouTube's ID of the video. */
	id: string;
	v: string;
	by: string;
	ts: number;
	up: string[];
}
export interface State {
	title: string;
	/** Whoever named it, who may do that again, as moderators may. */
	by: string | null;
	songs: Song[];
}
export type Op =
	| { t: 'name'; v: string }
	| { t: 'add'; songs: Pick<Song, 'id' | 'v'>[] }
	| { t: 'edit'; id: string; v: string }
	| { t: 'up'; id: string; on: boolean }
	| { t: 'del'; id: string };

export const initial = (): State => ({ title: 'Shared playlist', by: null, songs: [] });

export const mayName = (state: State, user: string, moderator: boolean) => moderator || state.by === null || state.by === user;
export type Order = 'liked' | 'added';
/** Most liked first, or as they were added. */
export const sorted = (songs: Song[], order: Order) => songs.toSorted((a, b) => (order === 'liked' ? b.up.length - a.up.length : 0) || a.ts - b.ts);

export function reduce(state: State, op: Raw, { sender, moderator, ts }: Meta) {
	const find = () => {
		const song = state.songs.find((other) => other.id === op.id);
		must(song);
		return song;
	};
	switch (op.t) {
		case 'name':
			must(mayName(state, sender, moderator));
			state.title = text(op.v, LENGTH.title);
			state.by ??= sender;
			break;
		case 'add': {
			must(Array.isArray(op.songs) && op.songs.length > 0 && op.songs.length <= MAX_AT_ONCE);
			// Those someone else added meanwhile are there already.
			const fresh = op.songs.filter(({ id }) => !state.songs.some((other) => other.id === id));
			must(fresh.length > 0 && state.songs.length + fresh.length <= MAX_SONGS);
			fresh.forEach(({ id, v }, i) => {
				must(isVideo(id) && !state.songs.some((other) => other.id === id));
				// Those added together stay in their order.
				state.songs.push({ id, v: text(v, LENGTH.name), by: sender, ts: ts + i / 1000, up: [] });
			});
			break;
		}
		case 'edit': {
			const song = find();
			must(moderator || song.by === sender);
			song.v = text(op.v, LENGTH.name);
			break;
		}
		case 'up': {
			const song = find();
			song.up = song.up.filter((user) => user !== sender);
			if (among(op.on, [true, false])) song.up.push(sender);
			break;
		}
		case 'del': {
			const song = find();
			must(moderator || song.by === sender);
			state.songs.splice(state.songs.indexOf(song), 1);
			break;
		}
		default:
			must(false);
	}
}
