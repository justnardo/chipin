/**
 * Host profiles: the face, the two-line bio, and the public profile page.
 * See supabase/migrations/…11_host_profiles_and_avatars.sql.
 */

import type { SupabaseClient } from '@supabase/supabase-js';
import { toChipInError } from './errors';
import { avatarUrl } from './mappers';

type Db = SupabaseClient;

export const AVATAR_BUCKET = 'avatars';
export const BIO_MAX = 400;
/** Square edge, in px, that photos are shrunk to before upload. */
export const AVATAR_EDGE = 512;

export type HostKind = 'person' | 'organisation';

type ProfileJson = {
	id: string;
	display_name: string;
	bio: string;
	kind: HostKind;
	avatar_path: string | null;
	verified: boolean;
	member_since?: string;
	raised_cents?: number;
	campaign_count?: number;
	live_campaigns?: number;
	unread?: number;
	waiting?: number;
	goals_reached?: number;
	tagline?: string;
	cause_tags?: string[];
	socials?: Partial<Record<keyof Socials, string>>;
	badges?: { id: string; earned_at: string }[];
	follower_count?: number;
};

/** Handles (and one https website), never arbitrary links. */
export type Socials = {
	instagram: string;
	facebook: string;
	tiktok: string;
	website: string;
};

export const TAGLINE_MAX = 120;
export const CAUSE_TAGS_MAX = 3;

/** Earned from what a host has done, in the order they are shown. */
export const BADGE_IDS = [
	'verified',
	'first_campaign',
	'goal_reached',
	'keeps_updated',
	'community_builder'
] as const;
export type BadgeId = (typeof BADGE_IDS)[number];
export type Badge = { id: BadgeId; earnedAt: string };

export type HostProfile = {
	id: string;
	displayName: string;
	bio: string;
	kind: HostKind;
	avatarPath: string | null;
	avatarUrl: string;
	verified: boolean;
	tagline: string;
	causeTags: string[];
	socials: Socials;
	followerCount: number;
};

export type PublicHostProfile = HostProfile & {
	memberSince: string;
	raisedCents: number;
	campaignCount: number;
	goalsReached: number;
	badges: Badge[];
};

export type MyHostProfile = HostProfile & {
	liveCampaigns: number;
	unread: number;
	/** Gifts donors reported that the host has not confirmed or queried yet. */
	waiting: number;
};

function base(j: ProfileJson): HostProfile {
	return {
		id: j.id,
		displayName: j.display_name,
		bio: j.bio ?? '',
		kind: j.kind === 'organisation' ? 'organisation' : 'person',
		avatarPath: j.avatar_path ?? null,
		avatarUrl: avatarUrl(j.avatar_path),
		verified: j.verified === true,
		tagline: j.tagline ?? '',
		causeTags: Array.isArray(j.cause_tags) ? j.cause_tags.map(String) : [],
		socials: {
			instagram: j.socials?.instagram ?? '',
			facebook: j.socials?.facebook ?? '',
			tiktok: j.socials?.tiktok ?? '',
			website: j.socials?.website ?? ''
		},
		followerCount: Number(j.follower_count ?? 0)
	};
}

function mapBadges(list: ProfileJson['badges']): Badge[] {
	const known = new Set<string>(BADGE_IDS);
	return (list ?? [])
		.filter((b) => known.has(b.id))
		.map((b) => ({ id: b.id as BadgeId, earnedAt: b.earned_at ?? '' }))
		.sort((a, b) => BADGE_IDS.indexOf(a.id) - BADGE_IDS.indexOf(b.id));
}

export function mapPublicProfile(j: ProfileJson): PublicHostProfile {
	return {
		...base(j),
		memberSince: j.member_since ?? '',
		raisedCents: Number(j.raised_cents ?? 0),
		campaignCount: Number(j.campaign_count ?? 0),
		goalsReached: Number(j.goals_reached ?? 0),
		badges: mapBadges(j.badges)
	};
}

export function mapMyProfile(j: ProfileJson): MyHostProfile {
	return {
		...base(j),
		liveCampaigns: Number(j.live_campaigns ?? 0),
		unread: Number(j.unread ?? 0),
		waiting: Number(j.waiting ?? 0)
	};
}

/** The public profile, or null when the host has nothing public yet. */
export async function fetchPublicProfile(
	db: Db,
	hostId: string
): Promise<PublicHostProfile | null> {
	if (!/^[0-9a-f-]{36}$/i.test(hostId)) return null;
	const { data, error } = await db.rpc('host_public_profile', { p_host: hostId });
	if (error) throw toChipInError(error);
	return data ? mapPublicProfile(data as ProfileJson) : null;
}

/** The signed-in host's own profile; null when signed out or not yet a host. */
export async function fetchMyProfile(db: Db): Promise<MyHostProfile | null> {
	const { data: auth } = await db.auth.getSession();
	if (!auth.session) return null;
	const { data, error } = await db.rpc('my_host_profile');
	if (error) throw toChipInError(error);
	return data ? mapMyProfile(data as ProfileJson) : null;
}

export type ProfileEdits = {
	displayName: string;
	bio: string;
	kind: HostKind;
	/** Left out, these keep their saved values. */
	tagline?: string;
	causeTags?: string[];
	socials?: Socials;
};

const HANDLE = /^@?[A-Za-z0-9._]{1,30}$/;
const FACEBOOK = /^[A-Za-z0-9.-]{1,80}$/;
const WEBSITE = /^https:\/\/[A-Za-z0-9.-]+\.[A-Za-z]{2,}(\/[^\s<>"]*)?$/;

/**
 * Turns whatever a host pastes (a full profile link, an @handle) into the bare
 * handle the database stores. Returns '' for an empty box.
 */
export function cleanHandle(network: keyof Socials, raw: string): string {
	let v = raw.trim();
	if (!v) return '';
	if (network === 'website') {
		if (!/^https?:\/\//i.test(v)) v = `https://${v}`;
		return v.replace(/^http:\/\//i, 'https://');
	}
	const hosts: Record<string, RegExp> = {
		instagram: /^(?:https?:\/\/)?(?:www\.)?instagram\.com\/([^/?#]+)/i,
		facebook: /^(?:https?:\/\/)?(?:www\.|m\.)?facebook\.com\/([^/?#]+)/i,
		tiktok: /^(?:https?:\/\/)?(?:www\.)?tiktok\.com\/@?([^/?#]+)/i
	};
	const m = v.match(hosts[network]);
	if (m) v = m[1];
	return v.replace(/^@/, '');
}

/** Public address for a stored handle. */
export function socialUrl(network: keyof Socials, handle: string): string {
	if (!handle) return '';
	switch (network) {
		case 'instagram':
			return `https://instagram.com/${encodeURIComponent(handle)}`;
		case 'facebook':
			return `https://facebook.com/${encodeURIComponent(handle)}`;
		case 'tiktok':
			return `https://tiktok.com/@${encodeURIComponent(handle)}`;
		case 'website':
			return WEBSITE.test(handle) ? handle : '';
	}
}

/** Empty string when the edits are fine, otherwise the sentence to show. */
export function checkProfile(edits: ProfileEdits): string {
	const name = edits.displayName.trim();
	if (name.length < 2) return 'Add a name of at least two letters.';
	if (name.length > 80) return 'Keep the name under 80 characters.';
	if (edits.bio.trim().length > BIO_MAX) return `Keep the bio under ${BIO_MAX} characters.`;
	if ((edits.tagline ?? '').trim().length > TAGLINE_MAX)
		return `Keep the line about what you care about under ${TAGLINE_MAX} characters.`;
	if ((edits.causeTags ?? []).length > CAUSE_TAGS_MAX)
		return `Pick up to ${CAUSE_TAGS_MAX} causes.`;
	const s = edits.socials;
	if (s) {
		if (s.instagram && !HANDLE.test(s.instagram)) return 'Check your Instagram name.';
		if (s.tiktok && !HANDLE.test(s.tiktok)) return 'Check your TikTok name.';
		if (s.facebook && !FACEBOOK.test(s.facebook)) return 'Check your Facebook page name.';
		if (s.website && !WEBSITE.test(s.website))
			return 'Your website should start with https:// and look like https://example.com.';
	}
	return '';
}

export async function saveProfile(db: Db, userId: string, edits: ProfileEdits): Promise<void> {
	const problem = checkProfile(edits);
	if (problem) throw new Error(problem);
	const { error } = await db
		.from('hosts')
		.update({
			display_name: edits.displayName.trim(),
			bio: edits.bio.trim(),
			kind: edits.kind,
			...(edits.tagline !== undefined ? { tagline: edits.tagline.trim() } : {}),
			...(edits.causeTags !== undefined ? { cause_tags: edits.causeTags } : {}),
			...(edits.socials
				? {
						social_instagram: edits.socials.instagram,
						social_facebook: edits.socials.facebook,
						social_tiktok: edits.socials.tiktok,
						social_website: edits.socials.website
					}
				: {})
		})
		.eq('id', userId);
	if (error) throw toChipInError(error);
}

/** A short random file name, so a new photo never hits a cached old one. */
export function newAvatarPath(userId: string, random: () => string = randomName): string {
	return `${userId}/${random()}.webp`;
}

function randomName(): string {
	const bytes = new Uint8Array(8);
	crypto.getRandomValues(bytes);
	return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

/** Empty string when the file can be used as a profile photo. */
export function checkAvatarFile(file: File | null): string {
	if (!file) return 'Choose a photo.';
	if (!/^image\/(jpeg|png|webp|heic|heif)$/.test(file.type)) return 'Use a JPG, PNG or WebP photo.';
	if (file.size > 15 * 1024 * 1024) return 'That photo is too large. Try one under 15 MB.';
	return '';
}

/**
 * Upload a (pre-shrunk) photo, point the profile at it, then delete the old
 * one. Returns the new path. If the profile update fails the new file is
 * removed so nothing is left orphaned.
 */
export async function uploadAvatar(
	db: Db,
	userId: string,
	photo: Blob,
	previousPath: string | null
): Promise<string> {
	const path = newAvatarPath(userId);
	const up = await db.storage
		.from(AVATAR_BUCKET)
		.upload(path, photo, { contentType: 'image/webp', cacheControl: '31536000', upsert: false });
	if (up.error) throw toChipInError(up.error);
	const { error } = await db.from('hosts').update({ avatar_path: path }).eq('id', userId);
	if (error) {
		await db.storage.from(AVATAR_BUCKET).remove([path]);
		throw toChipInError(error);
	}
	if (previousPath) await db.storage.from(AVATAR_BUCKET).remove([previousPath]);
	return path;
}

export async function removeAvatar(
	db: Db,
	userId: string,
	previousPath: string | null
): Promise<void> {
	const { error } = await db.from('hosts').update({ avatar_path: null }).eq('id', userId);
	if (error) throw toChipInError(error);
	if (previousPath) await db.storage.from(AVATAR_BUCKET).remove([previousPath]);
}

/**
 * Centre-crop and shrink a photo to a 512px WebP in the browser. Phones take
 * 4000px photos; nobody needs those on a 40px avatar, and the smaller file
 * also strips the location data cameras embed.
 */
export async function shrinkPhoto(file: File, edge = AVATAR_EDGE): Promise<Blob> {
	const bitmap = await createImageBitmap(file);
	const side = Math.min(bitmap.width, bitmap.height);
	const sx = (bitmap.width - side) / 2;
	const sy = (bitmap.height - side) / 2;
	const out = Math.min(edge, side);
	const canvas = document.createElement('canvas');
	canvas.width = out;
	canvas.height = out;
	const ctx = canvas.getContext('2d');
	if (!ctx) throw new Error('This browser cannot prepare photos.');
	ctx.drawImage(bitmap, sx, sy, side, side, 0, 0, out, out);
	bitmap.close?.();
	return await new Promise<Blob>((resolve, reject) =>
		canvas.toBlob(
			(blob) => (blob ? resolve(blob) : reject(new Error('This photo could not be prepared.'))),
			'image/webp',
			0.86
		)
	);
}

// --- Activity and following -------------------------------------------------

export type ActivityKind = 'started' | 'milestone' | 'update' | 'verified' | 'cohost';

export type ActivityItem = {
	kind: ActivityKind;
	at: string;
	slug: string;
	title: string;
	pct: number | null;
	detail: string;
};

type ActivityJson = {
	kind: string;
	at: string;
	slug: string | null;
	title: string | null;
	pct: number | null;
	detail: string | null;
};

const ACTIVITY_KINDS = new Set(['started', 'milestone', 'update', 'verified', 'cohost']);

export function mapActivity(list: ActivityJson[] | null): ActivityItem[] {
	return (list ?? [])
		.filter((e) => ACTIVITY_KINDS.has(e.kind) && e.at)
		.map((e) => ({
			kind: e.kind as ActivityKind,
			at: e.at,
			slug: e.slug ?? '',
			title: e.title ?? '',
			pct: e.pct ?? null,
			detail: e.detail ?? ''
		}));
}

/** What the host has done in public, newest first. */
export async function fetchActivity(db: Db, hostId: string): Promise<ActivityItem[]> {
	if (!/^[0-9a-f-]{36}$/i.test(hostId)) return [];
	const { data, error } = await db.rpc('host_activity', { p_host: hostId });
	if (error) throw toChipInError(error);
	return mapActivity(data as ActivityJson[] | null);
}

export type FollowResult = 'check_email' | 'too_many';

export async function followHost(db: Db, hostId: string, email: string): Promise<FollowResult> {
	const { data, error } = await db.rpc('follow_host', { p_host: hostId, p_email: email.trim() });
	if (error) throw toChipInError(error);
	return data === 'too_many' ? 'too_many' : 'check_email';
}

export type FollowedHost = { hostId: string; hostName: string };

function mapFollowed(data: unknown): FollowedHost | null {
	const j = data as { host_id?: string; host_name?: string } | null;
	return j?.host_id ? { hostId: j.host_id, hostName: j.host_name ?? '' } : null;
}

/** Null when the link is wrong, already used, or older than a week. */
export async function confirmFollow(db: Db, token: string): Promise<FollowedHost | null> {
	const { data, error } = await db.rpc('confirm_follow', { p_token: token });
	if (error) throw toChipInError(error);
	return mapFollowed(data);
}

/** Null when the link was already used. */
export async function unfollowHost(db: Db, token: string): Promise<FollowedHost | null> {
	const { data, error } = await db.rpc('unfollow_host', { p_token: token });
	if (error) throw toChipInError(error);
	return mapFollowed(data);
}
