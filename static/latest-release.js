// Brings the home page's download section up to date with the app's GitHub releases, so a new
// release shows without building the site again. The page as built (src/lib/release.js) is what
// shows without JavaScript, or while GitHub can't be reached. As there, each file comes from the
// newest release that has it: a release goes out with whatever passed the release workflow's
// checks, so a build it lacks stays on the release before, labelled with its version. Each
// download link carries its file's name pattern (data-file), and so does each build's version
// label (data-version-of); a link with no match keeps the file it had. A new platform (one the
// built page lacks) shows once the site is built again.
//
// Google Play's version comes from /google-play.json, which the server keeps up to date from the
// listing (deploy/play/): Play is often a release behind GitHub, and browsers can't ask it.
(() => {
	const repo = 'estuary-chat/app';
	if (!document.querySelector('[data-release="version"]')) return;
	// What earlier versions of this script kept per tab, which could show a release out of date.
	try {
		sessionStorage.removeItem('estuary-latest-release');
	} catch {}

	let checked = 0;

	function check() {
		checked = Date.now();
		// Each on its own: one that can't be reached doesn't hold up the other.
		checkReleases().catch(() => {});
		checkPlay().catch(() => {});
	}

	async function checkPlay() {
		const response = await fetch('/google-play.json', { cache: 'no-cache' });
		if (!response.ok) return;
		const { version } = await response.json();
		if (!version) return;
		for (const label of document.querySelectorAll('[data-play-version]')) {
			label.textContent = `Version ${version}`;
			label.hidden = false;
		}
	}

	async function checkReleases() {
		// Asked afresh every time, nothing kept: with no-cache the browser asks whether its copy
		// changed, and GitHub's "not modified" doesn't count against its 60 requests an hour per
		// address.
		const response = await fetch(`https://api.github.com/repos/${repo}/releases?per_page=10`, {
			headers: { accept: 'application/vnd.github+json' },
			cache: 'no-cache'
		});
		if (response.ok) show(await response.json());
	}

	/** Versions compared number by number ("0.10.0" after "0.9.2"). */
	function compareVersions(/** @type {string} */ a, /** @type {string} */ b) {
		const x = a.split('.').map(Number);
		const y = b.split('.').map(Number);
		for (let i = 0; i < Math.max(x.length, y.length); i++) {
			const difference = (x[i] ?? 0) - (y[i] ?? 0);
			if (difference) return difference;
		}
		return 0;
	}

	/** @param {{ tag_name: string, html_url: string, draft: boolean, prerelease: boolean, assets: { name: string, state: string, browser_download_url: string }[] }[]} list */
	function show(list) {
		// Published releases with files, newest first (files still uploading don't count).
		const releases = list
			.filter((release) => !release.draft && !release.prerelease)
			.map((release) => ({
				version: release.tag_name.replace(/^v/, ''),
				url: release.html_url,
				files: release.assets.filter((asset) => asset.state === 'uploaded')
			}))
			.filter((release) => release.files.length)
			.sort((a, b) => compareVersions(b.version, a.version));
		const newest = releases[0];
		if (!newest) return;
		/** The newest release with a file matching the pattern, and that file. */
		const find = (/** @type {string} */ pattern) => {
			const regex = new RegExp(pattern);
			for (const release of releases) {
				const file = release.files.find((file) => regex.test(file.name));
				if (file) return { release, file };
			}
		};
		for (const link of document.querySelectorAll('a[data-file]')) {
			const found = find(link.dataset.file);
			if (found) link.href = found.file.browser_download_url;
		}
		for (const label of document.querySelectorAll('a[data-version-of]')) {
			const found = find(label.dataset.versionOf);
			if (!found) continue;
			label.textContent = `Version ${found.release.version}`;
			label.href = found.release.url;
			label.hidden = found.release.version === newest.version;
		}
		for (const version of document.querySelectorAll('[data-release="version"]')) {
			version.textContent = newest.version;
		}
		for (const link of document.querySelectorAll('a[data-release="notes"]')) link.href = newest.url;
		const checksums = newest.files.find((file) => file.name === 'SHA256SUMS');
		if (checksums) {
			for (const link of document.querySelectorAll('a[data-release="checksums"]')) {
				link.href = checksums.browser_download_url;
			}
		}
	}

	check();
	// A tab left open (overnight, say) checks again when it's looked at, at most once a minute.
	document.addEventListener('visibilitychange', () => {
		if (document.visibilityState === 'visible' && Date.now() - checked > 60 * 1000) check();
	});
})();
