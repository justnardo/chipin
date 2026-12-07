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
	attestationVersion: 'v1',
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

type Row = Record<string, unknown>;

/**
 * A small in-memory stand-in for the Supabase client: enough of the query
 * builder for campaign creation, with switches to make steps fail.
 */
function fakeDb(
	opts: { collisions?: number; failAccounts?: number; loseSubmitReply?: number } = {}
) {
	const tables: Record<string, Row[]> = {
		campaigns: [],
		receiving_accounts: [],
		campaign_events: []
	};
	const calls: { kind: string; table?: string; payload?: unknown; fn?: string; args?: unknown }[] =
		[];
	let collisions = opts.collisions ?? 0;
	let failAccounts = opts.failAccounts ?? 0;
	let loseSubmitReply = opts.loseSubmitReply ?? 0;
	let ids = 0;

	function query(table: string) {
		const filters: ((r: Row) => boolean)[] = [];
		let op: 'select' | 'insert' | 'update' = 'select';
		let payload: Row | Row[] | null = null;
		let desc = false;
		let orderKey = '';
		const q = {
			select: () => q,
			eq: (k: string, v: unknown) => (filters.push((r) => r[k] === v), q),
			is: (k: string, v: unknown) => (filters.push((r) => (r[k] ?? null) === v), q),
			in: (k: string, vs: unknown[]) => (filters.push((r) => vs.includes(r[k])), q),
			order: (k: string, o?: { ascending?: boolean }) => (
				(orderKey = k),
				(desc = o?.ascending === false),
				q
			),
			insert: (p: Row | Row[]) => {
				op = 'insert';
				payload = p;
				calls.push({ kind: 'insert', table, payload: p });
				return q;
			},
			update: (p: Row) => {
				op = 'update';
				payload = p;
				calls.push({ kind: 'update', table, payload: p });
				return q;
			},
			single: () => run(true),
			maybeSingle: () => run(true),
			then: (ok: (v: unknown) => unknown, bad?: (e: unknown) => unknown) => run(false).then(ok, bad)
		};
		async function run(one: boolean) {
			if (op === 'insert') {
				if (table === 'campaigns' && collisions > 0) {
					collisions--;
					return { data: null, error: { code: '23505', message: 'duplicate key' } };
				}
				if (table === 'receiving_accounts' && failAccounts > 0) {
					failAccounts--;
					return { data: null, error: { code: '08006', message: 'connection lost' } };
				}
				const rows = (Array.isArray(payload) ? payload : [payload!]).map((r) => ({
					id: `${table}-${++ids}`,
					status: table === 'campaigns' ? 'draft' : undefined,
					retired_at: null,
					...r
				}));
				tables[table].push(...rows);
				return { data: one ? rows[0] : rows, error: null };
			}
			let rows = tables[table].filter((r) => filters.every((f) => f(r)));
			if (op === 'update') {
				rows.forEach((r) => Object.assign(r, payload));
				return { data: null, error: null };
			}
			if (orderKey)
				rows = [...rows].sort((a, b) => (a[orderKey]! > b[orderKey]! ? 1 : -1) * (desc ? -1 : 1));
			return { data: one ? (rows[0] ?? null) : rows, error: null };
		}
		return q;
	}

	const db = {
		from: (table: string) => query(table),
		rpc: async (fn: string, args: { p_campaign_id: string }) => {
			calls.push({ kind: 'rpc', fn, args });
			const c = tables.campaigns.find((r) => r.id === args.p_campaign_id)!;
			if (fn === 'host_attest_campaign') {
				if (c.status !== 'draft' && c.status !== 'rejected') {
					return { data: null, error: { code: 'P0001', message: 'chipin:transition_not_allowed' } };
				}
				return { data: { campaign_id: c.id }, error: null };
			}
			if (c.status !== 'draft' && c.status !== 'rejected') {
				return { data: null, error: { code: 'P0001', message: 'chipin:transition_not_allowed' } };
			}
			c.status = 'submitted';
			if (loseSubmitReply > 0) {
				loseSubmitReply--;
				return { data: null, error: { code: '08006', message: 'connection lost' } };
			}
			return { data: 'submitted', error: null };
		}
	};
	return { db: db as unknown as SupabaseClient, calls, tables };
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
		const { db, calls, tables } = fakeDb();
		const drafts: live.CampaignDraft[] = [];
		const result = await live.createCampaign(db, 'host-1', INPUT, null, (d) => drafts.push(d));
		expect(drafts).toHaveLength(1);
		expect(result.id).toBe(drafts[0].id);
		expect(tables.receiving_accounts.map((a) => [a.position, a.bank_id, a.campaign_id])).toEqual([
			[0, 'rbc', result.id],
			[1, 'sanddollar', result.id]
		]);
		// The host's confirmation is recorded after every edit, right before submitting.
		expect(calls.at(-2)).toMatchObject({
			kind: 'rpc',
			fn: 'host_attest_campaign',
			args: { p_campaign_id: result.id, p_version: 'v1' }
		});
		expect(calls.at(-1)).toMatchObject({
			kind: 'rpc',
			fn: 'host_submit_campaign',
			args: { p_campaign_id: result.id }
		});
		const campaign = calls[0].payload as Row;
		expect(campaign).not.toHaveProperty('status');
		expect(campaign.host_id).toBe('host-1');
		expect(tables.campaigns[0].status).toBe('submitted');
	});

	it('tries a new slug when one is already taken', async () => {
		const { db, calls } = fakeDb({ collisions: 2 });
		await live.createCampaign(db, 'host-1', INPUT);
		const slugs = calls
			.filter((c) => c.kind === 'insert' && c.table === 'campaigns')
			.map((c) => (c.payload as { slug: string }).slug);
		expect(slugs).toHaveLength(3);
		expect(new Set(slugs).size).toBe(3);
	});

	it('finishes the same campaign when a retry follows a failed accounts step', async () => {
		const { db, tables } = fakeDb({ failAccounts: 1 });
		let draft: live.CampaignDraft | null = null;
		await expect(
			live.createCampaign(db, 'host-1', INPUT, draft, (d) => (draft = d))
		).rejects.toThrow();
		expect(draft).not.toBeNull();
		const result = await live.createCampaign(db, 'host-1', INPUT, draft, (d) => (draft = d));
		expect(tables.campaigns).toHaveLength(1);
		expect(result.id).toBe(tables.campaigns[0].id);
		expect(tables.campaigns[0].status).toBe('submitted');
		expect(tables.receiving_accounts).toHaveLength(2);
	});

	it('does not submit twice when the first submit went through but its reply was lost', async () => {
		const { db, calls, tables } = fakeDb({ loseSubmitReply: 1 });
		let draft: live.CampaignDraft | null = null;
		await expect(
			live.createCampaign(db, 'host-1', INPUT, draft, (d) => (draft = d))
		).rejects.toThrow();
		const result = await live.createCampaign(db, 'host-1', INPUT, draft);
		expect(result.id).toBe(tables.campaigns[0].id);
		expect(tables.campaigns).toHaveLength(1);
		expect(tables.receiving_accounts).toHaveLength(2);
		expect(calls.filter((c) => c.fn === 'host_submit_campaign')).toHaveLength(1);
	});

	it('applies edits made between attempts to the existing draft', async () => {
		const { db, tables } = fakeDb({ failAccounts: 1 });
		let draft: live.CampaignDraft | null = null;
		await expect(
			live.createCampaign(db, 'host-1', INPUT, draft, (d) => (draft = d))
		).rejects.toThrow();
		const edited = {
			...INPUT,
			title: 'Rebuild the Rolle family roof',
			accounts: [INPUT.accounts[0]]
		};
		const result = await live.createCampaign(db, 'host-1', edited, draft);
		expect(tables.campaigns).toHaveLength(1);
		expect(tables.campaigns[0].title).toBe(edited.title);
		expect(result.slug.startsWith('rebuild-the-rolle-family-roof-')).toBe(true);
		const liveAccounts = tables.receiving_accounts.filter((a) => a.retired_at === null);
		expect(liveAccounts.map((a) => a.bank_id)).toEqual(['rbc']);
	});
});

describe('fetchMyCampaigns', () => {
	it('shows the reviewer note on a declined campaign', async () => {
		const { db, tables } = fakeDb();
		const base = { host_id: 'host-1', title: 'T', story: 'S', goal_cents: 1000, attested_cents: 0 };
		tables.campaigns.push(
			{ ...base, id: 'c1', slug: 'one-abc', status: 'rejected', created_at: '2026-12-02' },
			{ ...base, id: 'c2', slug: 'two-abc', status: 'active', created_at: '2026-12-01' }
		);
		tables.campaign_events.push(
			{
				campaign_id: 'c1',
				actor_kind: 'host',
				to_status: 'submitted',
				reason: 'Submitted',
				created_at: '2026-12-02T10:00'
			},
			{
				campaign_id: 'c1',
				actor_kind: 'admin',
				to_status: 'rejected',
				reason: 'Add a photo of the roof.',
				created_at: '2026-12-02T11:00'
			}
		);
		const mine = await live.fetchMyCampaigns(db, 'host-1');
		expect(mine.find((c) => c.id === 'c1')?.reviewNote).toBe('Add a photo of the roof.');
		expect(mine.find((c) => c.id === 'c2')?.reviewNote).toBeUndefined();
	});
});

describe('sendSignInCode', () => {
	const dbWith = (error: unknown) =>
		({ auth: { signInWithOtp: async () => ({ error }) } }) as unknown as SupabaseClient;

	it('says plainly when the email limit has been hit', async () => {
		const err = {
			status: 429,
			code: 'over_email_send_rate_limit',
			message: 'email rate limit exceeded'
		};
		await expect(live.sendSignInCode(dbWith(err), 'a@b.co')).rejects.toThrow(
			/Too many sign-in codes/
		);
	});

	it('keeps the general message for other failures', async () => {
		await expect(live.sendSignInCode(dbWith({ status: 500 }), 'a@b.co')).rejects.toThrow(
			/could not send a code/
		);
	});
});
