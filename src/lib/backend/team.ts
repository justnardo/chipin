/**
 * Co-hosts and team fundraising pages.
 * See supabase/migrations/…13_cohosts_and_team_pages.sql.
 */

import type { SupabaseClient } from '@supabase/supabase-js';
import { toChipInError } from './errors';
import { avatarUrl } from './mappers';

type Db = SupabaseClient;

async function call<T>(db: Db, fn: string, args: Record<string, unknown> = {}): Promise<T> {
	const { data, error } = await db.rpc(fn, args);
	if (error) throw toChipInError(error);
	return data as T;
}

// ---------------------------------------------------------------------------
// Co-hosts
// ---------------------------------------------------------------------------

export type TeamMember = {
	userId: string;
	displayName: string;
	avatarUrl: string;
	kind: 'person' | 'organisation';
	verified: boolean;
	isOwner: boolean;
};

type MemberJson = {
	user_id?: string;
	display_name: string;
	avatar_path: string | null;
	kind: string;
	verified: boolean;
	is_owner?: boolean;
};

export function mapMember(j: MemberJson): TeamMember {
	return {
		userId: j.user_id ?? '',
		displayName: j.display_name,
		avatarUrl: avatarUrl(j.avatar_path),
		kind: j.kind === 'organisation' ? 'organisation' : 'person',
		verified: j.verified === true,
		isOwner: j.is_owner === true
	};
}

/** Owner only: a one-time link token for /join/<token>, good for seven days. */
export async function createCohostInvite(db: Db, campaignId: string): Promise<string> {
	return call<string>(db, 'host_create_cohost_invite', { p_campaign_id: campaignId });
}

export type InvitePreview = {
	campaignTitle: string;
	campaignSlug: string;
	hostName: string;
	coverImage: string;
};

export async function previewCohostInvite(db: Db, token: string): Promise<InvitePreview | null> {
	const j = await call<{
		campaign_title: string;
		campaign_slug: string;
		host_name: string;
		cover_image: string;
	} | null>(db, 'cohost_invite_preview', { p_token: token });
	return j
		? {
				campaignTitle: j.campaign_title,
				campaignSlug: j.campaign_slug,
				hostName: j.host_name,
				coverImage: j.cover_image
			}
		: null;
}

/** Signed in: join the team. Returns the campaign slug. */
export async function acceptCohostInvite(
	db: Db,
	token: string,
	displayName: string
): Promise<string> {
	return call<string>(db, 'accept_cohost_invite', {
		p_token: token,
		p_display_name: displayName.trim() || null
	});
}

/** Owner removes a co-host, or a co-host passes their own id to leave. */
export async function removeCohost(db: Db, campaignId: string, userId: string): Promise<void> {
	await call(db, 'remove_cohost', { p_campaign_id: campaignId, p_user: userId });
}

export async function revokeCohostInvites(db: Db, campaignId: string): Promise<number> {
	return call<number>(db, 'host_revoke_cohost_invites', { p_campaign_id: campaignId });
}

export async function fetchCampaignTeam(db: Db, campaignId: string): Promise<TeamMember[]> {
	const rows = await call<MemberJson[] | null>(db, 'campaign_team', { p_campaign_id: campaignId });
	return (rows ?? []).map(mapMember);
}

export async function fetchPublicCohosts(db: Db, slug: string): Promise<TeamMember[]> {
	const rows = await call<MemberJson[] | null>(db, 'campaign_cohosts_public', { p_slug: slug });
	return (rows ?? []).map(mapMember);
}

// ---------------------------------------------------------------------------
// Team pages
// ---------------------------------------------------------------------------

export type TeamPage = {
	id: string;
	slug: string;
	title: string;
	story: string;
	goalCents: number;
	displayName: string;
	avatarUrl: string;
	raisedCents: number;
	giftCount: number;
	hidden: boolean;
	createdAt: string;
};

export type TeamPageWithCampaign = TeamPage & {
	isMine: boolean;
	campaign: {
		slug: string;
		title: string;
		status: string;
		coverImage: string;
		coverAlt: string;
		hostName: string;
		hostVerified: boolean;
		hostVerifiedKind: 'person' | 'organisation';
		hostBankMatched: boolean;
		hostAvatar: string;
		hostKind: 'person' | 'organisation';
		goalCents: number;
		attestedCents: number;
	};
};

type PageJson = {
	id: string;
	slug: string;
	title: string;
	story: string;
	goal_cents: number;
	display_name: string;
	avatar_path: string | null;
	raised_cents: number;
	gift_count: number;
	hidden: boolean;
	created_at: string;
	is_mine?: boolean;
	campaign?: {
		slug: string;
		title: string;
		status: string;
		cover_image: string;
		cover_alt: string;
		host_display_name: string;
		host_verified: boolean;
		host_verified_kind?: 'person' | 'organisation' | null;
		host_bank_matched?: boolean;
		host_avatar_path: string | null;
		host_kind: string;
		goal_cents: number;
		attested_cents: number;
	};
};

export function mapTeamPage(j: PageJson): TeamPage {
	return {
		id: j.id,
		slug: j.slug,
		title: j.title,
		story: j.story ?? '',
		goalCents: Number(j.goal_cents),
		displayName: j.display_name,
		avatarUrl: avatarUrl(j.avatar_path),
		raisedCents: Number(j.raised_cents ?? 0),
		giftCount: Number(j.gift_count ?? 0),
		hidden: j.hidden === true,
		createdAt: j.created_at
	};
}

export async function fetchTeamPage(db: Db, slug: string): Promise<TeamPageWithCampaign | null> {
	const j = await call<PageJson | null>(db, 'team_page', { p_slug: slug });
	if (!j || !j.campaign) return null;
	const c = j.campaign;
	return {
		...mapTeamPage(j),
		isMine: j.is_mine === true,
		campaign: {
			slug: c.slug,
			title: c.title,
			status: c.status,
			coverImage: c.cover_image,
			coverAlt: c.cover_alt,
			hostName: c.host_display_name,
			hostVerified: c.host_verified === true,
			hostVerifiedKind: c.host_verified_kind === 'organisation' ? 'organisation' : 'person',
			hostBankMatched: c.host_bank_matched === true,
			hostAvatar: avatarUrl(c.host_avatar_path),
			hostKind: c.host_kind === 'organisation' ? 'organisation' : 'person',
			goalCents: Number(c.goal_cents),
			attestedCents: Number(c.attested_cents)
		}
	};
}

export async function fetchCampaignTeamPages(db: Db, campaignSlug: string): Promise<TeamPage[]> {
	const rows = await call<PageJson[] | null>(db, 'campaign_team_pages', {
		p_campaign_slug: campaignSlug
	});
	return (rows ?? []).map(mapTeamPage);
}

export type NewTeamPage = { displayName: string; title: string; story: string; goalCents: number };

/** Empty string when fine, otherwise the sentence to show. */
export function checkTeamPage(p: NewTeamPage): string {
	if (p.displayName.trim().length < 2) return 'Add your name as supporters will see it.';
	if (p.title.trim().length < 5) return 'Give your page a title of at least five letters.';
	if (p.title.trim().length > 100) return 'Keep the title under 100 characters.';
	if (p.story.trim().length > 1500) return 'Keep your story under 1,500 characters.';
	if (!Number.isFinite(p.goalCents) || p.goalCents < 2500) return 'Set a goal of at least BSD $25.';
	if (p.goalCents > 100_000_000) return 'That goal is too large.';
	return '';
}

/** Returns the new page's slug. */
export async function createTeamPage(
	db: Db,
	campaignSlug: string,
	p: NewTeamPage
): Promise<string> {
	const problem = checkTeamPage(p);
	if (problem) throw new Error(problem);
	return call<string>(db, 'create_team_page', {
		p_campaign_slug: campaignSlug,
		p_display_name: p.displayName.trim(),
		p_title: p.title.trim(),
		p_story: p.story.trim(),
		p_goal_cents: Math.round(p.goalCents)
	});
}

export async function setTeamPageHidden(db: Db, pageId: string, hidden: boolean): Promise<void> {
	await call(db, 'host_set_team_page_hidden', { p_page_id: pageId, p_hidden: hidden });
}

/** Owner only (the database refuses anyone else). */
export async function setAllowTeamPages(db: Db, campaignId: string, allow: boolean): Promise<void> {
	const { error } = await db
		.from('campaigns')
		.update({ allow_team_pages: allow })
		.eq('id', campaignId);
	if (error) throw toChipInError(error);
}

/** Tag a just-reported gift with the team page it came through. Best effort. */
export async function attributeTeamPage(
	db: Db,
	statusToken: string,
	teamSlug: string
): Promise<boolean> {
	return (
		(await call<boolean>(db, 'donor_attribute_team_page', {
			p_token: statusToken,
			p_team_slug: teamSlug
		})) === true
	);
}

export async function fetchMyTeamPages(
	db: Db
): Promise<Array<TeamPage & { campaignSlug: string; campaignTitle: string }>> {
	const rows = await call<Array<
		PageJson & { campaign_slug: string; campaign_title: string }
	> | null>(db, 'my_team_pages');
	return (rows ?? []).map((r) => ({
		...mapTeamPage(r),
		campaignSlug: r.campaign_slug,
		campaignTitle: r.campaign_title
	}));
}
