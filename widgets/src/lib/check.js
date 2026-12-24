/** Checks for what comes from the room: anyone can send anything. A failed one ignores the change. */
export function must(condition) {
	if (!condition) throw new Error('refused');
}

export const text = (value, max) => {
	must(typeof value === 'string');
	const trimmed = value.trim();
	must(trimmed.length > 0 && trimmed.length <= max);
	return trimmed;
};

export const whole = (value, min, max) => {
	must(Number.isSafeInteger(value) && value >= min && value <= max);
	return value;
};

export const id = (value) => {
	must(typeof value === 'string' && /^[0-9a-f]{16}$/.test(value));
	return value;
};

export const person = (value) => {
	must(typeof value === 'string' && value.length <= 255 && /^@[^:]*:.+/.test(value));
	return value;
};

/** A list without repeats, each item checked by `check`. */
export const listOf = (value, min, max, check) => {
	must(Array.isArray(value) && value.length >= min && value.length <= max);
	const list = value.map(check);
	must(new Set(list).size === list.length);
	return list;
};
