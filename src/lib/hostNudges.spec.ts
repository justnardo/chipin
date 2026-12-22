import { describe, expect, it } from 'vitest';
import { countOverduePending, pickHostNudge } from './hostNudges';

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

	it('prioritises overdue transfers above regular pending transfers', () => {
		const nudge = pickHostNudge({
			pendingCount: 3,
			overdueCount: 2,
			overdueCents: 45_000,
			confirmedCount: 5,
			receivedCents: 100_000,
			goalCents: 200_000,
			updateCount: 1,
			shareCount: 4
		});
		expect(nudge.tone).toBe('urgent');
		expect(nudge.badge).toBe('Overdue check');
		expect(nudge.headline).toContain('2 transfers');
		expect(nudge.target).toBe('inbox');
	});
});

describe('countOverduePending', () => {
	it('counts only pending reports past their expected clearing window', () => {
		const now = new Date('2026-12-22T12:00:00Z');
		const result = countOverduePending(
			[
				// Same-bank (rbc -> rbc), sent 5 days ago -> overdue
				{
					status: 'submitted',
					reportedCents: 25_000,
					transferDate: '2026-12-17',
					senderBankId: 'rbc',
					recipientBankId: 'rbc'
				},
				// Same-bank, sent today -> not overdue yet
				{
					status: 'submitted',
					reportedCents: 10_000,
					transferDate: '2026-12-22',
					senderBankId: 'rbc',
					recipientBankId: 'rbc'
				},
				// Already confirmed -> ignored
				{
					status: 'marked_received',
					reportedCents: 50_000,
					transferDate: '2026-12-10',
					senderBankId: 'rbc',
					recipientBankId: 'rbc'
				}
			],
			'rbc',
			now
		);
		expect(result).toEqual({ count: 1, cents: 25_000 });
	});
});
