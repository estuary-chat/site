import type { Raw } from './types.ts';

/** Checks for what comes from the room: anyone can send anything. A failed one ignores the change. */
export function must(condition: unknown): asserts condition {
	if (!condition) throw new Error('refused');
}

export const isRaw = (value: unknown): value is Raw => typeof value === 'object' && value !== null && !Array.isArray(value);

export const text = (value: unknown, max: number): string => {
	must(typeof value === 'string');
	const trimmed = value.trim();
	must(trimmed.length > 0 && trimmed.length <= max);
	return trimmed;
};

export const whole = (value: unknown, min: number, max: number): number => {
	must(typeof value === 'number' && Number.isSafeInteger(value) && value >= min && value <= max);
	return value;
};

export const id = (value: unknown): string => {
	must(typeof value === 'string' && /^[0-9a-f]{16}$/.test(value));
	return value;
};

/** A new one, as `id` takes them. */
export const newId = () =>
	Array.from(crypto.getRandomValues(new Uint8Array(8)), (byte) => byte.toString(16).padStart(2, '0')).join('');

export const person = (value: unknown): string => {
	must(typeof value === 'string' && value.length <= 255 && /^@[^:]*:.+/.test(value));
	return value;
};

/** One of a few fixed values. */
export const among = <const T>(value: unknown, allowed: readonly T[]): T => {
	const found = allowed.find((one) => one === value);
	must(found !== undefined);
	return found;
};

/** A UPI ID (name@bank), as India's payment apps have it. An email address has a dot in the last part. */
export const isUpi = (value: unknown): value is string => typeof value === 'string' && /^[a-z0-9._-]{2,64}@[a-z][a-z0-9]{1,31}$/i.test(value);

/** A list without repeats, each item checked by `check`. */
export const listOf = <T>(value: unknown, min: number, max: number, check: (item: unknown) => T): T[] => {
	must(Array.isArray(value) && value.length >= min && value.length <= max);
	const list = value.map((item: unknown) => check(item));
	must(new Set(list).size === list.length);
	return list;
};
