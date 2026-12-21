import { describe, expect, it } from 'vitest';
import { EXAMPLE_CAMPAIGNS, SHOWCASE_SIZE, hasExamples, withExamples } from './examples.ts';
import type { CardCampaign } from '#lib/data/index.ts';

const real = (slug: string): CardCampaign =>
	({ ...EXAMPLE_CAMPAIGNS[0], slug, example: false, hasPage: true }) as CardCampaign;

describe('example fundraisers', () => {
	it('fills an empty site with six labelled examples', () => {
		const cards = withExamples([]);
		expect(cards).toHaveLength(SHOWCASE_SIZE);
		expect(cards.every((c) => c.example === true)).toBe(true);
		expect(hasExamples(cards)).toBe(true);
	});

	it('puts real fundraisers first and only tops up the rest', () => {
		const cards = withExamples([real('a'), real('b')]);
		expect(cards.map((c) => c.slug).slice(0, 2)).toEqual(['a', 'b']);
		expect(cards.filter((c) => c.example)).toHaveLength(SHOWCASE_SIZE - 2);
	});

	it('disappears once there are enough real fundraisers', () => {
		const six = Array.from({ length: SHOWCASE_SIZE }, (_, i) => real(`r${i}`));
		expect(withExamples(six)).toEqual(six);
		expect(hasExamples(withExamples(six))).toBe(false);
	});

	it('never links, takes gifts, or names anyone', () => {
		for (const c of EXAMPLE_CAMPAIGNS) {
			expect(c.hasPage).toBe(false);
			expect(c.receivingAccounts).toEqual([]);
			expect(c.hostName).toBe('');
			expect(c.slug.startsWith('example-')).toBe(true);
		}
	});
});
