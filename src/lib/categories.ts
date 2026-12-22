/**
 * Every kind of fundraiser ChipIn lists, in one place.
 *
 * The set mirrors the categories people already know from the big global
 * platforms (Medical, Memorial, Emergency … Wishes) so nobody has to guess
 * where their cause belongs, but the examples and prompts are written for
 * The Bahamas: hurricane relief, church roofs, Junkanoo groups, potcake
 * rescues, Carifta trips.
 *
 * `id` is the value stored in `public.campaign_category`. Two ids predate the
 * full list and keep their database spelling: `Funeral` (shown as "Memorial")
 * and `Other` (shown as "Something else"). Renaming an enum value would break
 * every saved draft, so the label is what changes, never the id.
 */

export const CATEGORY_IDS = [
	'Medical',
	'Funeral',
	'Emergency',
	'Nonprofit',
	'Education',
	'Animal',
	'Environment',
	'Business',
	'Community',
	'Competition',
	'Creative',
	'Event',
	'Faith',
	'Family',
	'Sports',
	'Travel',
	'Volunteer',
	'Wishes',
	'Other'
] as const;

export type CampaignCategory = (typeof CATEGORY_IDS)[number];

export type CategoryInfo = {
	id: CampaignCategory;
	/** Short name for tiles, chips and filters. */
	label: string;
	/** One line of Bahamian examples. */
	examples: string;
	/** Placeholder / one-tap title suggestion on /start. */
	titleIdea: string;
	/** What a strong story in this category answers. */
	prompts: [string, string, string];
	/** Suggested goal in whole BSD (always editable). */
	goal: string;
	/** 24x24 stroke icon path data. */
	icon: string;
	/** Tile tint. */
	tone: 'aqua' | 'gold' | 'coral' | 'leaf' | 'sky' | 'ink';
};

export const CATEGORIES: readonly CategoryInfo[] = [
	{
		id: 'Medical',
		label: 'Medical',
		examples: 'Surgery, treatment abroad, hospital bills',
		titleIdea: 'Help Andrea get her surgery in Miami',
		prompts: [
			'Who is it for, and what happened?',
			'What will the money pay for: bills, flights, medicine?',
			'When is it needed by?'
		],
		goal: '10000',
		icon: 'M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10Z M12 9.5v5 M9.5 12h5',
		tone: 'coral'
	},
	{
		id: 'Funeral',
		label: 'Memorial',
		examples: 'Funeral service, burial, bringing a loved one home',
		titleIdea: 'Lay Mr. Rolle to rest with dignity',
		prompts: [
			'Who are you remembering?',
			'What does the money cover: service, burial, repast?',
			'When is the service?'
		],
		goal: '6000',
		icon: 'M12 3c1.6 2 2.4 3.6 2.4 5a2.4 2.4 0 0 1-4.8 0c0-1.4.8-3 2.4-5Z M9 11h6v10H9z M6 21h12',
		tone: 'ink'
	},
	{
		id: 'Emergency',
		label: 'Emergency',
		examples: 'Hurricane damage, house fire, a sudden loss',
		titleIdea: 'Help the Ferguson family rebuild after the storm',
		prompts: [
			'What happened, and when?',
			'What do they need first: shelter, food, repairs?',
			'Who is the money going to?'
		],
		goal: '8000',
		icon: 'M12 4 3 20h18L12 4Z M12 10v4.5 M12 17.2v.1',
		tone: 'coral'
	},
	{
		id: 'Nonprofit',
		label: 'Nonprofit',
		examples: 'Registered charities, NGOs, outreach programmes',
		titleIdea: 'Stock the Hands for Hunger pantry for Christmas',
		prompts: [
			'What does your organisation do, and for whom?',
			'What exactly will this money fund?',
			'How will supporters see the result?'
		],
		goal: '10000',
		icon: 'M4 21V9l8-5 8 5v12 M9 21v-6h6v6 M3 21h18',
		tone: 'aqua'
	},
	{
		id: 'Education',
		label: 'Education',
		examples: 'School fees, uniforms, scholarships, books',
		titleIdea: 'Send Kayla to nursing school at UB',
		prompts: [
			'Who is the student, class or school?',
			'What does the money cover: fees, books, supplies?',
			'What is the deadline?'
		],
		goal: '4000',
		icon: 'M2 9l10-5 10 5-10 5L2 9Z M6 11v5c0 1.5 2.7 3 6 3s6-1.5 6-3v-5 M22 9v6',
		tone: 'sky'
	},
	{
		id: 'Animal',
		label: 'Animal',
		examples: 'Potcake rescue, vet bills, shelters',
		titleIdea: 'Get Biscuit the potcake her leg surgery',
		prompts: [
			'Which animal or shelter is this for?',
			'What will the money pay for: vet care, food, kennels?',
			'Who is caring for them now?'
		],
		goal: '2000',
		icon: 'M12 13c-3 0-5 3-5 5a2.5 2.5 0 0 0 3.5 2.2 4 4 0 0 1 3 0A2.5 2.5 0 0 0 17 18c0-2-2-5-5-5Z M6 8.5a1.8 2.2 0 1 0 0 .1 M18 8.5a1.8 2.2 0 1 0 0 .1 M9.5 5a1.8 2.2 0 1 0 0 .1 M14.5 5a1.8 2.2 0 1 0 0 .1',
		tone: 'gold'
	},
	{
		id: 'Environment',
		label: 'Environment',
		examples: 'Reef restoration, beach clean-ups, mangroves',
		titleIdea: 'Replant the mangroves at Bonefish Pond',
		prompts: [
			'What place or ecosystem are you protecting?',
			'What will the money buy or fund?',
			'How will you show the impact?'
		],
		goal: '5000',
		icon: 'M5 19c0-8 5-13 14-14-1 9-6 14-14 14Z M5 19l7-7',
		tone: 'leaf'
	},
	{
		id: 'Business',
		label: 'Business',
		examples: 'Small shops, market stalls, getting started',
		titleIdea: 'Help Marcus open his first barber shop',
		prompts: [
			'What is the business, and who runs it?',
			'What will the money buy: equipment, stock, rent?',
			'What happens once you reach the goal?'
		],
		goal: '5000',
		icon: 'M4 10h16v10H4z M3 6h18l-1 4H4L3 6Z M10 20v-5h4v5',
		tone: 'gold'
	},
	{
		id: 'Community',
		label: 'Community',
		examples: 'Community centres, parks, clubs, neighbourhoods',
		titleIdea: 'Put a new roof on the Bain Town community centre',
		prompts: [
			'Who does this help, and how many people?',
			'What exactly will you buy or fix?',
			'How will people see that it got done?'
		],
		goal: '5000',
		icon: 'M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z M16 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z M2.5 20c0-3 2.5-5.5 5.5-5.5s5.5 2.5 5.5 5.5 M12.5 15.2c1-.5 2.2-.7 3.5-.7 3 0 5.5 2.5 5.5 5.5',
		tone: 'aqua'
	},
	{
		id: 'Competition',
		label: 'Competition',
		examples: 'Pageants, regattas, contests, science fairs',
		titleIdea: 'Get our robotics team to the world finals',
		prompts: [
			'Who is competing, and in what?',
			'What does the money cover: fees, travel, gear?',
			'When is the competition?'
		],
		goal: '4000',
		icon: 'M8 4h8v5a4 4 0 0 1-8 0V4Z M8 6H5a3 3 0 0 0 3 4 M16 6h3a3 3 0 0 1-3 4 M12 13v4 M8 20h8',
		tone: 'gold'
	},
	{
		id: 'Creative',
		label: 'Creative',
		examples: 'Music, art, film, Junkanoo costumes',
		titleIdea: 'Press our first Rake ’n’ Scrape album',
		prompts: [
			'What are you making, and who is behind it?',
			'What will the money pay for?',
			'When and where will people see or hear it?'
		],
		goal: '3000',
		icon: 'M12 3a9 9 0 0 0 0 18c1 0 1.5-.8 1.5-1.6 0-1.2-1-1.4-1-2.4 0-.9.7-1.5 1.6-1.5H16a5 5 0 0 0 5-5c0-4-4-7.5-9-7.5Z M7.5 11.5v.1 M10 7.5v.1 M14.5 7.5v.1',
		tone: 'sky'
	},
	{
		id: 'Event',
		label: 'Event',
		examples: 'Junkanoo groups, homecomings, family reunions',
		titleIdea: 'Bring the Long Island homecoming back this summer',
		prompts: [
			'What is the event, and who is it for?',
			'What does the money cover: venue, food, music?',
			'When and where is it happening?'
		],
		goal: '3000',
		icon: 'M4 6h16v14H4z M4 10h16 M8 3v4 M16 3v4 M12 13.5l1 2 2.2.3-1.6 1.5.4 2.2-2-1-2 1 .4-2.2-1.6-1.5 2.2-.3 1-2Z',
		tone: 'coral'
	},
	{
		id: 'Faith',
		label: 'Faith',
		examples: 'Church roofs, missions, ministries',
		titleIdea: 'Help restore our community hall after storm damage',
		prompts: [
			'Which church or ministry is this for?',
			'What exactly will the money fund?',
			'How will the congregation see the progress?'
		],
		goal: '8000',
		icon: 'M12 2v5 M9.5 4.5h5 M6 21V11l6-4 6 4v10 M10 21v-4a2 2 0 0 1 4 0v4 M3 21h18',
		tone: 'ink'
	},
	{
		id: 'Family',
		label: 'Family',
		examples: 'A new baby, a parent in need, getting back on your feet',
		titleIdea: 'Help the Johnson twins come home from the NICU',
		prompts: [
			'Who in the family needs help, and why now?',
			'What will the money cover?',
			'How will it change things for them?'
		],
		goal: '4000',
		icon: 'M3 11l9-7 9 7 M5 9.5V20h14V9.5 M12 18s-3-1.8-3-4a1.6 1.6 0 0 1 3-.8 1.6 1.6 0 0 1 3 .8c0 2.2-3 4-3 4Z',
		tone: 'coral'
	},
	{
		id: 'Sports',
		label: 'Sports',
		examples: 'Teams, athletes, Carifta trips, equipment',
		titleIdea: 'Send the Eleuthera under-15s to Carifta',
		prompts: [
			'Who is the athlete or team?',
			'What does the money cover: travel, gear, fees?',
			'When do they need it by?'
		],
		goal: '5000',
		icon: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z M12 7.5l4 2.8-1.5 4.7h-5L8 10.3l4-2.8Z M12 3v4.5 M20.5 9.5 16 10.3 M3.5 9.5 8 10.3 M9.5 15l-2.5 4 M14.5 15l2.5 4',
		tone: 'leaf'
	},
	{
		id: 'Travel',
		label: 'Travel',
		examples: 'Flights home, tournaments abroad, exchange trips',
		titleIdea: 'Fly Grandma Rose home to Andros for her 90th',
		prompts: [
			'Who is travelling, and where to?',
			'What does the money cover: flights, stay, visas?',
			'When is the trip?'
		],
		goal: '2500',
		icon: 'M2.5 14.5l19-7.5-2.5-2-7 2-5-2.5-2 1 3.5 3.5-3 1.2-2-1.2-1.5.8 2 2.5 Z M4 20h16',
		tone: 'sky'
	},
	{
		id: 'Volunteer',
		label: 'Volunteer',
		examples: 'Service trips, relief crews, youth mentoring',
		titleIdea: 'Fund our relief crew’s trip to rebuild in Abaco',
		prompts: [
			'Who is volunteering, and where?',
			'What will the money pay for: tools, travel, supplies?',
			'Who benefits from the work?'
		],
		goal: '3000',
		icon: 'M3 12.5l3-3 3.5 1.5 3-2.5 3 2 4.5-.5 M6 9.5V18l4 2.5 4-1.5 4 1V9.5 M10 13.5l2 1.5 2-1.5',
		tone: 'leaf'
	},
	{
		id: 'Wishes',
		label: 'Wishes',
		examples: 'A dream trip, a milestone, something special',
		titleIdea: 'Give Mr. Bethel the 80th birthday party he deserves',
		prompts: [
			'Whose wish is it, and what is it?',
			'Why does it matter so much?',
			'What will the money pay for?'
		],
		goal: '2000',
		icon: 'M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.4 6.7 19.4l1.2-6L3.4 9.3l6-.7L12 3Z',
		tone: 'gold'
	},
	{
		id: 'Other',
		label: 'Something else',
		examples: 'A local project or anything good',
		titleIdea: 'Help us bring something good to our island',
		prompts: [
			'What are you raising money for?',
			'Why does it matter to you and your people?',
			'What happens once you reach the goal?'
		],
		goal: '3000',
		icon: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z M12 8v8 M8 12h8',
		tone: 'aqua'
	}
];

const BY_ID = new Map<string, CategoryInfo>(CATEGORIES.map((c) => [c.id, c]));

export function isCampaignCategory(value: string): value is CampaignCategory {
	return BY_ID.has(value);
}

/** Full info for a stored category; unknown values fall back to "Something else". */
export function categoryInfo(id: string): CategoryInfo {
	return BY_ID.get(id) ?? (BY_ID.get('Other') as CategoryInfo);
}

/** Display label for a stored category id (e.g. `Funeral` → "Memorial"). */
export function categoryLabel(id: string): string {
	return BY_ID.get(id)?.label ?? id;
}
