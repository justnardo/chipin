/**
 * Live backend calls. Every function takes the Supabase client as its first
 * argument so tests can hand in a fake; pages go through `$lib/data` instead
 * of calling these directly.
 *
 * Donor and host writes all go through database functions (rpc). The only
 * direct table reads are public campaigns and, for a signed-in host, their own
 * campaign and accounts, which row-level security already limits.
 */

import type { SupabaseClient, User } from '@supabase/supabase-js';
import type { HostAction } from '$lib/prototype/reports';
import { PROOF_BUCKET } from './config';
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
	'cover_image, cover_image_wide, cover_alt, status, attested_cents, published_at, created_at';

/** Statuses a donor may browse. Paused/closed pages still open by link. */
const LISTED_STATUSES = ['active', 'goal_met'];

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

export async function fetchListedCampaigns(db: Db): Promise<LiveCampaign[]> {
	const { data, error } = await db
		.from('campaigns')
		.select(CAMPAIGN_COLUMNS)
		.in('status', LISTED_STATUSES)
		.order('published_at', { ascending: false })
		.limit(60);
	if (error) throw toChipInError(error);
	return ((data ?? []) as unknown as CampaignRow[]).map((row) => mapCampaign(row));
}

/** Bank details, only from inside the contribute flow (threat model Option B). */
export async function revealAccounts(db: Db, slug: string) {
	const result = await call<{ accounts_version: number; accounts: AccountJson[] }>(
		db,
		'reveal_receiving_accounts',
		{ p_slug: slug }
	);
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
export async function ensureHostProfile(db: Db, user: User, displayName: string): Promise<void> {
	const { data } = await db.from('hosts').select('id').eq('id', user.id).maybeSingle();
	if (data) return;
	const { error } = await db.from('hosts').insert({ id: user.id, display_name: displayName });
	if (error) throw toChipInError(error);
}

// ---------------------------------------------------------------------------
// Host review
// ---------------------------------------------------------------------------

/** The signed-in host's own campaign, with its current receiving accounts. */
export async function fetchHostCampaign(
	db: Db,
	slug: string,
	userId: string
): Promise<LiveCampaign | null> {
	const { data, error } = await db
		.from('campaigns')
		.select(CAMPAIGN_COLUMNS)
		.eq('slug', slug)
		.eq('host_id', userId)
		.maybeSingle();
	if (error) throw toChipInError(error);
	if (!data) return null;
	const row = data as unknown as CampaignRow;

	const { data: accounts, error: accountsError } = await db
		.from('receiving_accounts')
		.select('id, bank_id, account_name, account_number, branch, handle, tail')
		.eq('campaign_id', row.id)
		.is('retired_at', null)
		.order('position');
	if (accountsError) throw toChipInError(accountsError);

	return mapCampaign(row, ((accounts ?? []) as AccountJson[]).map(mapAccount));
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
	}
}

/** Short-lived link to a donor screenshot, for the campaign's host only. */
export async function screenshotUrl(db: Db, storagePath: string): Promise<string | null> {
	const { data, error } = await db.storage.from(PROOF_BUCKET).createSignedUrl(storagePath, 60);
	if (error || !data) return null;
	return data.signedUrl;
}
