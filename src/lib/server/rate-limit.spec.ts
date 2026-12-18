import { afterEach, describe, expect, it } from 'vitest';
import { resetRevealLimits, revealAllowed } from './rate-limit';

afterEach(() => {
	resetRevealLimits();
});

describe('revealAllowed', () => {
	it('allows a first request and then caps the same key', () => {
		const now = 1_000_000;
		for (let i = 0; i < 20; i += 1) {
			expect(revealAllowed('ip:campaign', now)).toBe(true);
		}
		expect(revealAllowed('ip:campaign', now)).toBe(false);
	});

	it('opens a new window after the previous one expires', () => {
		const now = 1_000_000;
		for (let i = 0; i < 20; i += 1) revealAllowed('ip:campaign', now);
		expect(revealAllowed('ip:campaign', now + 10 * 60 * 1000)).toBe(true);
	});
});
