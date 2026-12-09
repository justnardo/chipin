import type { SupabaseClient } from '@supabase/supabase-js';
import { describe, expect, it } from 'vitest';
import * as team from './team';

function fakeDb(results: Record<string, unknown>) {
	const calls: Array<{ fn: string; args: Record<string, unknown> }> = [];
	const db = {
		rpc: async (fn: string, args: Record<string, unknown>) => {
			calls.push({ fn, args });
			const r = results[fn];
			if (r instanceof Error) return { data: null, error: { message: r.message } };
			return { data: r ?? null, error: null };
		}
	} as unknown as SupabaseClient;
	return { db, calls };
}

describe('checkTeamPage', () => {
	const ok = {
		displayName: 'Ava Smith',
		title: 'Ava walks for the choir',
		story: '',
		goalCents: 50000
	};
	it('accepts a sensible page', () => {
		expect(team.checkTeamPage(ok)).toBe('');
	});
	it('asks for a name, a title and a real goal', () => {
		expect(team.checkTeamPage({ ...ok, displayName: 'A' })).toMatch(/name/);
		expect(team.checkTeamPage({ ...ok, title: 'Hi' })).toMatch(/title/);
		expect(team.checkTeamPage({ ...ok, goalCents: 1000 })).toMatch(/\$25/);
		expect(team.checkTeamPage({ ...ok, goalCents: Number.NaN })).toMatch(/\$25/);
	});
});

describe('createTeamPage', () => {
	it('refuses bad input without calling the database', async () => {
		const { db, calls } = fakeDb({});
		await expect(
			team.createTeamPage(db, 'choir', { displayName: 'A', title: 'x', story: '', goalCents: 0 })
		).rejects.toThrow();
		expect(calls).toEqual([]);
	});

	it('sends trimmed values and returns the slug', async () => {
		const { db, calls } = fakeDb({ create_team_page: 'ava-walks-ab12c' });
		const slug = await team.createTeamPage(db, 'choir', {
			displayName: ' Ava ',
			title: ' Ava walks for the choir ',
			story: ' Every mile ',
			goalCents: 50000.4
		});
		expect(slug).toBe('ava-walks-ab12c');
		expect(calls[0].args).toMatchObject({
			p_campaign_slug: 'choir',
			p_display_name: 'Ava',
			p_title: 'Ava walks for the choir',
			p_story: 'Every mile',
			p_goal_cents: 50000
		});
	});
});

describe('fetchTeamPage', () => {
	it('maps the page and its campaign', async () => {
		const { db } = fakeDb({
			team_page: {
				id: 'p1',
				slug: 'ava-walks',
				title: 'Ava walks',
				story: '',
				goal_cents: 50000,
				display_name: 'Ava',
				avatar_path: null,
				raised_cents: 4000,
				gift_count: 1,
				hidden: false,
				created_at: '2026-12-08',
				is_mine: true,
				campaign: {
					slug: 'choir',
					title: 'Choir',
					status: 'active',
					cover_image: '/x.jpg',
					cover_alt: '',
					host_display_name: 'St Agnes',
					host_verified: true,
					host_avatar_path: null,
					host_kind: 'organisation',
					goal_cents: 800000,
					attested_cents: 4000
				}
			}
		});
		const page = await team.fetchTeamPage(db, 'ava-walks');
		expect(page?.raisedCents).toBe(4000);
		expect(page?.isMine).toBe(true);
		expect(page?.campaign.hostKind).toBe('organisation');
	});

	it('is null when the page is hidden or missing', async () => {
		const { db } = fakeDb({ team_page: null });
		expect(await team.fetchTeamPage(db, 'gone')).toBeNull();
	});
});

describe('co-host invites', () => {
	it('sends a blank name as null so the server can fall back to the email', async () => {
		const { db, calls } = fakeDb({ accept_cohost_invite: 'choir' });
		expect(await team.acceptCohostInvite(db, 'tok', '  ')).toBe('choir');
		expect(calls[0].args).toEqual({ p_token: 'tok', p_display_name: null });
	});

	it('maps the team with the owner flagged', async () => {
		const { db } = fakeDb({
			campaign_team: [
				{
					user_id: 'u1',
					display_name: 'Owner',
					avatar_path: null,
					kind: 'person',
					verified: true,
					is_owner: true
				},
				{
					user_id: 'u2',
					display_name: 'Helper',
					avatar_path: null,
					kind: 'person',
					verified: false,
					is_owner: false
				}
			]
		});
		const members = await team.fetchCampaignTeam(db, 'c1');
		expect(members.map((m) => m.isOwner)).toEqual([true, false]);
	});

	it('surfaces friendly errors', async () => {
		const { db } = fakeDb({ host_create_cohost_invite: new Error('chipin:too_many_cohosts') });
		await expect(team.createCohostInvite(db, 'c1')).rejects.toThrow();
	});
});
