// Brings the home page's download section up to date with the app's latest GitHub release, so a
// new release shows without building the site again. The page as built (src/lib/release.js) is
// what shows without JavaScript, or while GitHub can't be reached. Each download link carries its
// file's name pattern (data-file), and takes the new release's file that matches it; a link with
// no match keeps the file it had. A new platform (one the built page lacks) shows once the site
// is built again.
(async () => {
	const repo = 'estuary-chat/app';
	const key = 'estuary-latest-release';
	const shown = document.querySelector('[data-release="version"]')?.textContent.trim();
	if (!shown) return;

	// GitHub allows 60 requests an hour per address without a token: one per visit, not per page.
	let release;
	try {
		const kept = JSON.parse(sessionStorage.getItem(key) ?? 'null');
		if (kept && Date.now() - kept.at < 10 * 60 * 1000) release = kept.release;
	} catch {}
	if (!release) {
		const response = await fetch(`https://api.github.com/repos/${repo}/releases/latest`, {
			headers: { accept: 'application/vnd.github+json' }
		});
		if (!response.ok) return;
		const latest = await response.json();
		release = {
			version: latest.tag_name.replace(/^v/, ''),
			url: latest.html_url,
			files: latest.assets
				.filter((asset) => asset.state === 'uploaded')
				.map((asset) => ({ name: asset.name, url: asset.browser_download_url }))
		};
		try {
			sessionStorage.setItem(key, JSON.stringify({ at: Date.now(), release }));
		} catch {}
	}

	// As the build does: a release without the APK isn't complete yet.
	if (release.version === shown || !release.files.some((file) => file.name.endsWith('.apk'))) return;

	for (const link of document.querySelectorAll('a[data-file]')) {
		const pattern = new RegExp(link.dataset.file);
		const file = release.files.find((file) => pattern.test(file.name));
		if (file) link.href = file.url;
	}
	for (const version of document.querySelectorAll('[data-release="version"]')) {
		version.textContent = release.version;
	}
	for (const link of document.querySelectorAll('a[data-release="notes"]')) link.href = release.url;
	const checksums = release.files.find((file) => file.name === 'SHA256SUMS');
	if (checksums) {
		for (const link of document.querySelectorAll('a[data-release="checksums"]')) link.href = checksums.url;
	}
})().catch(() => {});
