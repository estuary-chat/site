import type { Message } from './types.ts';

/** Someone in a message, who gets notified (`room.tag`). */
export interface Tag {
	user: string;
	name: string;
}

const ENTITIES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
const escape = (text: string) => text.replace(/[&<>"]/g, (char) => ENTITIES[char]);
const link = ({ user, name }: Tag) => `<a href="https://matrix.to/#/${encodeURIComponent(user)}">${escape(name)}</a>`;

/**
 * What a widget posts in the chat, as the user, from its parts: text and people. Only ever when
 * they press a button that says so or leave a box ticked, never by itself.
 */
export function message(...parts: (string | Tag)[]): Message {
	const people = parts.filter((part) => typeof part !== 'string');
	const body = parts.map((part) => (typeof part === 'string' ? part : part.name)).join('');
	if (!people.length) return { msgtype: 'm.text', body, 'm.mentions': {} };
	return {
		msgtype: 'm.text',
		body,
		format: 'org.matrix.custom.html',
		formatted_body: parts.map((part) => (typeof part === 'string' ? escape(part).replaceAll('\n', '<br>') : link(part))).join(''),
		'm.mentions': { user_ids: [...new Set(people.map((part) => part.user))] }
	};
}

/** "A", "A and B", "A, B and C" */
export const listed = (names: string[]) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);
