/* YouTube's addresses, and the one thing asked of YouTube: a video's name, when someone adds it. */
const HOSTS = ['youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com', 'youtube-nocookie.com', 'www.youtube-nocookie.com', 'youtu.be'];
export const isVideo = (value: unknown): value is string => typeof value === 'string' && /^[\w-]{11}$/.test(value);
/** How many one link can play. */
export const AT_ONCE = 50;

/** The videos that links in `text` are to, each once; and whether there's a link to a whole playlist, which says nothing about its songs. */
export function videosIn(text: string) {
	const videos = new Set<string>();
	let lists = false;
	for (const [found] of text.matchAll(/(?<![\w.-])(?:https?:\/\/)?(?:[\w-]+\.)*(?:youtube(?:-nocookie)?\.com|youtu\.be)\/[^\s<>"']+/gi)) {
		// Without the comma or bracket after it.
		const address = found.replace(/[.,;:!?)\]]+$/, '');
		const url = URL.parse(address.startsWith('http') ? address : `https://${address}`);
		if (!url || !HOSTS.includes(url.hostname)) continue;
		const [, first, second] = url.pathname.split('/');
		const video = url.hostname === 'youtu.be' ? first : ['shorts', 'live', 'embed'].includes(first) ? second : url.searchParams.get('v');
		if (isVideo(video)) videos.add(video);
		else if (url.searchParams.has('list')) lists = true;
	}
	return { videos: [...videos], lists };
}

export type Player = 'youtube' | 'music';
export const addressOf = (video: string, player: Player) => `https://${player === 'music' ? 'music' : 'www'}.youtube.com/watch?v=${video}`;
/** Plays them one after another, on YouTube. */
export const playAll = (videos: string[]) => `https://www.youtube.com/watch_videos?video_ids=${videos.slice(0, AT_ONCE).join(',')}`;

/** A video's name; null if YouTube doesn't say, as for private ones. */
export async function nameOf(video: string): Promise<string | null> {
	try {
		const response = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(addressOf(video, 'youtube'))}`, { credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(8000) });
		const about: unknown = response.ok ? await response.json() : null;
		return typeof about === 'object' && about !== null && 'title' in about && typeof about.title === 'string' ? about.title.trim().slice(0, 200) || null : null;
	} catch {
		return null;
	}
}
