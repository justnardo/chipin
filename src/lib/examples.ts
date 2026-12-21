/**
 * Example fundraisers shown on the live site until enough real ones exist.
 *
 * They are deliberately generic: no names, no places finer than an island, no
 * stories anyone could mistake for a real family. Each one is marked `example`,
 * has no page behind it, and is shown under a notice that says so, because a
 * made-up fundraiser that looks real is exactly what ChipIn exists to prevent.
 * Real campaigns always come first and push the examples out one by one.
 */
import { photoAlt, photoSrc, type PrototypePhotoId } from '#lib/prototype/photos.ts';
import { CAMPAIGN_ISLANDS, type CampaignIsland } from '#lib/prototype/campaigns.ts';
import type { CardCampaign } from '#lib/data/index.ts';

/** How many cards the home grid and Discover aim to show before examples stop. */
export const SHOWCASE_SIZE = 6;

export const EXAMPLE_NOTICE =
	'These are examples of what a ChipIn fundraiser looks like. They are not real fundraisers and cannot receive gifts. Photos are illustrative and totals are made up. Real fundraisers appear here as they open.';

type ExampleSeed = {
	slug: string;
	title: string;
	story: string;
	category: CardCampaign['category'];
	island: CampaignIsland;
	photo: PrototypePhotoId;
	goal: number;
	received: number;
};

const SEEDS: readonly ExampleSeed[] = [
	{
		slug: 'example-surgery',
		title: 'Surgery costs for a family member',
		story: 'A family pulling together to cover a loved one’s surgery and recovery.',
		category: 'Medical',
		island: 'gb',
		photo: 'care',
		goal: 15000,
		received: 9800
	},
	{
		slug: 'example-house-fire',
		title: 'Help a family recover after a house fire',
		story: 'Clothes, bedding and a fresh start for a family who lost their home.',
		category: 'Emergency',
		island: 'np',
		photo: 'food',
		goal: 12000,
		received: 7450
	},
	{
		slug: 'example-cookout',
		title: 'Cookout and plate sale for a family’s medical bills',
		story: 'A Saturday cookout at home, with a link for everyone who can’t make it.',
		category: 'Family',
		island: 'other',
		photo: 'plates',
		goal: 5000,
		received: 3350
	},
	{
		slug: 'example-funeral',
		title: 'Funeral costs for a loved one',
		story: 'Helping a family lay a loved one to rest with dignity.',
		category: 'Funeral',
		island: 'exuma',
		photo: 'memorial',
		goal: 6000,
		received: 4200
	},
	{
		slug: 'example-storm',
		title: 'Rebuilding a family home after the storm',
		story: 'Roofing, windows and repairs so a family can move back home.',
		category: 'Emergency',
		island: 'abaco',
		photo: 'friends',
		goal: 20000,
		received: 8600
	},
	{
		slug: 'example-school',
		title: 'Back-to-school supplies for a family',
		story: 'Uniforms, books and supplies so the children start the year ready.',
		category: 'Education',
		island: 'eleuthera',
		photo: 'reading',
		goal: 2500,
		received: 1150
	}
];

/** The example cards, in display order. */
export const EXAMPLE_CAMPAIGNS: readonly CardCampaign[] = SEEDS.map((s) => ({
	slug: s.slug,
	title: s.title,
	story: s.story,
	goalCents: s.goal * 100,
	category: s.category,
	location: CAMPAIGN_ISLANDS[s.island],
	island: s.island,
	hostName: '',
	createdAt: '2026-12-01T12:00:00.000Z',
	source: 'builtin',
	// Examples never show bank details: there is nothing to give to.
	receivingAccounts: [],
	coverImage: photoSrc(s.photo),
	coverImageWide: photoSrc(s.photo, 'wide'),
	coverAlt: photoAlt(s.photo),
	received: s.received,
	goal: s.goal,
	hasPage: false,
	example: true
}));

/**
 * Real campaigns first, then examples until the showcase is full. Once there
 * are `size` real campaigns, no examples are shown at all.
 */
export function withExamples(real: readonly CardCampaign[], size = SHOWCASE_SIZE): CardCampaign[] {
	const missing = Math.max(0, size - real.length);
	return [...real, ...EXAMPLE_CAMPAIGNS.slice(0, missing)];
}

/** True when any card in the list is an example, so the notice must show. */
export function hasExamples(cards: readonly { example?: boolean }[]): boolean {
	return cards.some((c) => c.example === true);
}
