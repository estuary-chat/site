/** Copies text; false if the client's frame allows neither way of doing it. */
export async function copy(text: string): Promise<boolean> {
	try {
		await navigator.clipboard.writeText(text);
		return true;
	} catch {
		// Older clients' frames don't pass on the clipboard permission.
		const field = document.createElement('textarea');
		field.value = text;
		field.setAttribute('readonly', '');
		field.className = 'visually-hidden';
		const last = document.activeElement;
		// Next to what was pressed: outside an open dialog nothing can be selected.
		(last?.parentElement ?? document.body).append(field);
		field.select();
		const copied = document.execCommand('copy');
		field.remove();
		if (last instanceof HTMLElement) last.focus();
		return copied;
	}
}
