import type { SupabaseClient } from '@supabase/supabase-js';
import { describe, expect, it } from 'vitest';
import * as live from './live';

// The database's own slug rule (campaigns.slug check constraint).
const SLUG_RULE = /^[a-z0-9](?:[a-z0-9-]{1,58}[a-z0-9])$/;

const INPUT: live.NewCampaignInput = {
	title: 'Help Ms. Rolle rebuild after the storm!',
	story: 'The roof came off in the storm and the family needs help to rebuild it.',
	goalCents: 500_000,
	category: 'Emergency',
	island: 'abaco',
	location: 'Marsh Harbour, Abaco',
	hostDisplayName: 'Rolle Family',
	coverImage: '/photos/friends.jpg',
	coverImageWide: '/photos/friends-wide.jpg',
	coverAlt: 'Friends at a table',
	accounts: [
		{ bankId: 'rbc', accountName: 'J Rolle', accountNumber: '1234 5678', branch: '', handle: '' },
		{
			bankId: 'sanddollar',
			accountName: 'J Rolle',
			accountNumber: '',
			branch: '',
			handle: 'jrolle'
		}
	]
};

/** Fake client: campaign inserts fail with a unique violation `collisions` times first. */
function fakeDb(collisions = 0) {
	const calls: { kind: string; table?: string; payload?: unknown; fn?: string; args?: unknown }[] =
		[];
	let failures = collisions;
	const db = {
		from: (table: string) => ({
			insert: (payload: unknown) => {
				calls.push({ kind: 'insert', table, payload });
				if (table === 'campaigns') {
					return {
						select: () => ({
							single: async () => {
								if (failures > 0) {
									failures--;
									return { data: null, error: { code: '23505', message: 'duplicate key' } };
								}
								const slug = (payload as { slug: string }).slug;
								return { data: { id: 'c1', slug }, error: null };
							}
						})
					};
				}
				return Promise.resolve({ data: null, error: null });
			}
		}),
		rpc: async (fn: string, args: unknown) => {
			calls.push({ kind: 'rpc', fn, args });
			return { data: 'submitted', error: null };
		}
	};
	return { db: db as unknown as SupabaseClient, calls };
}

describe('makeSlug', () => {
	it('makes slugs the database accepts, with a random tail', () => {
		const a = live.makeSlug(INPUT.title);
		const b = live.makeSlug(INPUT.title);
		expect(a).toMatch(SLUG_RULE);
		expect(a.startsWith('help-ms-rolle-rebuild-after-the-storm-')).toBe(true);
		expect(a).not.toBe(b);
	});

	it('copes with accents, symbols and very long or empty titles', () => {
		expect(live.makeSlug('Café für Ñandú — 100%')).toMatch(SLUG_RULE);
		expect(live.makeSlug('x'.repeat(200))).toMatch(SLUG_RULE);
		expect(live.makeSlug('!!!')).toMatch(/^campaign-[a-z0-9]{3}$/);
	});
});

describe('createCampaign', () => {
	it('creates the draft, adds accounts in order, then submits it for review', async () => {
		const { db, calls } = fakeDb();
		const result = await live.createCampaign(db, 'host-1', INPUT);
		expect(result.id).toBe('c1');
		const accounts = calls.find((c) => c.table === 'receiving_accounts')!.payload as {
			position: number;
			campaign_id: string;
			bank_id: string;
		}[];
		expect(accounts.map((a) => [a.position, a.bank_id, a.campaign_id])).toEqual([
			[0, 'rbc', 'c1'],
			[1, 'sanddollar', 'c1']
		]);
		const last = calls.at(-1)!;
		expect(last).toMatchObject({
			kind: 'rpc',
			fn: 'host_submit_campaign',
			args: { p_campaign_id: 'c1' }
		});
		const campaign = calls[0].payload as Record<string, unknown>;
		expect(campaign).not.toHaveProperty('status');
		expect(campaign.host_id).toBe('host-1');
	});

	it('tries a new slug when one is already taken', async () => {
		const { db, calls } = fakeDb(2);
		await live.createCampaign(db, 'host-1', INPUT);
		const slugs = calls
			.filter((c) => c.table === 'campaigns')
			.map((c) => (c.payload as { slug: string }).slug);
		expect(slugs).toHaveLength(3);
		expect(new Set(slugs).size).toBe(3);
	});
});
