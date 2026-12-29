// An administrator comes back to /microsoft from Microsoft's approval page, which adds what
// happened to the address. Says so at the top, and clears the address: it names the organisation.
(() => {
	const answer = new URLSearchParams(location.search);
	const refused = answer.has('error');
	if (!refused && answer.get('admin_consent')?.toLowerCase() !== 'true') return;
	const result = document.querySelector(`[data-result="${refused ? 'refused' : 'approved'}"]`);
	if (result instanceof HTMLElement) result.hidden = false;
	history.replaceState(null, '', location.pathname);
})();
