// The download section's builds: the files of the app's latest GitHub release
// (github.com/estuary-chat/app), read from GitHub's API when the site is built
// (src/routes/+page.server.js). That's the page as it's served, and what shows without
// JavaScript. In the browser, static/latest-release.js then asks GitHub for the latest release
// and brings the version and the links up to date, so a new release shows without building the
// site again; each link carries its file's name pattern (fileKinds) for that.

const repo = 'estuary-chat/app';

export const source = `https://github.com/${repo}`;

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
const comingSoon = ['Google Play', 'Microsoft Store'];

/**
 * @typedef {{ name: string, note: string,
 *   builds: { cpu: string, files: { label: string, url: string, match: string }[] }[] }} Platform
 * @typedef {{ version: string, url: string, checksums: string | undefined,
 *   platforms: Platform[], comingSoon: string[] }} Release
 */

/** @type {Promise<Release> | undefined} */
let latest;

/**
 * The latest release (GitHub's latest: not a draft or a pre-release). Read once per build (and
 * per dev server: GitHub allows 60 requests an hour without a token; GITHUB_TOKEN, if set, raises
 * that). A failed request fails the build rather than making a page whose links go nowhere.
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
	const url = `https://api.github.com/repos/${repo}/releases/latest`;
	const response = await fetch(url, { headers });
	if (!response.ok) throw new Error(`${url}: HTTP ${response.status} ${await response.text()}`);
	return describe(await response.json());
}

/**
 * @param {{ tag_name: string, html_url: string,
 *   assets: { name: string, state: string, browser_download_url: string }[] }} release
 * @returns {Release}
 */
function describe(release) {
	const assets = release.assets.filter((asset) => asset.state === 'uploaded');
	/** @type {Platform[]} */
	const platforms = [];
	for (const info of platformInfo) {
		/** @type {Platform['builds']} */
		const builds = [];
		for (const kind of fileKinds.filter((kind) => kind.platform === info.name)) {
			const asset = assets.find((asset) => kind.name.test(asset.name));
			if (!asset) continue;
			let build = builds.find((build) => build.cpu === kind.cpu);
			if (!build) builds.push((build = { cpu: kind.cpu, files: [] }));
			build.files.push({ label: kind.label, url: asset.browser_download_url, match: kind.name.source });
		}
		if (builds.length) platforms.push({ ...info, builds });
	}
	if (!platforms.some((platform) => platform.name === 'Android')) {
		throw new Error(`The latest release (${release.tag_name}) has no APK: is it complete?`);
	}
	const hasMac = platforms.some((platform) => platform.name === 'macOS');
	return {
		version: release.tag_name.replace(/^v/, ''),
		url: release.html_url,
		checksums: assets.find((asset) => asset.name === 'SHA256SUMS')?.browser_download_url,
		platforms,
		comingSoon: hasMac ? comingSoon : [...comingSoon, 'macOS']
	};
}
