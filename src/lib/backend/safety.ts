/**
 * Safety calls: the host confirmation, community reports, host ID
 * verification and the reviewer queues for both.
 *
 * Like live.ts, every function takes the client first so tests can pass a
 * fake, and pages reach these through `#lib/data/index.ts`. Every rule (who may report,
 * how often, who may see an ID photo, that a review agent can never reject)
 * is enforced by the database; nothing here is the protection.
 */

import type { SupabaseClient } from '@supabase/supabase-js';
import { ChipInError, toChipInError } from './errors';

type Db = SupabaseClient;

export const VERIFICATION_BUCKET = 'host-verifications';

/** The wording hosts tick, kept here too so the form never shows an empty box. */
export const ATTESTATION_FALLBACK = {
	version: 'v1',
	text:
		'I confirm this campaign is for a real cause, everything I have shared is true, and the ' +
		'money raised will be used as I have described. I understand that ChipIn never holds or ' +
		'moves donations, does not check how funds are spent, and may pause or remove a campaign ' +
		'and keep a record of it if it is reported or found to be false.'
} as const;

export type Attestation = { version: string; text: string };

async function call<T>(db: Db, fn: string, args: Record<string, unknown> = {}): Promise<T> {
	const { data, error } = await db.rpc(fn, args);
	if (error) throw toChipInError(error);
	return data as T;
}

export async function fetchAttestation(db: Db): Promise<Attestation> {
	try {
		const result = await call<Attestation | null>(db, 'attestation_statement');
		return result?.text ? result : ATTESTATION_FALLBACK;
	} catch {
		return ATTESTATION_FALLBACK;
	}
}

// ---------------------------------------------------------------------------
// Community reports
// ---------------------------------------------------------------------------

export const REPORT_REASONS = [
	{ value: 'scam_or_fraud', label: 'Scam or fraud' },
	{ value: 'impersonation', label: 'Pretending to be someone else' },
	{ value: 'misleading', label: 'Misleading or false information' },
	{ value: 'not_a_real_need', label: 'Not a real need' },
	{ value: 'prohibited_purpose', label: 'Not allowed on ChipIn (for example a party)' },
	{ value: 'offensive', label: 'Offensive content' },
	{ value: 'other', label: 'Something else' }
] as const;

export type ReportReason = (typeof REPORT_REASONS)[number]['value'];

export type CampaignReportInput = {
	slug: string;
	reason: ReportReason;
	details: string;
	contact: string;
};

/** True when this person had already reported it; the report still counts once. */
export async function reportCampaign(db: Db, input: CampaignReportInput): Promise<boolean> {
	const result = await call<{ received: boolean; duplicate: boolean }>(db, 'report_campaign', {
		p_slug: input.slug,
		p_reason: input.reason,
		p_details: input.details.trim(),
		p_contact: input.contact.trim()
	});
	return result.duplicate;
}

export type CampaignReportRow = {
	id: string;
	campaignId: string;
	campaignTitle: string;
	campaignSlug: string;
	campaignStatus: string;
	hostName: string;
	reason: string;
	reasonLabel: string;
	details: string;
	contact: string;
	status: 'open' | 'dismissed' | 'actioned';
	createdAt: string;
	openForCampaign: number;
};

type CampaignReportJson = {
	id: string;
	campaign_id: string;
	campaign_title: string;
	campaign_slug: string;
	campaign_status: string;
	host_display_name: string;
	reason: string;
	reason_label: string;
	details: string;
	contact: string;
	status: CampaignReportRow['status'];
	created_at: string;
	open_reports_for_campaign: number;
};

export async function fetchCampaignReports(
	db: Db,
	status: CampaignReportRow['status'] = 'open'
): Promise<CampaignReportRow[]> {
	const rows = await call<CampaignReportJson[]>(db, 'admin_list_campaign_reports', {
		p_status: status
	});
	return (rows ?? []).map((r) => ({
		id: r.id,
		campaignId: r.campaign_id,
		campaignTitle: r.campaign_title,
		campaignSlug: r.campaign_slug,
		campaignStatus: r.campaign_status,
		hostName: r.host_display_name,
		reason: r.reason,
		reasonLabel: r.reason_label,
		details: r.details,
		contact: r.contact,
		status: r.status,
		createdAt: r.created_at,
		openForCampaign: Number(r.open_reports_for_campaign)
	}));
}

/**
 * Close every open report on a campaign. "Dismissed" reopens a campaign that
 * reports paused; "actioned" leaves it as it is (or takes it down).
 */
export async function resolveCampaignReports(
	db: Db,
	campaignId: string,
	outcome: 'dismissed' | 'actioned',
	note: string
): Promise<void> {
	await call(db, 'admin_resolve_campaign_reports', {
		p_campaign_id: campaignId,
		p_outcome: outcome,
		p_note: note.trim()
	});
}

// ---------------------------------------------------------------------------
// Host ID verification
// ---------------------------------------------------------------------------

export const ID_TYPES = [
	{ value: 'passport', label: 'Passport' },
	{ value: 'drivers_licence', label: "Driver's licence" },
	{ value: 'voter_card', label: "Voter's card" },
	{ value: 'other_government_id', label: 'Other government ID' }
] as const;

export type IdType = (typeof ID_TYPES)[number]['value'];

export type VerificationState = 'none' | 'collecting' | 'pending' | 'approved' | 'rejected';

export type VerificationKind = 'person' | 'organisation';

export type HostVerification = {
	verified: boolean;
	verifiedAt: string | null;
	kind: VerificationKind;
	bankNameMatched: boolean;
	state: VerificationState;
	submittedAt: string | null;
	/** Why the last check was declined, written by ChipIn. */
	note: string;
};

type StatusJson = {
	verified: boolean;
	verified_at: string | null;
	verified_kind?: VerificationKind | null;
	bank_name_matched?: boolean;
	latest: {
		status: string;
		verification_kind?: VerificationKind;
		submitted_at: string | null;
		note: string;
	} | null;
} | null;

export async function fetchVerification(db: Db): Promise<HostVerification> {
	const json = await call<StatusJson>(db, 'host_verification_status');
	const latest = json?.latest ?? null;
	let state: VerificationState = 'none';
	if (json?.verified) state = 'approved';
	else if (latest?.status === 'pending') state = 'pending';
	else if (latest?.status === 'rejected') state = 'rejected';
	return {
		verified: json?.verified === true,
		verifiedAt: json?.verified_at ?? null,
		kind: json?.verified_kind ?? latest?.verification_kind ?? 'person',
		bankNameMatched: json?.bank_name_matched === true,
		state,
		submittedAt: latest?.submitted_at ?? null,
		note: latest?.status === 'rejected' ? (latest.note ?? '') : ''
	};
}

const MAX_PHOTO_BYTES = 8 * 1024 * 1024;
const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

export function checkPhoto(file: File | null, what: string): string {
	if (!file) return `Add the ${what}.`;
	if (!PHOTO_TYPES.includes(file.type)) return `The ${what} must be a JPEG, PNG or WebP photo.`;
	if (file.size > MAX_PHOTO_BYTES) return `The ${what} is over 8 MB. Take a smaller photo.`;
	return '';
}

export type VerificationSubmitOptions = {
	kind?: VerificationKind;
	orgName?: string;
	orgDoc?: File | null;
};

/**
 * Open an upload window, put verification photos into the private bucket, and send
 * them for review. The window lasts 30 minutes and only this host can write to
 * it; nobody but a ChipIn reviewer can read the files, and they are deleted
 * once a decision is made.
 */
export async function submitVerification(
	db: Db,
	idType: IdType,
	idPhoto: File,
	selfie: File,
	options: VerificationSubmitOptions = {}
): Promise<void> {
	const kind = options.kind ?? 'person';
	const orgName = options.orgName?.trim() ?? '';
	const params: Record<string, unknown> = { p_id_type: idType };
	if (kind === 'organisation') {
		params.p_kind = 'organisation';
		params.p_org_name = orgName;
	}

	const slot = await call<{
		verification_id: string;
		id_upload_path: string;
		selfie_upload_path: string;
		org_doc_upload_path?: string | null;
	}>(db, 'host_start_verification', params);

	const uploads: Array<[string, File]> = [
		[slot.id_upload_path, idPhoto],
		[slot.selfie_upload_path, selfie]
	];
	if (kind === 'organisation' && slot.org_doc_upload_path && options.orgDoc) {
		uploads.push([slot.org_doc_upload_path, options.orgDoc]);
	}

	const bucket = db.storage.from(VERIFICATION_BUCKET);
	for (const [path, file] of uploads) {
		const { error } = await bucket.upload(path, file, { contentType: file.type, upsert: false });
		if (error) {
			throw new ChipInError(
				'upload_failed',
				'A photo did not upload. Check your connection and try again.'
			);
		}
	}

	await call(db, 'host_submit_verification', { p_verification_id: slot.verification_id });
}

export type VerificationReviewRow = {
	id: string;
	hostId: string;
	hostName: string;
	hostEmail: string;
	hostPhone: string;
	idType: string;
	verificationKind: VerificationKind;
	orgName: string;
	orgDocPath: string | null;
	receivingAccountNames: string[];
	receivingAccountIds: string[];
	status: 'pending' | 'flagged';
	idPath: string;
	selfiePath: string;
	submittedAt: string | null;
	agentNote: string;
	liveCampaigns: number;
};

type VerificationReviewJson = {
	id: string;
	host_id: string;
	host_name: string;
	host_email: string;
	host_phone: string | null;
	id_type: string;
	verification_kind?: VerificationKind;
	org_name?: string | null;
	org_doc_path?: string | null;
	receiving_account_names?: string[] | null;
	receiving_account_ids?: string[] | null;
	status: VerificationReviewRow['status'];
	id_path: string;
	selfie_path: string;
	submitted_at: string | null;
	agent_grade: Record<string, unknown> | null;
	live_campaigns: number;
};

/** Checks waiting for a decision: new ones, and ones your review agent flagged. */
export async function fetchVerificationQueue(db: Db): Promise<VerificationReviewRow[]> {
	const rows = await call<VerificationReviewJson[]>(db, 'admin_list_verifications', {
		p_status: null
	});
	return (rows ?? []).map((r) => ({
		id: r.id,
		hostId: r.host_id,
		hostName: r.host_name,
		hostEmail: r.host_email,
		hostPhone: r.host_phone ?? '',
		idType: r.id_type,
		verificationKind: r.verification_kind ?? 'person',
		orgName: r.org_name ?? '',
		orgDocPath: r.org_doc_path ?? null,
		receivingAccountNames: Array.isArray(r.receiving_account_names)
			? r.receiving_account_names
			: [],
		receivingAccountIds: Array.isArray(r.receiving_account_ids) ? r.receiving_account_ids : [],
		status: r.status,
		idPath: r.id_path,
		selfiePath: r.selfie_path,
		submittedAt: r.submitted_at,
		agentNote: typeof r.agent_grade?.flag_note === 'string' ? r.agent_grade.flag_note : '',
		liveCampaigns: Number(r.live_campaigns)
	}));
}

/** A one-minute link to an ID photo. Only reviewers can get one, only before the decision. */
export async function verificationPhotoUrl(db: Db, path: string): Promise<string | null> {
	const { data, error } = await db.storage.from(VERIFICATION_BUCKET).createSignedUrl(path, 60);
	if (error || !data) return null;
	return data.signedUrl;
}

export async function decideVerification(
	db: Db,
	verificationId: string,
	decision: 'approve' | 'reject',
	note: string,
	bankNameMatched = false,
	reviewedAccountIds: string[] = []
): Promise<void> {
	const params: Record<string, unknown> = {
		p_verification_id: verificationId,
		p_decision: decision,
		p_note: note.trim()
	};
	if (decision === 'approve' && bankNameMatched) {
		params.p_bank_name_matched = true;
		params.p_reviewed_account_ids = reviewedAccountIds;
	}
	await call(db, 'review_verification', params);
}

/**
 * Confirm or clear the receiving bank-account name match on a campaign whose
 * host is already verified. Requires the exact active account IDs reviewed.
 */
export async function setCampaignBankMatch(
	db: Db,
	campaignId: string,
	matched: boolean,
	reviewedAccountIds: string[] = []
): Promise<boolean> {
	return call<boolean>(db, 'admin_set_campaign_bank_match', {
		p_campaign_id: campaignId,
		p_matched: matched,
		p_reviewed_account_ids: matched ? reviewedAccountIds : null
	});
}
