import type { PageServerLoad } from './$types';
import { latestRelease } from '#lib/release.ts';

// Runs when the page is prerendered (npm run build): the download section's files come from the
// app's latest GitHub release.
export const load: PageServerLoad = async ({ fetch }) => ({ release: await latestRelease(fetch) });
