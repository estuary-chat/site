// Brings the home page's download section up to date with the app's latest GitHub release, so a
// new release shows without building the site again. The page as built (src/lib/release.js) is
// what shows without JavaScript, or while GitHub can't be reached. Each download link carries its
// file's name pattern (data-file), and takes the new release's file that matches it; a link with
// no match keeps the file it had. A new platform (one the built page lacks) shows once the site
// is built again.
(() => {
	const repo = 'estuary-chat/app';
	if (!document.querySelector('[data-release="version"]')) return;
	// What earlier versions of this script kept per tab, which could show a release out of date.
	try {
		sessionStorage.removeItem('estuary-latest-release');
	} catch {}

	let checked = 0;

	async function check() {
		checked = Date.now();
		// Asked afresh every time, nothing kept: with no-cache the browser asks whether its copy
		// changed, and GitHub's "not modified" doesn't count against its 60 requests an hour per
		// address.
		const response = await fetch(`https://api.github.com/repos/${repo}/releases/latest`, {
			headers: { accept: 'application/vnd.github+json' },
			cache: 'no-cache'
		});
		if (response.ok) show(await response.json());
	}

	/** @param {{ tag_name: string, html_url: string, assets: { name: string, state: string, browser_download_url: string }[] }} latest */
	function show(latest) {
		const files = latest.assets.filter((asset) => asset.state === 'uploaded');
		// As the build does: a release without the APK isn't complete yet.
		if (!files.some((file) => file.name.endsWith('.apk'))) return;
		for (const link of document.querySelectorAll('a[data-file]')) {
			const pattern = new RegExp(link.dataset.file);
			const file = files.find((file) => pattern.test(file.name));
			if (file) link.href = file.browser_download_url;
		}
		for (const version of document.querySelectorAll('[data-release="version"]')) {
			version.textContent = latest.tag_name.replace(/^v/, '');
		}
		for (const link of document.querySelectorAll('a[data-release="notes"]')) link.href = latest.html_url;
		const checksums = files.find((file) => file.name === 'SHA256SUMS');
		if (checksums) {
			for (const link of document.querySelectorAll('a[data-release="checksums"]')) {
				link.href = checksums.browser_download_url;
			}
		}
	}

	check().catch(() => {});
	// A tab left open (overnight, say) checks again when it's looked at, at most once a minute.
	document.addEventListener('visibilitychange', () => {
		if (document.visibilityState === 'visible' && Date.now() - checked > 60 * 1000) check().catch(() => {});
	});
})();
