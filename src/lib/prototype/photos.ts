import { asset } from '$app/paths';
import type { AssetPath } from '$app/types';

/**
 * The prototype's local imagery, served from ChipIn's own origin.
 *
 * These were originally six Unsplash URLs hotlinked straight from the visitor's
 * browser, which leaked visitor IPs and campaign referrers to a third-party CDN.
 * Every byte below now comes from ChipIn's own origin (`static/photos/`).
 *
 * The scenes are locally generated illustrative Bahamian community scenes
 * (rather than borrowed stock photos of strangers or real children). Even so,
 * `PROTOTYPE_PHOTO_DISCLOSURE` must stay visible on any page that shows one —
 * see the site footer and the campaign prototype banner. It is a build gate,
 * not a nicety, so no donor reads an illustrative scene as documentary proof of
 * an active fundraiser.
 */
export const PROTOTYPE_PHOTOS = {
	friends:
		'Young Bahamian volunteers collaborating with laptops and youth supplies inside a bright modern community centre',
	reading:
		'A Bahamian teacher reading colourful books and exploring a tablet with students in a sunlit modern school library',
	gathering:
		'Youth athletes and their coach huddling and smiling together on a newly resurfaced outdoor court at golden hour',
	food: 'Community volunteers packing relief boxes with fresh groceries and bottled water in a bright modern distribution centre',
	table:
		'Bahamian friends and neighbours sharing lunch together around a sunlit modern courtyard table framed by palms',
	kitchen:
		'Community chefs and volunteers preparing fresh warm meals together in a gleaming modern stainless-steel kitchen',
	plates:
		'Freshly plated Bahamian grilled snapper, seasoned rice, sweet plantains, mango salad, and limeade on a bright cafe table',
	produce:
		'A proud young Bahamian entrepreneur smiling behind the counter of a bright modern cafe and neighbourhood boutique',
	care: 'A Bahamian grandmother laughing and holding hands with her daughter and grandson on a sunlit modern living room sofa',
	memorial:
		'An arrangement of white orchids, lilies, and fresh palm fronds in a minimal ceramic vase in a calm sunlit sanctuary'
} as const;

export type PrototypePhotoId = keyof typeof PROTOTYPE_PHOTOS;

/**
 * Rendered wherever a prototype cover appears. Plain, unlinked, and not behind a tap.
 *
 * Covers both halves: the imagery is illustrative (not real people or real
 * fundraisers) and the prototype campaigns, hosts, and totals beside it are
 * fictional. Dropping either half leaves a donor reading the other as a claim
 * about this campaign.
 */
export const PROTOTYPE_PHOTO_DISCLOSURE =
	'Illustrative prototype imagery — not photographs of real people or active fundraisers. Final photography will be commissioned locally, with consent, and served from ChipIn’s origin. Prototype campaigns, hosts, and totals are fictional.';

/**
 * Three roles per scene, because `object-fit: cover` crops rather than fits and
 * the slots disagree about shape.
 *
 * - `full`   the generated original (1248x832 3:2 scenes).
 * - `square` centre crop to the short edge — the 4:3 cards, the 4:5 film frames,
 *            and the small rows.
 * - `wide`   horizontal band crop (~40:19 aspect ratio) framed around the people
 *            and action so campaign cover bands never crop heads or tables.
 *
 * Nothing is upscaled anywhere.
 */
export type PhotoAspect = 'square' | 'wide' | 'full';

/**
 * Exact intrinsic dimensions of each generated source so `width`/`height`
 * attributes reserve the right box before the bytes land.
 */
const SOURCE_SIZE: Record<PrototypePhotoId, { width: number; height: number }> = {
	friends: { width: 1248, height: 832 },
	reading: { width: 1248, height: 832 },
	gathering: { width: 1248, height: 832 },
	food: { width: 1248, height: 832 },
	table: { width: 1248, height: 832 },
	kitchen: { width: 1248, height: 832 },
	plates: { width: 1248, height: 832 },
	produce: { width: 1248, height: 832 },
	care: { width: 1248, height: 832 },
	memorial: { width: 1248, height: 832 }
};

/**
 * The `wide` role's nominal intrinsic size (~40:19, matching the 1400/665 band
 * ratio at native 1248px width with zero upscaling).
 */
export const PHOTO_BAND = { width: 1248, height: 593 } as const;

/**
 * Resolved with `asset`, like the bank marks, so a subpath deploy still resolves.
 */
export function photoSrc(id: PrototypePhotoId, aspect: PhotoAspect = 'square'): string {
	const suffix = aspect === 'full' ? '' : `-${aspect}`;
	return asset(`photos/${id}${suffix}.jpg` as AssetPath);
}

export function photoAlt(id: PrototypePhotoId): string {
	return PROTOTYPE_PHOTOS[id];
}

/** Intrinsic size of a role, for markup that must not shift while loading. */
export function photoSize(
	id: PrototypePhotoId,
	aspect: PhotoAspect = 'square'
): { width: number; height: number } {
	const src = SOURCE_SIZE[id];
	if (aspect === 'wide') {
		return { width: src.width, height: Math.round((src.width * 665) / 1400) };
	}
	if (aspect === 'full') return { ...src };
	const edge = Math.min(src.width, src.height);
	return { width: edge, height: edge };
}
