/** A number from an event's ID: a hash its server makes, that no one knows before sending. */
export function chance(text: string, sides: number) {
	let hash = 2166136261;
	for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 16777619);
	hash = Math.imul(hash ^ (hash >>> 16), 2246822507);
	hash = Math.imul(hash ^ (hash >>> 13), 3266489909);
	return ((hash ^ (hash >>> 16)) >>> 0) % sides;
}

/** `n` different numbers below `count`, in the order they come up. */
export function draw(seed: string, count: number, n: number) {
	const drawn = new Set<number>();
	for (let i = 0; drawn.size < n; i++) drawn.add(chance(`${seed} ${i}`, count));
	return [...drawn];
}
