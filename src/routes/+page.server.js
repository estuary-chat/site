import { latestRelease } from '#lib/release.js';

// Runs when the page is prerendered (npm run build): the download section's files come from the
// app's latest GitHub release.
export async function load({ fetch }) {
	return { release: await latestRelease(fetch) };
}
