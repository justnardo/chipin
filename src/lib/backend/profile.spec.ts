import type { SupabaseClient } from '@supabase/supabase-js';
import { describe, expect, it } from 'vitest';
import * as profile from './profile';

function fakeDb(opts: {
	rpc?: Record<string, unknown>;
	session?: boolean;
	updateError?: string;
	uploadError?: string;
}) {
	const log: string[] = [];
	const db = {
		auth: { getSession: async () => ({ data: { session: opts.session === false ? null : {} } }) },
		rpc: async (fn: string) => {
			log.push('rpc:' + fn);
			return { data: opts.rpc?.[fn] ?? null, error: null };
		},
		from: (table: string) => ({
			update: (values: Record<string, unknown>) => ({
				eq: async () => {
					log.push(`update:${table}:${JSON.stringify(values)}`);
					return { error: opts.updateError ? { message: opts.updateError } : null };
				}
			})
		}),
		storage: {
			from: (bucket: string) => ({
				upload: async (path: string) => {
					log.push(`upload:${bucket}:${path}`);
					return { error: opts.uploadError ? { message: opts.uploadError } : null };
				},
				remove: async (paths: string[]) => {
					log.push(`remove:${bucket}:${paths.join(',')}`);
					return { error: null };
				}
			})
		}
	} as unknown as SupabaseClient;
	return { db, log };
}

const ID = '44444444-4444-4444-4444-444444444444';

describe('checkProfile', () => {
	it('needs a real name and a short bio', () => {
		expect(profile.checkProfile({ displayName: ' K ', bio: '', kind: 'person' })).toMatch(
			/two letters/
		);
		expect(
			profile.checkProfile({ displayName: 'Keisha', bio: 'x'.repeat(401), kind: 'person' })
		).toMatch(/400/);
		expect(profile.checkProfile({ displayName: 'Keisha', bio: 'Hi', kind: 'organisation' })).toBe(
			''
		);
	});
});

describe('checkAvatarFile', () => {
	const file = (type: string, size: number) => ({ type, size }) as unknown as File;
	it('accepts common phone photos and refuses the rest', () => {
		expect(profile.checkAvatarFile(null)).toMatch(/Choose/);
		expect(profile.checkAvatarFile(file('image/gif', 10))).toMatch(/JPG/);
		expect(profile.checkAvatarFile(file('image/jpeg', 20 * 1024 * 1024))).toMatch(/too large/);
		expect(profile.checkAvatarFile(file('image/heic', 3_000_000))).toBe('');
	});
});

describe('newAvatarPath', () => {
	it('keeps photos in the host’s own folder', () => {
		expect(profile.newAvatarPath(ID, () => 'abcd1234')).toBe(`${ID}/abcd1234.webp`);
	});
});

describe('fetchPublicProfile', () => {
	it('maps the profile and refuses ids that are not uuids', async () => {
		const { db, log } = fakeDb({
			rpc: {
				host_public_profile: {
					id: ID,
					display_name: 'Keisha Moss',
					bio: 'Reading circle',
					kind: 'organisation',
					avatar_path: null,
					verified: true,
					member_since: '2026-01-01T00:00:00Z',
					raised_cents: 318000,
					campaign_count: 2
				}
			}
		});
		const p = await profile.fetchPublicProfile(db, ID);
		expect(p?.kind).toBe('organisation');
		expect(p?.raisedCents).toBe(318000);
		expect(p?.avatarUrl).toBe('');
		expect(await profile.fetchPublicProfile(db, '../x')).toBeNull();
		expect(log).toEqual(['rpc:host_public_profile']);
	});
});

describe('fetchMyProfile', () => {
	it('is null when signed out, without calling the database', async () => {
		const { db, log } = fakeDb({ session: false });
		expect(await profile.fetchMyProfile(db)).toBeNull();
		expect(log).toEqual([]);
	});

	it('carries the menu counts', async () => {
		const { db } = fakeDb({
			rpc: {
				my_host_profile: {
					id: ID,
					display_name: 'Nardo',
					bio: '',
					kind: 'person',
					avatar_path: null,
					verified: false,
					live_campaigns: 2,
					unread: 5,
					waiting: 3
				}
			}
		});
		const me = await profile.fetchMyProfile(db);
		expect(me).toMatchObject({ liveCampaigns: 2, unread: 5, waiting: 3 });
	});
});

describe('uploadAvatar', () => {
	it('uploads, points the profile at it, then removes the old photo', async () => {
		const { db, log } = fakeDb({});
		const path = await profile.uploadAvatar(db, ID, new Blob(['x']), `${ID}/old.webp`);
		expect(path.startsWith(`${ID}/`)).toBe(true);
		expect(log[0]).toMatch(/^upload:avatars:/);
		expect(log[1]).toContain('"avatar_path"');
		expect(log[2]).toBe(`remove:avatars:${ID}/old.webp`);
	});

	it('cleans up the new file when the profile cannot be updated', async () => {
		const { db, log } = fakeDb({ updateError: 'chipin:avatar_not_yours' });
		await expect(profile.uploadAvatar(db, ID, new Blob(['x']), null)).rejects.toThrow(
			/another account/
		);
		expect(log.at(-1)).toMatch(/^remove:avatars:/);
	});
});

describe('social handles', () => {
	it('turns pasted links and @names into bare handles', () => {
		expect(profile.cleanHandle('instagram', 'https://www.instagram.com/bainreads/?hl=en')).toBe(
			'bainreads'
		);
		expect(profile.cleanHandle('instagram', '@bainreads')).toBe('bainreads');
		expect(profile.cleanHandle('tiktok', 'tiktok.com/@bain.reads')).toBe('bain.reads');
		expect(profile.cleanHandle('facebook', 'https://m.facebook.com/BainTownReads')).toBe(
			'BainTownReads'
		);
		expect(profile.cleanHandle('website', 'bainreads.org')).toBe('https://bainreads.org');
		expect(profile.cleanHandle('website', 'http://bainreads.org')).toBe('https://bainreads.org');
		expect(profile.cleanHandle('instagram', '   ')).toBe('');
	});

	it('builds links only to the network named', () => {
		expect(profile.socialUrl('tiktok', 'bain.reads')).toBe('https://tiktok.com/@bain.reads');
		expect(profile.socialUrl('website', 'javascript:alert(1)')).toBe('');
		expect(profile.socialUrl('instagram', '')).toBe('');
	});

	it('refuses odd handles and non-https sites', () => {
		const base = { displayName: 'Keisha', bio: '', kind: 'person' as const };
		const socials = { instagram: '', facebook: '', tiktok: '', website: '' };
		expect(profile.checkProfile({ ...base, socials: { ...socials, instagram: 'a b/c' } })).toMatch(
			/Instagram/
		);
		expect(
			profile.checkProfile({ ...base, socials: { ...socials, website: 'ftp://x.org' } })
		).toMatch(/https/);
		expect(profile.checkProfile({ ...base, causeTags: ['a', 'b', 'c', 'd'] })).toMatch(/up to 3/);
		expect(profile.checkProfile({ ...base, socials })).toBe('');
	});
});

describe('badges and activity', () => {
	it('keeps known badges in a fixed order', () => {
		const p = profile.mapPublicProfile({
			id: 'x',
			display_name: 'Keisha',
			bio: '',
			kind: 'person',
			avatar_path: null,
			verified: true,
			badges: [
				{ id: 'keeps_updated', earned_at: '2026-12-10' },
				{ id: 'made_up', earned_at: '2026-12-01' },
				{ id: 'verified', earned_at: '2026-12-02' }
			]
		});
		expect(p.badges.map((b) => b.id)).toEqual(['verified', 'keeps_updated']);
		expect(p.socials.website).toBe('');
	});

	it('drops activity it does not understand', () => {
		const items = profile.mapActivity([
			{ kind: 'started', at: '2026-12-01', slug: 'a', title: 'A', pct: null, detail: null },
			{ kind: 'gift', at: '2026-12-02', slug: 'a', title: 'A', pct: null, detail: 'secret' },
			{ kind: 'verified', at: '2026-12-03', slug: null, title: null, pct: null, detail: null }
		]);
		expect(items.map((i) => i.kind)).toEqual(['started', 'verified']);
		expect(items[1].slug).toBe('');
	});
});
