// The download section's builds: the app's GitHub releases (github.com/estuary-chat/app), read
// from GitHub's API when the site is built (src/routes/+page.server.js). Each file comes from the
// newest release that has it: a release goes out with whatever passed the release workflow's
// checks, so a build missing from the newest one (it failed, or isn't there yet) is offered from
// the release before, labelled with its version. That's the page as it's served, and what shows
// without JavaScript. In the browser, static/latest-release.js then asks GitHub again and brings
// the versions and the links up to date, so a new release shows without building the site again;
// each link carries its file's name pattern (fileKinds) for that.

//
// Google Play is listed under Android with a version of its own: a release reaches it later than
// GitHub, so its version is read from the listing itself, never taken from the releases.

const repo = 'estuary-chat/app';

export const source = `https://github.com/${repo}`;

const playListing = 'https://play.google.com/store/apps/details?id=chat.estuary';

/** The platforms in the order they're shown, with their notes. */
const platformInfo = [
	{ name: 'Android', note: 'Android 12 or later.' },
	{
		name: 'Windows',
		note: "The installers aren't from a known publisher yet, so SmartScreen may warn."
	},
	{
		name: 'Linux',
		note: 'DEB for Debian and Ubuntu, RPM for Fedora, AppImage for other distributions.'
	},
	{
		name: 'macOS',
		note: 'For Macs with Apple silicon. To open it the first time, allow it in System Settings › Privacy & Security › Open Anyway.'
	}
];

/**
 * The release's files by name (as the release workflow names them, the version aside), in the
 * order they're shown. Other files (the app bundle for Google Play) are left out.
 */
const fileKinds = [
	{ platform: 'Android', cpu: 'ARM64', label: 'APK', name: /\.apk$/ },
	{ platform: 'Windows', cpu: 'x64', label: 'MSI', name: /-x64\.msi$/ },
	{ platform: 'Windows', cpu: 'x64', label: 'EXE', name: /-x64\.exe$/ },
	{ platform: 'Windows', cpu: 'ARM64', label: 'MSI', name: /-arm64\.msi$/ },
	{ platform: 'Windows', cpu: 'ARM64', label: 'EXE', name: /-arm64\.exe$/ },
	{ platform: 'Linux', cpu: 'x64', label: 'DEB', name: /_amd64\.deb$/ },
	{ platform: 'Linux', cpu: 'x64', label: 'RPM', name: /\.x86_64\.rpm$/ },
	{ platform: 'Linux', cpu: 'x64', label: 'AppImage', name: /-x86_64\.AppImage$/ },
	{ platform: 'Linux', cpu: 'ARM64', label: 'DEB', name: /_arm64\.deb$/ },
	{ platform: 'Linux', cpu: 'ARM64', label: 'RPM', name: /\.aarch64\.rpm$/ },
	{ platform: 'Linux', cpu: 'ARM64', label: 'AppImage', name: /-aarch64\.AppImage$/ },
	{ platform: 'macOS', cpu: 'ARM64', label: 'DMG', name: /-macos-arm64\.dmg$/ }
];

/** Not out yet: shown as "coming soon", without links. macOS joins them while a release lacks it. */
const comingSoon = ['Microsoft Store'];

/** How many of the newest releases to look through for each file. */
const RELEASES = 10;

/**
 * A build: one CPU's files, all from one release ([version], [url] its page; the newest release
 * that has them).
 * @typedef {{ cpu: string, version: string, url: string,
 *   files: { label: string, url: string, match: string }[] }} Build
 * @typedef {{ name: string, note: string, builds: Build[] }} Platform
 * @typedef {{ version: string, url: string, checksums: string | undefined,
 *   platforms: Platform[], play: { url: string, version: string | undefined },
 *   comingSoon: string[] }} Release
 * @typedef {{ tag_name: string, html_url: string, draft: boolean, prerelease: boolean,
 *   assets: { name: string, state: string, browser_download_url: string }[] }} GitHubRelease
 */

/** @type {Promise<Release> | undefined} */
let latest;

/**
 * The downloads: the newest release ([Release.version] and its links) and, for each file, the
 * newest release that has it (not drafts or pre-releases). Read once per build (and per dev
 * server: GitHub allows 60 requests an hour without a token; GITHUB_TOKEN, if set, raises that).
 * A failed request fails the build rather than making a page whose links go nowhere.
 * @param {typeof fetch} fetch
 * @returns {Promise<Release>}
 */
export function latestRelease(fetch) {
	latest ??= read(fetch).catch((error) => {
		latest = undefined;
		throw error;
	});
	return latest;
}

/** @param {typeof fetch} fetch */
async function read(fetch) {
	/** @type {Record<string, string>} */
	const headers = {
		accept: 'application/vnd.github+json',
		'x-github-api-version': '2022-11-28',
		'user-agent': 'estuary-site'
	};
	if (process.env.GITHUB_TOKEN) headers.authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
	const url = `https://api.github.com/repos/${repo}/releases?per_page=${RELEASES}`;
	const response = await fetch(url, { headers });
	if (!response.ok) throw new Error(`${url}: HTTP ${response.status} ${await response.text()}`);
	return { ...describe(await response.json()), play: { url: playListing, version: await playVersion(fetch) } };
}

/**
 * The version on Google Play now, from the listing's page (Play has no API for it). The link works
 * without it, so when it can't be read the page is built without a version there, with a warning.
 * On the server, deploy/play/play-version.py reads it the same way.
 * @param {typeof fetch} fetch
 * @returns {Promise<string | undefined>}
 */
async function playVersion(fetch) {
	try {
		const response = await fetch(`${playListing}&hl=en&gl=US`, { cache: 'no-store' });
		if (!response.ok) throw new Error(`HTTP ${response.status}`);
		const version = (await response.text()).match(/\[\[\["(\d+(?:\.\d+)+)"\]\]/)?.[1];
		if (!version) throw new Error('no version in the page');
		return version;
	} catch (error) {
		console.warn(`Google Play's version is left out: ${playListing}: ${error}`);
	}
}

/**
 * Versions compared number by number ("0.10.0" after "0.9.2").
 * @param {string} a
 * @param {string} b
 */
function compareVersions(a, b) {
	const x = a.split('.').map(Number);
	const y = b.split('.').map(Number);
	for (let i = 0; i < Math.max(x.length, y.length); i++) {
		const difference = (x[i] ?? 0) - (y[i] ?? 0);
		if (difference) return difference;
	}
	return 0;
}

/**
 * @param {GitHubRelease[]} list
 * @returns {Omit<Release, 'play'>}
 */
function describe(list) {
	// Published releases with files, newest first (files still uploading don't count).
	const releases = list
		.filter((release) => !release.draft && !release.prerelease)
		.map((release) => ({
			version: release.tag_name.replace(/^v/, ''),
			url: release.html_url,
			assets: release.assets.filter((asset) => asset.state === 'uploaded')
		}))
		.filter((release) => release.assets.length)
		.sort((a, b) => compareVersions(b.version, a.version));
	const newest = releases[0];
	if (!newest) throw new Error(`None of the last ${RELEASES} releases has files`);
	/** @type {Platform[]} */
	const platforms = [];
	for (const info of platformInfo) {
		/** @type {Build[]} */
		const builds = [];
		for (const kind of fileKinds.filter((kind) => kind.platform === info.name)) {
			// The newest release with this file; a CPU's files come from one release (the one with
			// its first file), as the workflow publishes them together.
			let build = builds.find((build) => build.cpu === kind.cpu);
			const from = build ? releases.filter((release) => release.version === build?.version) : releases;
			const release = from.find((release) => release.assets.some((asset) => kind.name.test(asset.name)));
			const asset = release?.assets.find((asset) => kind.name.test(asset.name));
			if (!release || !asset) continue;
			if (!build) builds.push((build = { cpu: kind.cpu, version: release.version, url: release.url, files: [] }));
			build.files.push({ label: kind.label, url: asset.browser_download_url, match: kind.name.source });
		}
		if (builds.length) platforms.push({ ...info, builds });
	}
	if (!platforms.some((platform) => platform.name === 'Android')) {
		throw new Error(`None of the last ${RELEASES} releases has an APK`);
	}
	const hasMac = platforms.some((platform) => platform.name === 'macOS');
	return {
		version: newest.version,
		url: newest.url,
		checksums: newest.assets.find((asset) => asset.name === 'SHA256SUMS')?.browser_download_url,
		platforms,
		comingSoon: hasMac ? comingSoon : [...comingSoon, 'macOS']
	};
}
