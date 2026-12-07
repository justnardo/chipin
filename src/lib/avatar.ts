/**
 * Faces for people and groups who have not uploaded a photo.
 *
 * Every person on ChipIn gets a face: their photo when they add one, warm
 * initials on a brand colour when they don't, and a gold coin when a donor
 * chooses to stay anonymous. Never a grey silhouette, which reads as "nobody".
 *
 * The colour is derived from the name rather than picked at random, so the
 * same neighbour looks the same on the campaign page, the support wall and the
 * host's dashboard.
 */

export type AvatarKind = 'person' | 'organisation' | 'anonymous';

/** Background and text pairs, each at least 4.5:1. Order is part of the contract. */
export const AVATAR_PALETTE = [
	{ bg: '#fbeecd', fg: '#7a4e00' },
	{ bg: '#e3f4f2', fg: '#036d67' },
	{ bg: '#0c1b1a', fg: '#fbf7ee' },
	{ bg: '#e4f1e9', fg: '#16663d' },
	{ bg: '#f6e1d3', fg: '#8a3b12' },
	{ bg: '#f1e9d9', fg: '#0c1b1a' }
] as const;

/** Words that never become an initial: "The Rolle family" is RF, not TR. */
const SKIP = new Set(['the', 'of', 'and', 'for', 'a', 'an', 'at', 'in', 'on', 'de', 'la']);

const ANONYMOUS = new Set(['', 'anonymous', 'anon', 'a neighbour', 'a neighbor']);

/** True when a donor chose not to show a name. */
export function isAnonymous(name: string | null | undefined): boolean {
	return ANONYMOUS.has((name ?? '').trim().toLowerCase());
}

function words(name: string): string[] {
	return name
		.normalize('NFKC')
		.split(/[\s\-_/·,.&+]+/)
		.map((w) => w.replace(/[^\p{L}\p{N}]/gu, ''))
		.filter((w) => w.length > 0);
}

/**
 * Two letters for a person (first and last name), up to three for an
 * organisation, one for a single-word name. Upper case, letters only.
 */
export function initials(name: string, kind: AvatarKind = 'person'): string {
	const all = words(name);
	const meaningful = all.filter((w) => !SKIP.has(w.toLowerCase()));
	const pool = meaningful.length > 0 ? meaningful : all;
	if (pool.length === 0) return '';
	const first = (w: string) => Array.from(w)[0].toLocaleUpperCase();
	if (pool.length === 1) return first(pool[0]);
	if (kind === 'organisation') return pool.slice(0, 3).map(first).join('');
	return first(pool[0]) + first(pool[pool.length - 1]);
}

/** Stable palette index for a name: FNV-1a over the trimmed, lower-cased name. */
export function paletteIndex(name: string): number {
	let hash = 0x811c9dc5;
	for (const ch of name.trim().toLowerCase()) {
		hash ^= ch.codePointAt(0) ?? 0;
		hash = Math.imul(hash, 0x01000193) >>> 0;
	}
	return hash % AVATAR_PALETTE.length;
}

export function paletteFor(name: string) {
	return AVATAR_PALETTE[paletteIndex(name)];
}
