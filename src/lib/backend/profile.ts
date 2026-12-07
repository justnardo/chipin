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
};

export type HostProfile = {
	id: string;
	displayName: string;
	bio: string;
	kind: HostKind;
	avatarPath: string | null;
	avatarUrl: string;
	verified: boolean;
};

export type PublicHostProfile = HostProfile & {
	memberSince: string;
	raisedCents: number;
	campaignCount: number;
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
		verified: j.verified === true
	};
}

export function mapPublicProfile(j: ProfileJson): PublicHostProfile {
	return {
		...base(j),
		memberSince: j.member_since ?? '',
		raisedCents: Number(j.raised_cents ?? 0),
		campaignCount: Number(j.campaign_count ?? 0)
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

export type ProfileEdits = { displayName: string; bio: string; kind: HostKind };

/** Empty string when the edits are fine, otherwise the sentence to show. */
export function checkProfile(edits: ProfileEdits): string {
	const name = edits.displayName.trim();
	if (name.length < 2) return 'Add a name of at least two letters.';
	if (name.length > 80) return 'Keep the name under 80 characters.';
	if (edits.bio.trim().length > BIO_MAX) return `Keep the bio under ${BIO_MAX} characters.`;
	return '';
}

export async function saveProfile(db: Db, userId: string, edits: ProfileEdits): Promise<void> {
	const problem = checkProfile(edits);
	if (problem) throw new Error(problem);
	const { error } = await db
		.from('hosts')
		.update({ display_name: edits.displayName.trim(), bio: edits.bio.trim(), kind: edits.kind })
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
