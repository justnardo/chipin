import { describe, expect, it } from 'vitest';
import { pickHostNudge } from './hostNudges';

describe('pickHostNudge', () => {
	it('prioritises pending transfers above everything else', () => {
		const nudge = pickHostNudge({
			pendingCount: 2,
			confirmedCount: 5,
			receivedCents: 100_000,
			goalCents: 100_000,
			updateCount: 0,
			shareCount: 0
		});
		expect(nudge.tone).toBe('urgent');
		expect(nudge.target).toBe('inbox');
		expect(nudge.headline).toContain('2 transfers');
	});

	it('celebrates when the goal is reached with no pending transfers', () => {
		const nudge = pickHostNudge({
			pendingCount: 0,
			confirmedCount: 10,
			receivedCents: 500_000,
			goalCents: 500_000,
			updateCount: 1,
			shareCount: 12
		});
		expect(nudge.tone).toBe('celebrate');
		expect(nudge.target).toBe('updates');
	});

	it('prompts for a first update once at least one gift is confirmed', () => {
		const nudge = pickHostNudge({
			pendingCount: 0,
			confirmedCount: 2,
			receivedCents: 30_000,
			goalCents: 200_000,
			updateCount: 0,
			shareCount: 4
		});
		expect(nudge.target).toBe('updates');
		expect(nudge.badge).toBe('Momentum tip');
	});

	it('celebrates milestone sharing once past 50% with an update posted', () => {
		const nudge = pickHostNudge({
			pendingCount: 0,
			confirmedCount: 8,
			receivedCents: 600_000,
			goalCents: 800_000,
			updateCount: 2,
			shareCount: 10
		});
		expect(nudge.tone).toBe('gold');
		expect(nudge.badge).toBe('75% funded');
		expect(nudge.target).toBe('toolkit');
	});

	it('gives a launch boost nudge when no gifts or shares have happened yet', () => {
		const nudge = pickHostNudge({
			pendingCount: 0,
			confirmedCount: 0,
			receivedCents: 0,
			goalCents: 500_000,
			updateCount: 0,
			shareCount: 0
		});
		expect(nudge.badge).toBe('Launch boost');
		expect(nudge.target).toBe('toolkit');
	});

	it('directs to updates instead of toolkit when the toolkit is unavailable', () => {
		const nudge = pickHostNudge({
			pendingCount: 0,
			confirmedCount: 0,
			receivedCents: 0,
			goalCents: 500_000,
			updateCount: 0,
			shareCount: 0,
			toolkitAvailable: false
		});
		expect(nudge.target).toBe('updates');
		expect(nudge.badge).toBe('Keep supporters informed');
	});
});
