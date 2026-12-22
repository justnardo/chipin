/**
 * Live backend calls. Every function takes the Supabase client as its first
 * argument so tests can hand in a fake; pages go through `#lib/data/index.ts` instead
 * of calling these directly.
 *
 * Donor and host writes all go through database functions (rpc). The only
 * direct table reads are public campaigns and, for a signed-in host, their own
 * campaign and accounts, which row-level security already limits.
 */

import type { SupabaseClient, User } from '@supabase/supabase-js';
import type { CampaignCategory, CampaignIsland } from '#lib/prototype/campaigns.ts';
import type { HostAction } from '#lib/prototype/reports.ts';
import { PROOF_BUCKET } from './config';
import { endOfDayInNassau } from '#lib/deadline.ts';
import { ChipInError, toChipInError } from './errors';
import {
	editedFieldsToServer,
	mapAccount,
	mapCampaign,
	mapDonorReport,
	mapHostReport,
	type AccountJson,
	type CampaignRow,
	type DonorReportJson,
	type HostReportJson,
	type LiveCampaign,
	type ReportView
} from './mappers';

type Db = SupabaseClient;

const CAMPAIGN_COLUMNS =
	'id, slug, host_id, title, story, goal_cents, category, island, location, host_display_name, ' +
	'beneficiary_name, beneficiary_relation, ' +
	'cover_image, cover_image_wide, cover_alt, gallery_images, status, attested_cents, published_at, created_at, ' +
	'host_verified, host_verified_kind, host_bank_matched, host_avatar_path, host_kind, expires_at, allow_team_pages';

/** Statuses a donor may browse. Paused/closed pages still open by link. */
const LISTED_STATUSES = ['active', 'goal_met'];
/** What a host profile lists: live and finished, never paused or in review. */
const PROFILE_STATUSES = ['active', 'goal_met', 'expired', 'closed'];

function newKey(): string {
	return crypto.randomUUID();
}

/** 24 random bytes as base64url: a 32-character status-link token. */
export function newStatusToken(): string {
	const bytes = new Uint8Array(24);
	crypto.getRandomValues(bytes);
	let binary = '';
	for (const b of bytes) binary += String.fromCharCode(b);
	return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function call<T>(db: Db, fn: string, args: Record<string, unknown>): Promise<T> {
	const { data, error } = await db.rpc(fn, args);
	if (error) throw toChipInError(error);
	return data as T;
}

// ---------------------------------------------------------------------------
// Public campaigns
// ---------------------------------------------------------------------------

export async function fetchCampaign(db: Db, slug: string): Promise<LiveCampaign | null> {
	const { data, error } = await db
		.from('campaigns')
		.select(CAMPAIGN_COLUMNS)
		.eq('slug', slug)
		.maybeSingle();
	if (error) throw toChipInError(error);
	return data ? mapCampaign(data as unknown as CampaignRow) : null;
}

/** A host's public campaigns, newest first, for their profile page. */
export async function fetchHostPublicCampaigns(db: Db, hostId: string): Promise<LiveCampaign[]> {
	const { data, error } = await db
		.from('campaigns')
		.select(CAMPAIGN_COLUMNS)
		.eq('host_id', hostId)
		.in('status', PROFILE_STATUSES)
		.order('published_at', { ascending: false });
	if (error) throw toChipInError(error);
	return ((data ?? []) as unknown as CampaignRow[]).map((row) => mapCampaign(row));
}

export async function fetchListedCampaigns(db: Db): Promise<LiveCampaign[]> {
	const { data, error } = await db
		.from('campaigns')
		.select(CAMPAIGN_COLUMNS)
		.in('status', LISTED_STATUSES)
		// Verified hosts are listed first; within each group, newest first.
		.order('host_verified', { ascending: false })
		.order('published_at', { ascending: false })
		.limit(60);
	if (error) throw toChipInError(error);
	return ((data ?? []) as unknown as CampaignRow[]).map((row) => mapCampaign(row));
}

/** Bank details, only from inside the contribute flow (threat model Option B). */
export async function revealAccounts(_db: Db, slug: string) {
	const response = await fetch('/contribute/reveal', {
		method: 'POST',
		headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
		body: JSON.stringify({ slug })
	});
	if (response.status === 429) {
		throw new ChipInError('rate_limited', 'You have done that a lot today. Try again tomorrow.');
	}
	if (!response.ok) {
		const body = (await response.json().catch(() => ({}))) as { error?: string };
		throw new ChipInError(
			body.error ?? 'campaign_not_open',
			body.error === 'campaign_not_open'
				? 'This campaign is not taking contributions right now.'
				: 'We could not load the receiving accounts. Try again.'
		);
	}
	const result = (await response.json()) as { accounts_version: number; accounts: AccountJson[] };
	return result.accounts.map(mapAccount);
}

// ---------------------------------------------------------------------------
// Donor
// ---------------------------------------------------------------------------

export type ExtractedForServer = {
	amountCents?: number;
	transferDate?: string;
	reference?: string;
	bankId?: string;
	recipientTail?: string;
	confidence?: number;
};

export type DonorReportInput = {
	slug: string;
	pledgeCents: number;
	reportedCents: number;
	transferDate: string;
	senderBankId: string;
	recipientAccountId: string;
	bankReference: string;
	contact: string;
	donorName: string;
	source: 'manual' | 'screenshot';
	/** What the screenshot reader produced BEFORE the donor edited anything. */
	extracted: ExtractedForServer;
	editedFields: string[];
	/** One key per report attempt, so a retry never files twice. */
	submitKey: string;
	/**
	 * The donor's status-link token, made in the browser before the first try.
	 * If the response is lost, retrying with the same key and token returns the
	 * same report and the donor still gets their link.
	 */
	statusToken: string;
};

export type SubmittedReport = {
	reportId: string;
	statusToken: string;
	/** Set when the report went through but the screenshot did not. */
	screenshotError: string | null;
};

export async function uploadScreenshot(db: Db, path: string, file: File): Promise<void> {
	const { error: uploadError } = await db.storage
		.from(PROOF_BUCKET)
		.upload(path, file, { contentType: file.type || 'image/jpeg', upsert: false });
	if (uploadError) throw new ChipInError('upload_failed', 'Your screenshot did not upload.');

	const { error: finalizeError } = await db.functions.invoke('finalize-proof', {
		body: { path }
	});
	if (finalizeError) {
		throw new ChipInError(
			'screenshot_rejected',
			'Your screenshot could not be processed. Use a PNG or JPEG from your banking app.'
		);
	}
}

export async function submitReport(
	db: Db,
	input: DonorReportInput,
	screenshot: File | null
): Promise<SubmittedReport> {
	const x = input.extracted;
	const result = await call<{
		report_id: string;
		status_token: string;
		screenshot_upload_path: string | null;
	}>(db, 'submit_report', {
		p_slug: input.slug,
		p_pledge_cents: input.pledgeCents,
		p_reported_cents: input.reportedCents,
		p_transfer_date: input.transferDate,
		p_sender_bank_id: input.senderBankId || 'other',
		p_recipient_account_id: input.recipientAccountId,
		p_submit_key: input.submitKey,
		p_bank_reference: input.bankReference,
		p_contact: input.contact,
		p_donor_display_name: input.donorName,
		p_source: input.source,
		p_extracted: {
			amount_cents: x.amountCents,
			transfer_date: x.transferDate,
			reference: x.reference,
			bank_id: x.bankId,
			recipient_tail: x.recipientTail,
			confidence: x.confidence
		},
		p_edited_fields: editedFieldsToServer(input.editedFields),
		p_with_screenshot: screenshot !== null,
		p_status_token: input.statusToken
	});

	let screenshotError: string | null = null;
	if (screenshot && result.screenshot_upload_path) {
		try {
			await uploadScreenshot(db, result.screenshot_upload_path, screenshot);
		} catch (err) {
			screenshotError = toChipInError(err).message;
		}
	}

	return {
		reportId: result.report_id,
		statusToken: result.status_token,
		screenshotError
	};
}

/** Add or retry a screenshot later, from the donor's status page. */
export async function attachScreenshot(db: Db, token: string, file: File): Promise<void> {
	const slot = await call<{ screenshot_upload_path: string }>(db, 'donor_open_screenshot_slot', {
		p_token: token
	});
	await uploadScreenshot(db, slot.screenshot_upload_path, file);
}

export async function fetchReportByToken(db: Db, token: string): Promise<ReportView | null> {
	const json = await call<DonorReportJson | null>(db, 'get_report_status', { p_token: token });
	return json ? mapDonorReport(json, token) : null;
}

export async function replyToClarification(db: Db, token: string, reply: string) {
	const json = await call<DonorReportJson>(db, 'donor_reply_clarification', {
		p_token: token,
		p_reply: reply,
		p_idempotency_key: newKey()
	});
	return mapDonorReport(json, token);
}

export async function revokeStatusLink(db: Db, token: string): Promise<boolean> {
	return call<boolean>(db, 'donor_revoke_status_link', { p_token: token });
}

// ---------------------------------------------------------------------------
// Host sign-in (email one-time code)
// ---------------------------------------------------------------------------

export async function sendSignInCode(db: Db, email: string): Promise<void> {
	const { error } = await db.auth.signInWithOtp({
		email,
		options: { shouldCreateUser: true }
	});
	if (error) {
		const e = error as { status?: number; code?: string };
		if (e.status === 429 || e.code === 'over_email_send_rate_limit') {
			throw new ChipInError(
				'too_many_codes',
				'Too many sign-in codes have been sent just now. Wait a little while, then try again.'
			);
		}
		throw new ChipInError('sign_in_failed', 'We could not send a code to that email. Try again.');
	}
}

export async function verifySignInCode(db: Db, email: string, code: string): Promise<User> {
	const { data, error } = await db.auth.verifyOtp({ email, token: code, type: 'email' });
	if (error || !data.user) {
		throw new ChipInError('bad_code', 'That code did not work. Check it or send a new one.');
	}
	return data.user;
}

export async function currentUser(db: Db): Promise<User | null> {
	const { data } = await db.auth.getSession();
	return data.session?.user ?? null;
}

export async function signOut(db: Db): Promise<void> {
	await db.auth.signOut();
}

/** Create the host profile on first sign-in. Safe to call every time. */
export async function ensureHostProfile(
	db: Db,
	user: User,
	displayName: string,
	kind: 'person' | 'organisation' = 'person'
): Promise<void> {
	const { data } = await db.from('hosts').select('id').eq('id', user.id).maybeSingle();
	if (data) return;
	const { error } = await db.from('hosts').insert({ id: user.id, display_name: displayName, kind });
	if (error) throw toChipInError(error);
}

// ---------------------------------------------------------------------------
// Host review
// ---------------------------------------------------------------------------

/**
 * A campaign the signed-in user owns or co-hosts, with its current receiving
 * accounts, or null. Public campaigns are readable by anyone, so membership is
 * checked explicitly rather than inferred from the row coming back.
 */
export async function fetchHostCampaign(
	db: Db,
	slug: string,
	userId: string
): Promise<LiveCampaign | null> {
	const { data, error } = await db
		.from('campaigns')
		.select(CAMPAIGN_COLUMNS)
		.eq('slug', slug)
		.maybeSingle();
	if (error) throw toChipInError(error);
	if (!data) return null;
	const row = data as unknown as CampaignRow;
	let role: 'owner' | 'cohost';
	if (row.host_id === userId) {
		role = 'owner';
	} else {
		const { data: member } = await db.rpc('is_campaign_team', { p_campaign_id: row.id });
		if (member !== true) return null;
		role = 'cohost';
	}

	const { data: accounts, error: accountsError } = await db
		.from('receiving_accounts')
		.select('id, bank_id, account_name, account_number, branch, handle, tail')
		.eq('campaign_id', row.id)
		.is('retired_at', null)
		.order('position');
	if (accountsError) throw toChipInError(accountsError);

	return { ...mapCampaign(row, ((accounts ?? []) as AccountJson[]).map(mapAccount)), role };
}

export async function fetchHostReports(db: Db, campaign: LiveCampaign): Promise<ReportView[]> {
	const rows = await call<HostReportJson[]>(db, 'host_list_reports', {
		p_campaign_id: campaign.id
	});
	return (rows ?? []).map((r) => mapHostReport(r, campaign.slug, campaign.receivingAccounts));
}

/** Default reason when the prototype UI's "Not found" button sends none. */
const NOT_FOUND_DEFAULT = 'Checked my statement for this account and could not find this transfer.';

/**
 * Run one host command. `key` must stay the same when the host retries the
 * same command after an unclear failure: the database deduplicates on it, so
 * a "Mark received" whose response was lost is not recorded twice.
 */
export async function runHostAction(
	db: Db,
	reportId: string,
	action: HostAction & { reason?: string },
	key: string = newKey()
): Promise<void> {
	switch (action.kind) {
		case 'record':
			await call(db, 'host_mark_received', {
				p_report_id: reportId,
				p_amount_cents: action.amountCents,
				p_method: action.method,
				p_idempotency_key: key
			});
			return;
		case 'clarify':
			await call(db, 'host_request_clarification', {
				p_report_id: reportId,
				p_question: action.question,
				p_idempotency_key: key
			});
			return;
		case 'not_found':
			await call(db, 'host_mark_not_found', {
				p_report_id: reportId,
				p_reason: action.reason?.trim() || NOT_FOUND_DEFAULT,
				p_idempotency_key: key
			});
			return;
		case 'void':
			await call(db, 'host_void_match', {
				p_match_id: action.allocationId,
				p_reason: action.reason,
				p_idempotency_key: key
			});
			return;
		case 'correct':
			await call(db, 'host_correct_match', {
				p_match_id: action.allocationId,
				p_amount_cents: action.amountCents,
				p_reason: action.reason,
				p_idempotency_key: key
			});
			return;
		default: {
			const exhaustive: never = action;
			throw new ChipInError('unknown', `Unhandled host action: ${JSON.stringify(exhaustive)}`);
		}
	}
}

/** Short-lived link to a donor screenshot, for the campaign's host only. */
export async function screenshotUrl(db: Db, storagePath: string): Promise<string | null> {
	const { data, error } = await db.storage.from(PROOF_BUCKET).createSignedUrl(storagePath, 60);
	if (error || !data) return null;
	return data.signedUrl;
}

// ---------------------------------------------------------------------------
// Campaign creation (host) and review (admin)
// ---------------------------------------------------------------------------

export type NewCampaignInput = {
	title: string;
	story: string;
	goalCents: number;
	category: CampaignRow['category'];
	island: CampaignRow['island'];
	location: string;
	hostDisplayName: string;
	coverImage: string;
	coverImageWide: string;
	coverAlt: string;
	galleryImages?: string[];
	/** Which wording of the host confirmation they ticked (see attestation_statement). */
	attestationVersion: string;
	/** Optional last day to give, YYYY-MM-DD on the Nassau calendar. */
	endDate?: string;
	accounts: {
		bankId: string;
		accountName: string;
		accountNumber: string;
		branch: string;
		handle: string;
	}[];
};

/** URL-safe slug from a title, plus a short random tail so two "Help Ms. Rolle" pages never collide. */
export function makeSlug(title: string): string {
	const base = title
		.toLowerCase()
		.normalize('NFKD')
		.replace(/[̀-ͯ]/g, '')
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-+|-+$/g, '')
		.slice(0, 48)
		.replace(/-+$/g, '');
	const tail = Array.from(crypto.getRandomValues(new Uint8Array(3)), (b) =>
		(b % 36).toString(36)
	).join('');
	return `${base || 'campaign'}-${tail}`;
}

/**
 * Create a draft, attach its receiving accounts, and submit it for review.
 * The database forces new campaigns to draft and to the caller as host, so a
 * tampered client cannot publish directly or create one for someone else.
 */
/** A campaign row that was created but may not have been submitted yet. */
export type CampaignDraft = { id: string; slug: string; title: string };

function campaignFields(input: NewCampaignInput) {
	return {
		title: input.title,
		story: input.story,
		goal_cents: input.goalCents,
		category: input.category,
		island: input.island,
		location: input.location,
		host_display_name: input.hostDisplayName,
		cover_image: input.coverImage,
		cover_image_wide: input.coverImageWide,
		cover_alt: input.coverAlt,
		gallery_images: (input.galleryImages ?? []).slice(0, 5),
		expires_at: input.endDate ? endOfDayInNassau(input.endDate) : null
	};
}

function accountRows(campaignId: string, input: NewCampaignInput) {
	return input.accounts.map((a, position) => ({
		campaign_id: campaignId,
		position,
		bank_id: a.bankId,
		account_name: a.accountName,
		account_number: a.accountNumber,
		branch: a.branch,
		handle: a.handle
	}));
}

const ACCOUNT_KEYS = ['bank_id', 'account_name', 'account_number', 'branch', 'handle'] as const;

function sameAccounts(a: Record<string, unknown>[], b: Record<string, unknown>[]): boolean {
	const key = (rows: Record<string, unknown>[]) =>
		JSON.stringify(rows.map((r) => ACCOUNT_KEYS.map((k) => r[k] ?? '')));
	return key(a) === key(b);
}

async function insertDraft(
	db: Db,
	userId: string,
	input: NewCampaignInput
): Promise<CampaignDraft> {
	for (let attempt = 0; attempt < 3; attempt++) {
		const { data, error } = await db
			.from('campaigns')
			.insert({ slug: makeSlug(input.title), host_id: userId, ...campaignFields(input) })
			.select('id, slug')
			.single();
		if (!error && data) {
			const row = data as { id: string; slug: string };
			return { id: row.id, slug: row.slug, title: input.title };
		}
		// 23505: slug already taken. Try another tail; anything else is real.
		if (error && (error as { code?: string }).code !== '23505') throw toChipInError(error);
	}
	throw new ChipInError('slug_taken', 'Could not create the campaign. Try again.');
}

/** Bring an unsubmitted draft up to date with what the host has now. */
async function refreshDraft(
	db: Db,
	draft: CampaignDraft,
	input: NewCampaignInput,
	status: string
): Promise<CampaignDraft> {
	const fields = campaignFields(input);
	// A reviewed campaign keeps its address; only a draft gets a new one.
	if (status === 'draft' && input.title !== draft.title) {
		const slug = makeSlug(input.title);
		const { error } = await db
			.from('campaigns')
			.update({ ...fields, slug })
			.eq('id', draft.id);
		if (!error) return { id: draft.id, slug, title: input.title };
		if ((error as { code?: string }).code !== '23505') throw toChipInError(error);
	}
	const { error } = await db.from('campaigns').update(fields).eq('id', draft.id);
	if (error) throw toChipInError(error);
	return { ...draft, title: input.title };
}

/** Make the draft's live receiving accounts match the form, touching nothing if they already do. */
async function syncAccounts(db: Db, campaignId: string, input: NewCampaignInput): Promise<void> {
	const wanted = accountRows(campaignId, input);
	const { data, error } = await db
		.from('receiving_accounts')
		.select('id, bank_id, account_name, account_number, branch, handle')
		.eq('campaign_id', campaignId)
		.is('retired_at', null)
		.order('position', { ascending: true });
	if (error) throw toChipInError(error);
	const current = (data ?? []) as { id: string }[];
	if (current.length > 0 && sameAccounts(current, wanted)) return;
	if (current.length > 0) {
		const { error: retireError } = await db
			.from('receiving_accounts')
			.update({ retired_at: new Date().toISOString() })
			.in(
				'id',
				current.map((r) => r.id)
			);
		if (retireError) throw toChipInError(retireError);
	}
	const { error: insertError } = await db.from('receiving_accounts').insert(wanted);
	if (insertError) throw toChipInError(insertError);
}

/**
 * Create a campaign, add where donors send money, and submit it for review.
 * ChipIn reviews every campaign before it can be seen; the database refuses
 * anything else. Pass back the draft from a failed attempt (handed to
 * `onDraft` as soon as it exists) and a retry finishes that campaign instead
 * of creating a second one. If the earlier submit went through but its
 * answer was lost, the retry sees that and stops.
 */
export async function createCampaign(
	db: Db,
	userId: string,
	input: NewCampaignInput,
	draft: CampaignDraft | null = null,
	onDraft: (draft: CampaignDraft) => void = () => {}
): Promise<{ id: string; slug: string }> {
	let current = draft;
	if (current) {
		const { data, error } = await db
			.from('campaigns')
			.select('status')
			.eq('id', current.id)
			.maybeSingle();
		if (error) throw toChipInError(error);
		const status = (data as { status?: string } | null)?.status;
		if (!status) {
			current = null; // gone; start again
		} else if (status !== 'draft' && status !== 'rejected') {
			return { id: current.id, slug: current.slug }; // already submitted
		} else {
			current = await refreshDraft(db, current, input, status);
			onDraft(current);
		}
	}
	if (!current) {
		current = await insertDraft(db, userId, input);
		onDraft(current);
	}
	await syncAccounts(db, current.id, input);
	// The host's confirmation is recorded last, after every edit, because the
	// database only accepts a submission confirmed after the latest change.
	await call(db, 'host_attest_campaign', {
		p_campaign_id: current.id,
		p_version: input.attestationVersion
	});
	await call(db, 'host_submit_campaign', { p_campaign_id: current.id });
	return { id: current.id, slug: current.slug };
}

export type CampaignDetailsPatch = {
	title: string;
	story: string;
	category: CampaignCategory;
	island: CampaignIsland;
	location: string;
	hostDisplayName: string;
	/** Optional beneficiary name when raising funds on someone else's behalf. */
	beneficiaryName?: string;
	/** Optional relationship to the beneficiary. */
	beneficiaryRelation?: string;
	/** Only updated while the campaign is still a draft or rejected (locked once live). */
	goalCents?: number;
};

export async function updateCampaignDetails(
	db: Db,
	campaignId: string,
	patch: CampaignDetailsPatch
): Promise<void> {
	const fields: Record<string, unknown> = {
		title: patch.title.trim(),
		story: patch.story.trim(),
		category: patch.category,
		island: patch.island,
		location: patch.location.trim(),
		host_display_name: patch.hostDisplayName.trim()
	};
	if (patch.beneficiaryName !== undefined) {
		fields.beneficiary_name = patch.beneficiaryName.trim() || null;
	}
	if (patch.beneficiaryRelation !== undefined) {
		fields.beneficiary_relation = patch.beneficiaryRelation.trim() || null;
	}
	if (patch.goalCents !== undefined) {
		fields.goal_cents = patch.goalCents;
	}
	const { error } = await db.from('campaigns').update(fields).eq('id', campaignId);
	if (error) throw toChipInError(error);
}

export type HostStatusTarget = 'paused' | 'withdrawn' | 'closed';

export async function setHostCampaignStatus(
	db: Db,
	campaignId: string,
	to: HostStatusTarget,
	reason: string
): Promise<string> {
	return call<string>(db, 'host_set_campaign_status', {
		p_campaign_id: campaignId,
		p_to: to,
		p_reason: reason.trim()
	});
}

export async function fetchMyCampaigns(db: Db, userId: string): Promise<LiveCampaign[]> {
	const { data, error } = await db
		.from('campaigns')
		.select(CAMPAIGN_COLUMNS)
		.eq('host_id', userId)
		.order('created_at', { ascending: false });
	if (error) throw toChipInError(error);
	const owned = ((data ?? []) as unknown as CampaignRow[]).map((row): LiveCampaign => ({
		...mapCampaign(row),
		role: 'owner'
	}));
	const campaigns = [...owned, ...(await fetchCohostedCampaigns(db))];
	const flagged = campaigns.filter((c) => c.status === 'rejected' || c.status === 'paused');
	if (flagged.length === 0) return campaigns;
	// The reviewer's reason is the newest ChipIn (admin) decision that put the
	// campaign in the state it is in now.
	const { data: events, error: eventsError } = await db
		.from('campaign_events')
		.select('campaign_id, to_status, reason, created_at')
		.in(
			'campaign_id',
			flagged.map((c) => c.id)
		)
		.eq('actor_kind', 'admin')
		.order('created_at', { ascending: false });
	if (eventsError) return campaigns; // the list still helps without notes
	const notes = new Map<string, string>();
	for (const e of (events ?? []) as { campaign_id: string; to_status: string; reason: string }[]) {
		const c = flagged.find((f) => f.id === e.campaign_id);
		if (c && !notes.has(c.id) && e.to_status === c.status && e.reason) notes.set(c.id, e.reason);
	}
	return campaigns.map((c) => (notes.has(c.id) ? { ...c, reviewNote: notes.get(c.id) } : c));
}

/** Campaigns the user helps run but does not own. Empty if that lookup fails. */
async function fetchCohostedCampaigns(db: Db): Promise<LiveCampaign[]> {
	try {
		const { data: ids, error } = await db.rpc('my_cohosted_campaign_ids');
		if (error || !Array.isArray(ids) || ids.length === 0) return [];
		const { data } = await db
			.from('campaigns')
			.select(CAMPAIGN_COLUMNS)
			.in('id', ids as string[])
			.order('created_at', { ascending: false });
		return ((data ?? []) as unknown as CampaignRow[]).map((row): LiveCampaign => ({
			...mapCampaign(row),
			role: 'cohost'
		}));
	} catch {
		return [];
	}
}

export async function amIAdmin(db: Db): Promise<boolean> {
	const { data, error } = await db.rpc('is_admin');
	return !error && data === true;
}

export async function amIStaff(db: Db): Promise<boolean> {
	const { data, error } = await db.rpc('is_staff');
	return !error && data === true;
}

/** Campaigns waiting on a reviewer, with the accounts the reviewer must check. */
export async function fetchReviewQueue(db: Db): Promise<LiveCampaign[]> {
	const { data, error } = await db
		.from('campaigns')
		.select(CAMPAIGN_COLUMNS)
		.in('status', ['submitted', 'under_review', 'paused'])
		.order('updated_at', { ascending: true });
	if (error) throw toChipInError(error);
	const rows = (data ?? []) as unknown as CampaignRow[];
	if (rows.length === 0) return [];
	const { data: accounts, error: accountsError } = await db
		.from('receiving_accounts')
		.select('id, campaign_id, bank_id, account_name, account_number, branch, handle, tail')
		.in(
			'campaign_id',
			rows.map((r) => r.id)
		)
		.is('retired_at', null)
		.order('position');
	if (accountsError) throw toChipInError(accountsError);
	const byCampaign = new Map<string, AccountJson[]>();
	for (const a of (accounts ?? []) as (AccountJson & { campaign_id: string })[]) {
		byCampaign.set(a.campaign_id, [...(byCampaign.get(a.campaign_id) ?? []), a]);
	}
	return rows.map((row) => mapCampaign(row, (byCampaign.get(row.id) ?? []).map(mapAccount)));
}

export async function reviewCampaign(
	db: Db,
	campaignId: string,
	to: 'active' | 'rejected' | 'under_review',
	reason: string
): Promise<void> {
	await call(db, 'admin_set_campaign_status', {
		p_campaign_id: campaignId,
		p_to: to,
		p_reason: reason
	});
}

// ---------------------------------------------------------------------------
// Recent gifts (public)
// ---------------------------------------------------------------------------

export type PublicGift = { name: string; amountCents: number; at: string };

/** The latest gifts the host confirmed. Names are '' unless the donor chose to show them. */
export async function fetchRecentGifts(db: Db, slug: string): Promise<PublicGift[]> {
	const rows = await call<{ name: string; amount_cents: number; at: string }[] | null>(
		db,
		'campaign_recent_gifts',
		{ p_slug: slug, p_limit: 6 }
	);
	return (rows ?? []).map((r) => ({
		name: r.name ?? '',
		amountCents: Number(r.amount_cents),
		at: r.at
	}));
}

/** The donor's own choice to show their name on the campaign page. */
export async function setDonorNameShown(db: Db, token: string, show: boolean): Promise<boolean> {
	return (await call<boolean>(db, 'donor_show_name', { p_token: token, p_show: show })) === true;
}
