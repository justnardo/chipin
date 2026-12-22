/**
 * Translate backend JSON into the shapes the existing screens already render.
 *
 * The prototype types (PrototypeCampaign, PrototypeReport, Allocation) were
 * designed against docs/stage-0/STATE-MACHINES.md, the same document the
 * database follows, so the mapping is mostly renaming. Live-only extras (the
 * host's screenshot checks, proof references, server ids) ride along as
 * optional fields rather than changing the prototype types underneath.
 */

import { backendConfig } from './config';
import {
	COVER_PRESETS,
	type CampaignCategory,
	type CampaignIsland,
	type PrototypeCampaign,
	type ReceivingAccount
} from '#lib/prototype/campaigns.ts';
import type {
	Allocation,
	MatchingMethod,
	PrototypeReport,
	ReportSource,
	ReportStatus
} from '#lib/prototype/reports.ts';

// ---------------------------------------------------------------------------
// Server shapes (see supabase/migrations/…02_functions.sql)
// ---------------------------------------------------------------------------

export type CampaignRow = {
	id: string;
	slug: string;
	host_id: string;
	title: string;
	story: string;
	goal_cents: number;
	category: CampaignCategory;
	island: CampaignIsland;
	location: string;
	host_display_name: string;
	beneficiary_name?: string | null;
	beneficiary_relation?: string | null;
	cover_image: string;
	cover_image_wide: string;
	cover_alt: string;
	gallery_images?: string[] | null;
	status: string;
	attested_cents: number;
	published_at: string | null;
	created_at: string;
	/** True once ChipIn has checked the host's ID. Older rows may not carry it. */
	host_verified?: boolean;
	/** Reviewer-controlled verification tier (never derived from editable profile kind). */
	host_verified_kind?: 'person' | 'organisation' | null;
	/** True once a reviewer confirmed the receiving account name matches the verified host/org. */
	host_bank_matched?: boolean;
	host_avatar_path?: string | null;
	host_kind?: 'person' | 'organisation';
	expires_at?: string | null;
	allow_team_pages?: boolean;
};

export type AccountJson = {
	id: string;
	bank_id: string;
	account_name: string;
	account_number: string;
	branch: string;
	handle: string;
	tail: string;
};

export type MatchJson = {
	id: string;
	amount_cents: number;
	status: 'active' | 'voided';
	method: MatchingMethod;
	note: string;
	void_reason: string;
	correction_of: string | null;
	created_at: string;
	voided_at: string | null;
};

export type CheckResult = 'pass' | 'warn' | 'unknown';

/** One screenshot check the host sees. There is no overall verdict by design. */
export type ReportCheck = {
	key: string;
	result: CheckResult;
	label: string;
	detail: string;
};

export type ProofRef = {
	id: string;
	storagePath: string;
	uploadedAt: string | null;
	processed: boolean;
	purgeAfter: string | null;
	purgedAt: string | null;
};

export type HostReportJson = {
	id: string;
	campaign_id: string;
	status: ReportStatus;
	pledge_cents: number;
	reported_cents: number;
	matched_cents: number;
	transfer_date: string;
	bank_reference: string;
	note: string;
	contact: string;
	donor_display_name: string;
	sender_bank_id: string;
	recipient_account_id: string | null;
	recipient_tail: string;
	source: ReportSource;
	extracted: Record<string, unknown>;
	edited_fields: string[];
	clarification_question: string;
	clarification_reply: string;
	not_found_reason: string;
	created_at: string;
	decided_at: string | null;
	checks: ReportCheck[];
	matches: MatchJson[];
	proofs: {
		id: string;
		storage_path: string;
		uploaded_at: string | null;
		processed: boolean;
		purge_after: string | null;
		purged_at: string | null;
	}[];
};

export type DonorReportJson = {
	id: string;
	campaign: { slug: string; title: string; host_display_name: string };
	status: ReportStatus;
	pledge_cents: number;
	reported_cents: number;
	matched_cents: number;
	transfer_date: string;
	sender_bank_id: string;
	recipient_tail: string;
	clarification_question: string;
	clarification_reply: string;
	not_found_reason: string;
	screenshot_attached: boolean;
	matches: MatchJson[];
	created_at: string;
};

// ---------------------------------------------------------------------------
// App-side shapes
// ---------------------------------------------------------------------------

export type LiveCampaign = PrototypeCampaign & {
	id: string;
	status: string;
	attestedCents: number;
	/** ChipIn has checked who the host is. It says nothing about how money is used. */
	hostVerified: boolean;
	/** Reviewer-controlled verification tier ('person' | 'organisation'). */
	hostVerifiedKind: 'person' | 'organisation';
	/** Reviewer confirmed the receiving bank account name matches the verified host/org. */
	hostBankMatched: boolean;
	/** Host view only: what the reviewer wrote when they declined or paused it. */
	reviewNote?: string;
	/** Host view only: whether the signed-in user owns it or helps run it. */
	role?: 'owner' | 'cohost';
	/** The owner lets supporters start their own team pages for it. */
	allowTeamPages?: boolean;
};

export type ReportView = PrototypeReport & {
	checks?: ReportCheck[];
	proofs?: ProofRef[];
	donorName?: string;
	notFoundReason?: string;
	screenshotAttached?: boolean;
	/** Donor view only: the campaign this report belongs to. */
	campaignTitle?: string;
	hostName?: string;
};

/**
 * Form field names in the chip-in page ↔ names the database checks report.
 * The database only accepts its own names, so translate on the way out.
 */
const FIELD_TO_SERVER: Record<string, string> = {
	reportInput: 'amount',
	transferDate: 'transfer_date',
	bankReference: 'reference',
	senderBankId: 'bank',
	recipient: 'recipient'
};
const FIELD_FROM_SERVER = Object.fromEntries(
	Object.entries(FIELD_TO_SERVER).map(([a, b]) => [b, a])
);

export function editedFieldsToServer(fields: string[]): string[] {
	return [...new Set(fields.map((f) => FIELD_TO_SERVER[f]).filter(Boolean))];
}

export function editedFieldsFromServer(fields: string[]): string[] {
	return fields.map((f) => FIELD_FROM_SERVER[f] ?? f);
}

export function mapAccount(a: AccountJson): ReceivingAccount {
	return {
		id: a.id,
		bankId: a.bank_id,
		accountName: a.account_name,
		accountNumber: a.account_number,
		branch: a.branch,
		handle: a.handle
	};
}

/**
 * Public URL of a photo in the avatars bucket. Built rather than fetched: the
 * bucket is public, so this is a pure string and costs no request.
 */
export function avatarUrl(path: string | null | undefined): string {
	if (!path || !backendConfig.url) return '';
	return `${backendConfig.url.replace(/\/+$/, '')}/storage/v1/object/public/avatars/${path}`;
}

export function mapCampaign(row: CampaignRow, accounts: ReceivingAccount[] = []): LiveCampaign {
	const fallback = COVER_PRESETS[0];
	return {
		id: row.id,
		slug: row.slug,
		title: row.title,
		story: row.story,
		goalCents: row.goal_cents,
		category: row.category,
		island: row.island,
		location: row.location,
		hostName: row.host_display_name,
		beneficiaryName: row.beneficiary_name?.trim() || undefined,
		beneficiaryRelation: row.beneficiary_relation?.trim() || undefined,
		hostId: row.host_id,
		hostAvatar: avatarUrl(row.host_avatar_path),
		hostKind: row.host_kind === 'organisation' ? 'organisation' : 'person',
		endsAt: row.expires_at ?? undefined,
		allowTeamPages: row.allow_team_pages === true,
		coverImage: row.cover_image || fallback.image,
		coverImageWide: row.cover_image_wide || row.cover_image || fallback.imageWide,
		coverAlt: row.cover_alt || (row.cover_image ? '' : fallback.alt),
		galleryImages: Array.isArray(row.gallery_images)
			? row.gallery_images
					.filter((u): u is string => typeof u === 'string' && /^(https?:\/\/|\/)/.test(u.trim()))
					.slice(0, 5)
			: [],
		createdAt: row.published_at ?? row.created_at,
		source: 'session',
		receivingAccounts: accounts,
		status: row.status,
		attestedCents: row.attested_cents,
		hostVerified: row.host_verified === true,
		hostVerifiedKind: row.host_verified_kind === 'organisation' ? 'organisation' : 'person',
		hostBankMatched: row.host_bank_matched === true
	};
}

export function mapMatch(m: MatchJson): Allocation {
	return {
		id: m.id,
		amountCents: m.amount_cents,
		status: m.status,
		method: m.method,
		note: m.note ?? '',
		voidReason: m.void_reason ?? '',
		correctionOf: m.correction_of,
		createdAt: m.created_at,
		voidedAt: m.voided_at
	};
}

export function mapHostReport(
	json: HostReportJson,
	campaignSlug: string,
	accounts: ReceivingAccount[]
): ReportView {
	const recipient = accounts.find((a) => a.id === json.recipient_account_id);
	return {
		id: json.id,
		campaignSlug,
		// Hosts never see the donor's token; only its hash exists server-side.
		statusToken: '',
		pledgeCents: json.pledge_cents,
		reportedCents: json.reported_cents,
		allocations: json.matches.map(mapMatch),
		transferDate: json.transfer_date,
		bankReference: json.bank_reference,
		note: json.note,
		contact: json.contact,
		status: json.status,
		clarificationQuestion: json.clarification_question,
		clarificationReply: json.clarification_reply,
		revoked: false,
		senderBankId: json.sender_bank_id,
		recipientBankId: recipient?.bankId ?? '',
		recipientTail: json.recipient_tail,
		source: json.source,
		editedFields: editedFieldsFromServer(json.edited_fields ?? []),
		createdAt: json.created_at,
		updatedAt: json.decided_at ?? json.created_at,
		checks: json.checks ?? [],
		proofs: (json.proofs ?? []).map((p) => ({
			id: p.id,
			storagePath: p.storage_path,
			uploadedAt: p.uploaded_at,
			processed: p.processed,
			purgeAfter: p.purge_after,
			purgedAt: p.purged_at
		})),
		donorName: json.donor_display_name,
		notFoundReason: json.not_found_reason
	};
}

export function mapDonorReport(json: DonorReportJson, token: string): ReportView {
	return {
		id: json.id,
		campaignSlug: json.campaign.slug,
		statusToken: token,
		pledgeCents: json.pledge_cents,
		reportedCents: json.reported_cents,
		allocations: json.matches.map(mapMatch),
		transferDate: json.transfer_date,
		bankReference: '',
		note: '',
		contact: '',
		status: json.status,
		clarificationQuestion: json.clarification_question,
		clarificationReply: json.clarification_reply,
		revoked: false,
		senderBankId: json.sender_bank_id,
		recipientBankId: '',
		recipientTail: json.recipient_tail,
		source: json.screenshot_attached ? 'screenshot' : 'manual',
		editedFields: [],
		createdAt: json.created_at,
		updatedAt: json.created_at,
		notFoundReason: json.not_found_reason,
		screenshotAttached: json.screenshot_attached,
		campaignTitle: json.campaign.title,
		hostName: json.campaign.host_display_name
	};
}
