/* What's kept on this device only: settings, and secrets nobody else may read. Some clients' frames have no storage. */
const memory = new Map<string, string>();

export function recall(key: string): string | null {
	try {
		return localStorage.getItem(key) ?? memory.get(key) ?? null;
	} catch {
		return memory.get(key) ?? null;
	}
}

export function keep(key: string, value: string | null) {
	if (value === null) memory.delete(key);
	else memory.set(key, value);
	try {
		if (value === null) localStorage.removeItem(key);
		else localStorage.setItem(key, value);
	} catch {}
}

/** What someone's hidden cards in a game follow from, made the first time. It never leaves this device, which may have several accounts. */
export function secretOf(game: string, id: string, user: string) {
	const key = `${game} ${id} ${user}`;
	const secret = recall(key) ?? Array.from(crypto.getRandomValues(new Uint8Array(32)), (byte) => byte.toString(16).padStart(2, '0')).join('');
	keep(key, secret);
	return secret;
}
