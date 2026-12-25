// The widget library's "Copy address" buttons (src/routes/widgets). Where copying isn't allowed,
// the widget's own page opens instead, which has the address to copy by hand.
(() => {
	const status = document.querySelector('[data-copy-status]');
	/** @type {NodeListOf<HTMLButtonElement>} */
	const buttons = document.querySelectorAll('button[data-address]');
	for (const button of buttons) {
		const label = button.querySelector('[data-label]');
		const { address, page, name } = button.dataset;
		if (!status || !label || !address || !page) continue;
		const words = label.textContent;
		/** @type {ReturnType<typeof setTimeout> | undefined} */
		let timer;
		button.addEventListener('click', async () => {
			try {
				await navigator.clipboard.writeText(address);
			} catch {
				location.href = page;
				return;
			}
			button.dataset.copied = '';
			label.textContent = 'Copied';
			// Read out by screen readers. Emptied first, so copying again is read out again.
			status.textContent = '';
			requestAnimationFrame(() => (status.textContent = `Copied the address of ${name}`));
			clearTimeout(timer);
			timer = setTimeout(() => {
				delete button.dataset.copied;
				label.textContent = words;
			}, 2000);
		});
	}
})();
