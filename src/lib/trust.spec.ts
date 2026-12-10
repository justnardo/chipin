import { describe, expect, it } from 'vitest';
import { badgeLabel, badgeSummary, buildAccountabilitySignals } from './trust';

describe('trust & verification helpers', () => {
	it('returns distinct labels for person vs organisation badges', () => {
		expect(badgeLabel('person')).toBe('Verified host');
		expect(badgeLabel('organisation')).toBe('Verified organisation');
	});

	it('includes bank name match details when confirmed and preserves the non-custodial boundary', () => {
		const person = badgeSummary({ kind: 'person', bankMatched: true });
		expect(person.details).toHaveLength(2);
		expect(person.details[1]).toMatch(/receiving bank account name matched/i);
		expect(person.boundary).toMatch(/never holds money/i);

		const org = badgeSummary({ kind: 'organisation', bankMatched: false });
		expect(org.details).toHaveLength(2);
		expect(org.details[0]).toMatch(/organisation/i);
		expect(org.boundary).toMatch(/not how funds are spent/i);
	});

	it('builds factual accountability signals without labelling funds as verified', () => {
		const signals = buildAccountabilitySignals({
			confirmedGifts: 12,
			updateCount: 3,
			verifiedCohosts: 2,
			bankMatched: true
		});
		expect(signals.map((s) => s.id)).toEqual(['bank-match', 'gifts', 'updates', 'cohosts']);
		expect(signals[1].label).toBe('12 gifts confirmed by host');
		expect(signals[2].label).toBe('3 updates posted');
		expect(signals[3].label).toBe('Co-hosted by 2 verified hosts');
		for (const s of signals) {
			expect(s.label).not.toMatch(/verified payment|verified funds/i);
		}
	});

	it('omits zero-count signals cleanly', () => {
		expect(
			buildAccountabilitySignals({
				confirmedGifts: 0,
				updateCount: 0,
				verifiedCohosts: 0,
				bankMatched: false
			})
		).toEqual([]);
	});
});
