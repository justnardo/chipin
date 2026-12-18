/**
 * In-memory reveal limiter. Serverless instances do not share this map, so it
 * is a first brake, not the only one: the database also records hashed IPs.
 */

const WINDOW_MS = 10 * 60 * 1000;
const MAX_HITS = 20;

type Bucket = { count: number; resetAt: number };

const buckets = new Map<string, Bucket>();

export function revealAllowed(key: string, now = Date.now()): boolean {
	const current = buckets.get(key);
	if (!current || current.resetAt <= now) {
		buckets.set(key, { count: 1, resetAt: now + WINDOW_MS });
		return true;
	}
	if (current.count >= MAX_HITS) return false;
	current.count += 1;
	return true;
}

/** Test helper: drop every bucket so cases do not leak into each other. */
export function resetRevealLimits(): void {
	buckets.clear();
}
