/**
 * The one door pages use for data.
 *
 * In live mode (PUBLIC_SUPABASE_URL and PUBLIC_SUPABASE_PUBLISHABLE_KEY set) it
 * calls the Supabase backend. Otherwise it wraps the localStorage prototype, so
 * the fictional demo keeps working unchanged on any build without secrets.
 *
 * Everything is async, even the prototype path, so pages are written once.
 * Host commands resolve to '' on success or a sentence explaining the refusal,
 * which is the contract AttestationRow already uses.
 */

import type { User } from '@supabase/supabase-js';
import { supabase } from '#lib/backend/client.ts';
import { liveMode } from '#lib/backend/config.ts';
import { friendlyMessage } from '#lib/backend/errors.ts';
import * as live from '#lib/backend/live.ts';
import { uploadCover } from '#lib/cover.ts';
import { endOfDayInNassau } from '#lib/deadline.ts';
import * as safety from '#lib/backend/safety.ts';
import * as community from '#lib/backend/community.ts';
import * as profile from '#lib/backend/profile.ts';
import * as notifications from '#lib/backend/notifications.ts';
import * as team from '#lib/backend/team.ts';
import type { LiveCampaign, ReportView } from '#lib/backend/mappers.ts';
import {
	accountTail,
	catalogueCards,
	deleteSessionCampaign,
	getCampaign,
	saveCampaign,
	updateSessionCampaign,
	usableAccounts,
	type PrototypeCampaign,
	type ReceivingAccount
} from '#lib/prototype/campaigns.ts';
import type { ExtractedReceipt } from '#lib/prototype/receipt.ts';
import * as proto from '#lib/prototype/reports.ts';
import * as protoSupport from '#lib/prototype/support.ts';
import type { SupportMessage } from '#lib/prototype/support.ts';
import * as protoUpdates from '#lib/prototype/updates.ts';
import type { CampaignUpdate } from '#lib/prototype/updates.ts';

export type { LiveCampaign, ReportCheck, ReportView } from '#lib/backend/mappers.ts';

export const dataMode: 'live' | 'prototype' = liveMode ? 'live' : 'prototype';

/** A campaign as any page needs it, whichever backend it came from. */
export type CampaignView = PrototypeCampaign & {
	id?: string;
	status?: string;
	attestedCents: number;
	/** Reports filed. Known only in the prototype; live mode keeps it private. */
	reportCount: number | null;
	/** Host tools only: the signed-in user owns it or helps run it. */
	role?: 'owner' | 'cohost';
	/** The owner lets supporters start team pages for it. */
	allowTeamPages?: boolean;
	/** ChipIn checked the host's ID. Live only. */
	hostVerified?: boolean;
	/** Reviewer-controlled verification tier (never derived from editable hostKind). */
	hostVerifiedKind?: 'person' | 'organisation';
	/** Reviewer confirmed the receiving bank account name matches the verified host/org. */
	hostBankMatched?: boolean;
};

function fromPrototype(c: PrototypeCampaign): CampaignView {
	const reports = proto.loadReports(c.slug);
	return {
		...c,
		attestedCents: proto.campaignAttestedCents(reports),
		reportCount: reports.length
	};
}

function fromLive(c: LiveCampaign): CampaignView {
	return { ...c, reportCount: null };
}

// ---------------------------------------------------------------------------
// Campaign pages
// ---------------------------------------------------------------------------

export async function loadCampaign(slug: string): Promise<CampaignView | null> {
	if (!liveMode) {
		const found = getCampaign(slug);
		return found ? fromPrototype(found) : null;
	}
	const found = await live.fetchCampaign(supabase(), slug);
	return found ? fromLive(found) : null;
}

/**
 * The campaign plus where to send money, for the chip-in flow only. Live
 * campaigns reveal accounts through a gated call, never with the page.
 */
export async function loadContribution(
	slug: string
): Promise<{ campaign: CampaignView; accounts: ReceivingAccount[] } | null> {
	if (!liveMode) {
		const found = getCampaign(slug);
		return found ? { campaign: fromPrototype(found), accounts: usableAccounts(found) } : null;
	}
	const db = supabase();
	const found = await live.fetchCampaign(db, slug);
	if (!found) return null;
	if (found.status !== 'active') return { campaign: fromLive(found), accounts: [] };
	const accounts = await live.revealAccounts(db, slug);
	return { campaign: fromLive({ ...found, receivingAccounts: accounts }), accounts };
}

// ---------------------------------------------------------------------------
// Donor
// ---------------------------------------------------------------------------

export type DonorReportForm = {
	campaign: CampaignView;
	account: ReceivingAccount | null;
	pledgeCents: number;
	reportedCents: number;
	transferDate: string;
	senderBankId: string;
	bankReference: string;
	contact: string;
	donorName: string;
	source: proto.ReportSource;
	/** Raw scanner output, before the donor changed anything. */
	receipt: ExtractedReceipt | null;
	editedFields: string[];
	/** Generate once per form view so a retried tap does not file twice. */
	submitKey: string;
	/** Generate with submitKey; reused on retry so the donor still gets their link. */
	statusToken: string;
	screenshot: File | null;
};

export type DonorReportResult = {
	statusToken: string;
	/** The report went in but the screenshot did not; tell the donor. */
	screenshotError: string | null;
};

export async function submitDonorReport(form: DonorReportForm): Promise<DonorReportResult> {
	if (!liveMode) {
		const report = proto.addReport({
			campaignSlug: form.campaign.slug,
			pledgeCents: form.pledgeCents,
			reportedCents: form.reportedCents,
			transferDate: form.transferDate,
			bankReference: form.bankReference,
			contact: form.contact,
			senderBankId: form.senderBankId,
			recipientBankId: form.account?.bankId ?? '',
			recipientTail: form.account ? accountTail(form.account) : '',
			source: form.source,
			editedFields: form.editedFields
		});
		return { statusToken: report.statusToken, screenshotError: null };
	}
	if (!form.account?.id) throw new Error('Choose the account you sent to.');
	const r = form.receipt;
	const result = await live.submitReport(
		supabase(),
		{
			slug: form.campaign.slug,
			pledgeCents: form.pledgeCents,
			reportedCents: form.reportedCents,
			transferDate: form.transferDate,
			senderBankId: form.senderBankId,
			recipientAccountId: form.account.id,
			bankReference: form.bankReference,
			contact: form.contact,
			donorName: form.donorName,
			source: form.source,
			extracted: r
				? {
						amountCents: r.amountCents?.value,
						transferDate: r.transferDate?.value,
						reference: r.reference?.value,
						bankId: r.bankId?.value,
						recipientTail: r.recipientTail?.value,
						confidence: Math.min(
							...[r.amountCents, r.transferDate, r.reference, r.recipientTail]
								.filter((f) => f !== null)
								.map((f) => f!.confidence),
							1
						)
					}
				: {},
			editedFields: form.editedFields,
			submitKey: form.submitKey,
			statusToken: form.statusToken
		},
		form.screenshot
	);
	return { statusToken: result.statusToken, screenshotError: result.screenshotError };
}

export async function loadDonorReport(token: string): Promise<ReportView | null> {
	if (!liveMode) return proto.getReportByToken(token);
	return live.fetchReportByToken(supabase(), token);
}

export async function donorReply(
	token: string,
	reply: string
): Promise<{ report: ReportView | null; error: string }> {
	if (!liveMode) {
		const updated = proto.replyToClarification(token, reply);
		return updated
			? { report: updated, error: '' }
			: { report: null, error: 'Write a short reply so the host can keep matching.' };
	}
	try {
		return { report: await live.replyToClarification(supabase(), token, reply), error: '' };
	} catch (err) {
		return { report: null, error: friendlyMessage(err) };
	}
}

export async function donorRevoke(token: string): Promise<boolean> {
	if (!liveMode) return proto.revokeStatusLink(token) !== null;
	return live.revokeStatusLink(supabase(), token);
}

export async function donorAttachScreenshot(token: string, file: File): Promise<string> {
	if (!liveMode) return 'Screenshots are only stored on the live site.';
	try {
		await live.attachScreenshot(supabase(), token, file);
		return '';
	} catch (err) {
		return friendlyMessage(err);
	}
}

// ---------------------------------------------------------------------------
// Host
// ---------------------------------------------------------------------------

export async function hostUser(): Promise<User | null> {
	if (!liveMode) return null;
	return live.currentUser(supabase());
}

export async function sendHostCode(email: string): Promise<string> {
	try {
		await live.sendSignInCode(supabase(), email.trim().toLowerCase());
		return '';
	} catch (err) {
		return friendlyMessage(err);
	}
}

export async function verifyHostCode(
	email: string,
	code: string,
	displayName: string,
	kind: 'person' | 'organisation' = 'person'
): Promise<string> {
	try {
		const db = supabase();
		const user = await live.verifySignInCode(db, email.trim().toLowerCase(), code.trim());
		await live.ensureHostProfile(db, user, displayName.trim() || email.split('@')[0], kind);
		return '';
	} catch (err) {
		return friendlyMessage(err);
	}
}

export async function hostSignOut(): Promise<void> {
	if (liveMode) await live.signOut(supabase());
}

export type HostCampaignResult =
	| { state: 'ok'; campaign: CampaignView; reports: ReportView[] }
	| { state: 'signed_out' }
	| { state: 'not_yours' }
	| { state: 'missing' };

export async function loadHostCampaign(slug: string): Promise<HostCampaignResult> {
	if (!liveMode) {
		const found = getCampaign(slug);
		if (!found) return { state: 'missing' };
		return { state: 'ok', campaign: fromPrototype(found), reports: proto.loadReports(found.slug) };
	}
	const db = supabase();
	const user = await live.currentUser(db);
	if (!user) return { state: 'signed_out' };
	const campaign = await live.fetchHostCampaign(db, slug, user.id);
	if (!campaign) {
		const publicCopy = await live.fetchCampaign(db, slug);
		return publicCopy ? { state: 'not_yours' } : { state: 'missing' };
	}
	const reports = await live.fetchHostReports(db, campaign);
	return { state: 'ok', campaign: fromLive(campaign), reports };
}

/**
 * Run a host command, then refresh the list.
 *
 * The write and the refresh fail separately on purpose. If the write saved
 * but the refresh failed, reporting "failed" would invite a retry, and a
 * retried "Mark received" counts the money twice. `key` should stay the same
 * across retries of the same command (AttestationRow does this).
 */
export async function runHostAction(
	campaign: CampaignView,
	reportId: string,
	action: proto.HostAction,
	key?: string
): Promise<{ error: string; reports: ReportView[] | null }> {
	if (!liveMode) {
		const updated = proto.applyHostAction(reportId, action);
		return updated
			? { error: '', reports: proto.loadReports(campaign.slug) }
			: { error: prototypeRefusal(action), reports: null };
	}
	const db = supabase();
	try {
		await live.runHostAction(db, reportId, action, key);
	} catch (err) {
		return { error: friendlyMessage(err), reports: null };
	}
	try {
		return { error: '', reports: await live.fetchHostReports(db, campaign as LiveCampaign) };
	} catch {
		// Saved; only the refresh failed. The caller reloads.
		return { error: '', reports: null };
	}
}

export { newStatusToken } from '#lib/backend/live.ts';

function prototypeRefusal(action: proto.HostAction): string {
	switch (action.kind) {
		case 'not_found':
			return 'Withdraw the amounts recorded below first — this report still counts money toward the total.';
		case 'void':
		case 'correct':
			return 'That entry has already been withdrawn.';
		case 'record':
			return 'Enter an amount greater than zero.';
		case 'clarify':
			return 'Write a short question for the donor.';
	}
}

/** A 60-second link to a donor's screenshot. Live mode, campaign host only. */
export async function screenshotLink(storagePath: string): Promise<string | null> {
	if (!liveMode) return null;
	return live.screenshotUrl(supabase(), storagePath);
}

// ---------------------------------------------------------------------------
// Campaign lists, creation and review
// ---------------------------------------------------------------------------

/** What a campaign card needs. Money in whole currency units, as the cards expect. */
export type CardCampaign = PrototypeCampaign & {
	received: number;
	goal: number;
	/** False for prototype preview cards with no page behind them. */
	hasPage: boolean;
	status?: string;
	reviewNote?: string;
	hostVerified?: boolean;
	hostVerifiedKind?: 'person' | 'organisation';
	role?: 'owner' | 'cohost';
	/** A made-up showcase card (see #lib/examples.ts): no page, no gifts, always labelled. */
	example?: boolean;
};

function toCard(c: LiveCampaign): CardCampaign {
	return {
		...c,
		received: c.attestedCents / 100,
		goal: c.goalCents / 100,
		hasPage: true
	};
}

/** Campaigns for the home and Discover grids. */
export async function loadListedCampaigns(): Promise<CardCampaign[]> {
	if (!liveMode) return catalogueCards();
	return (await live.fetchListedCampaigns(supabase())).map(toCard);
}

/** The signed-in host's own campaigns, any status. Empty when signed out or in the prototype. */
export async function loadMyCampaigns(): Promise<CardCampaign[]> {
	if (!liveMode) return [];
	const db = supabase();
	const user = await live.currentUser(db);
	if (!user) return [];
	return (await live.fetchMyCampaigns(db, user.id)).map(toCard);
}

export type NewCampaign = live.NewCampaignInput & {
	/** Compressed host-uploaded cover photo blob; uploaded to Storage in live mode. */
	coverBlob?: Blob | null;
	/** Compressed host-uploaded extra gallery photo blobs (up to 5); uploaded in live mode. */
	galleryBlobs?: Blob[];
};

/**
 * The campaign a failed submit left behind, so pressing Submit again finishes
 * it rather than starting a second one. Kept for this visit only.
 */
let pendingDraft: { userId: string; draft: live.CampaignDraft } | null = null;
/** Uploaded cover URL cached across retries so re-submitting does not upload duplicates. */
let pendingCover: { userId: string; blob: Blob; url: string } | null = null;
let pendingGallery: { userId: string; urls: Map<Blob, string> } | null = null;

/**
 * Live: upload the host's cover photo, create the campaign as a draft, and submit for review.
 * Prototype: save it in this browser, published immediately, as before.
 */
export async function createCampaign(
	input: NewCampaign
): Promise<{ slug: string; reviewPending: boolean; error: string }> {
	if (!liveMode) {
		if (!input.coverImage.trim()) {
			return { slug: '', reviewPending: false, error: 'Upload a cover photo for your fundraiser.' };
		}
		try {
			const saved = saveCampaign({
				title: input.title,
				hostName: input.hostDisplayName,
				location: input.location,
				island: input.island,
				category: input.category,
				story: input.story,
				goalCents: input.goalCents,
				coverImage: input.coverImage,
				// Avoid duplicating a base64 data URL twice in localStorage; coverBand() falls back to coverImage.
				coverImageWide: input.coverImage.startsWith('data:') ? undefined : input.coverImageWide,
				coverAlt: input.coverAlt,
				galleryImages: (input.galleryImages ?? []).slice(0, 5),
				endsAt: input.endDate ? endOfDayInNassau(input.endDate) : undefined,
				receivingAccounts: input.accounts
			});
			return { slug: saved.slug, reviewPending: false, error: '' };
		} catch (err) {
			return {
				slug: '',
				reviewPending: false,
				error:
					err instanceof Error
						? err.message
						: 'Could not save your campaign in this browser. Try a smaller photo or free up browser storage.'
			};
		}
	}
	try {
		const db = supabase();
		const user = await live.currentUser(db);
		if (!user) return { slug: '', reviewPending: true, error: 'Sign in again to submit.' };

		let coverImage = input.coverImage.trim();
		let coverImageWide = input.coverImageWide.trim();
		if (input.coverBlob) {
			if (pendingCover?.userId === user.id && pendingCover.blob === input.coverBlob) {
				coverImage = pendingCover.url;
				coverImageWide = pendingCover.url;
			} else {
				const url = await uploadCover(db, user.id, input.coverBlob);
				pendingCover = { userId: user.id, blob: input.coverBlob, url };
				coverImage = url;
				coverImageWide = url;
			}
		} else if (!coverImage || coverImage.startsWith('data:')) {
			return { slug: '', reviewPending: true, error: 'Upload a cover photo for your fundraiser.' };
		}

		const galleryUrls: string[] = [];
		if (input.galleryBlobs && input.galleryBlobs.length > 0) {
			if (!pendingGallery || pendingGallery.userId !== user.id) {
				pendingGallery = { userId: user.id, urls: new Map() };
			}
			for (const blob of input.galleryBlobs.slice(0, 5)) {
				const cached = pendingGallery.urls.get(blob);
				if (cached) {
					galleryUrls.push(cached);
				} else {
					const url = await uploadCover(db, user.id, blob);
					pendingGallery.urls.set(blob, url);
					galleryUrls.push(url);
				}
			}
		} else if (input.galleryImages && input.galleryImages.length > 0) {
			for (const url of input.galleryImages.slice(0, 5)) {
				if (url && !url.startsWith('data:')) galleryUrls.push(url);
			}
		}

		const resume = pendingDraft?.userId === user.id ? pendingDraft.draft : null;
		const created = await live.createCampaign(
			db,
			user.id,
			{
				...input,
				coverImage,
				coverImageWide: coverImageWide || coverImage,
				galleryImages: galleryUrls
			},
			resume,
			(draft) => {
				pendingDraft = { userId: user.id, draft };
			}
		);
		pendingDraft = null;
		pendingCover = null;
		pendingGallery = null;
		return { slug: created.slug, reviewPending: true, error: '' };
	} catch (err) {
		return { slug: '', reviewPending: true, error: friendlyMessage(err) };
	}
}

export type { CampaignDetailsPatch, HostStatusTarget } from '#lib/backend/live.ts';

export async function saveHostCampaignDetails(
	campaign: CampaignView,
	patch: live.CampaignDetailsPatch
): Promise<{ campaign: CampaignView | null; error: string }> {
	if (!liveMode) {
		try {
			const updated = updateSessionCampaign(campaign.slug, {
				title: patch.title.trim(),
				story: patch.story.trim(),
				category: patch.category,
				island: patch.island,
				location: patch.location.trim(),
				hostName: patch.hostDisplayName.trim(),
				...(patch.beneficiaryName !== undefined
					? { beneficiaryName: patch.beneficiaryName.trim() || undefined }
					: {}),
				...(patch.beneficiaryRelation !== undefined
					? { beneficiaryRelation: patch.beneficiaryRelation.trim() || undefined }
					: {}),
				...(patch.goalCents !== undefined ? { goalCents: patch.goalCents } : {})
			});
			if (!updated) {
				return { campaign: null, error: 'Built-in fundraisers cannot be edited.' };
			}
			return { campaign: fromPrototype(updated), error: '' };
		} catch (err) {
			return { campaign: null, error: friendlyMessage(err) };
		}
	}
	if (!campaign.id) return { campaign: null, error: 'Campaign could not be found.' };
	try {
		await live.updateCampaignDetails(supabase(), campaign.id, patch);
		const next: CampaignView = {
			...campaign,
			title: patch.title.trim(),
			story: patch.story.trim(),
			category: patch.category,
			island: patch.island,
			location: patch.location.trim(),
			hostName: patch.hostDisplayName.trim(),
			...(patch.beneficiaryName !== undefined
				? { beneficiaryName: patch.beneficiaryName.trim() || undefined }
				: {}),
			...(patch.beneficiaryRelation !== undefined
				? { beneficiaryRelation: patch.beneficiaryRelation.trim() || undefined }
				: {}),
			...(patch.goalCents !== undefined ? { goalCents: patch.goalCents } : {})
		};
		return { campaign: next, error: '' };
	} catch (err) {
		return { campaign: null, error: friendlyMessage(err) };
	}
}

export async function changeHostCampaignStatus(
	campaignId: string,
	to: live.HostStatusTarget,
	reason: string
): Promise<{ status: string; error: string }> {
	if (!liveMode) {
		return { status: '', error: 'Status changes are only available on live fundraisers.' };
	}
	try {
		const status = await live.setHostCampaignStatus(supabase(), campaignId, to, reason);
		return { status, error: '' };
	} catch (err) {
		return { status: '', error: friendlyMessage(err) };
	}
}

export function removePrototypeCampaign(slug: string): boolean {
	if (liveMode) return false;
	return deleteSessionCampaign(slug);
}

export async function isAdmin(): Promise<boolean> {
	if (!liveMode) return false;
	return live.amIAdmin(supabase());
}

export async function isStaff(): Promise<boolean> {
	if (!liveMode) return false;
	return live.amIStaff(supabase());
}

export async function loadReviewQueue(): Promise<CampaignView[]> {
	if (!liveMode) return [];
	return (await live.fetchReviewQueue(supabase())).map(fromLive);
}

export async function reviewCampaign(
	campaignId: string,
	to: 'active' | 'rejected' | 'under_review',
	reason: string
): Promise<string> {
	try {
		await live.reviewCampaign(supabase(), campaignId, to, reason);
		return '';
	} catch (err) {
		return friendlyMessage(err);
	}
}

// ---------------------------------------------------------------------------
// Safety: host confirmation, reports, ID verification
// ---------------------------------------------------------------------------

export {
	ATTESTATION_FALLBACK,
	ID_TYPES,
	REPORT_REASONS,
	checkPhoto,
	type Attestation,
	type CampaignReportRow,
	type HostVerification,
	type IdType,
	type ReportReason,
	type VerificationKind,
	type VerificationReviewRow,
	type VerificationSubmitOptions
} from '#lib/backend/safety.ts';

/** The confirmation wording hosts tick before submitting. */
export async function loadAttestation(): Promise<safety.Attestation> {
	if (!liveMode) return safety.ATTESTATION_FALLBACK;
	return safety.fetchAttestation(supabase());
}

/** '' when received; otherwise a sentence saying why not. */
export async function reportCampaign(
	input: safety.CampaignReportInput
): Promise<{ error: string; duplicate: boolean }> {
	if (!liveMode) return { error: '', duplicate: false };
	try {
		const duplicate = await safety.reportCampaign(supabase(), input);
		return { error: '', duplicate };
	} catch (err) {
		return { error: friendlyMessage(err), duplicate: false };
	}
}

export async function loadVerification(): Promise<safety.HostVerification | null> {
	if (!liveMode) return null;
	try {
		return await safety.fetchVerification(supabase());
	} catch {
		return null;
	}
}

export async function submitVerification(
	idType: safety.IdType,
	idPhoto: File,
	selfie: File,
	options?: safety.VerificationSubmitOptions
): Promise<string> {
	try {
		await safety.submitVerification(supabase(), idType, idPhoto, selfie, options);
		return '';
	} catch (err) {
		return friendlyMessage(err);
	}
}

export async function loadCampaignReports(
	status: safety.CampaignReportRow['status'] = 'open'
): Promise<safety.CampaignReportRow[]> {
	if (!liveMode) return [];
	return safety.fetchCampaignReports(supabase(), status);
}

/**
 * Close a campaign's open reports and set where it ends up: back live,
 * still paused, or taken down. Resolves to '' or the reason it failed.
 */
export async function settleCampaignReports(
	campaignId: string,
	currentStatus: string,
	outcome: 'reinstate' | 'keep_paused' | 'take_down',
	note: string
): Promise<string> {
	try {
		const db = supabase();
		if (outcome === 'reinstate') {
			await safety.resolveCampaignReports(db, campaignId, 'dismissed', note);
			if (currentStatus === 'paused') {
				await live.reviewCampaign(db, campaignId, 'active', `Reports reviewed: ${note}`);
			}
			return '';
		}
		await safety.resolveCampaignReports(db, campaignId, 'actioned', note);
		if (outcome === 'take_down') {
			if (currentStatus === 'active') await setStatus(db, campaignId, 'paused', note);
			await setStatus(db, campaignId, 'withdrawn', `Taken down after reports: ${note}`);
		} else if (currentStatus === 'active') {
			await setStatus(db, campaignId, 'paused', `Paused after reports: ${note}`);
		}
		return '';
	} catch (err) {
		return friendlyMessage(err);
	}
}

async function setStatus(
	db: ReturnType<typeof supabase>,
	campaignId: string,
	to: 'paused' | 'withdrawn',
	reason: string
): Promise<void> {
	const { error } = await db.rpc('admin_set_campaign_status', {
		p_campaign_id: campaignId,
		p_to: to,
		p_reason: reason
	});
	if (error) throw error;
}

export async function loadVerificationQueue(): Promise<safety.VerificationReviewRow[]> {
	if (!liveMode) return [];
	return safety.fetchVerificationQueue(supabase());
}

export async function verificationPhoto(path: string): Promise<string | null> {
	if (!liveMode) return null;
	return safety.verificationPhotoUrl(supabase(), path);
}

export async function decideVerification(
	verificationId: string,
	decision: 'approve' | 'reject',
	note: string,
	bankNameMatched = false,
	reviewedAccountIds: string[] = []
): Promise<string> {
	try {
		await safety.decideVerification(
			supabase(),
			verificationId,
			decision,
			note,
			bankNameMatched,
			reviewedAccountIds
		);
		return '';
	} catch (err) {
		return friendlyMessage(err);
	}
}

export async function setCampaignBankMatch(
	campaignId: string,
	matched: boolean,
	reviewedAccountIds: string[] = []
): Promise<string> {
	if (!liveMode) return '';
	try {
		await safety.setCampaignBankMatch(supabase(), campaignId, matched, reviewedAccountIds);
		return '';
	} catch (err) {
		return friendlyMessage(err);
	}
}

// ---------------------------------------------------------------------------
// Campaign updates and words of support
// ---------------------------------------------------------------------------

export type { LiveSupportMessage } from '#lib/backend/community.ts';

/**
 * Where a campaign's updates and notes live. Live campaigns use the shared
 * tables, so everyone sees the same wall; the prototype keeps this browser's
 * copy, as before.
 */
export type CommunityTarget = { slug: string; campaignId?: string };

const isLiveTarget = (t: CommunityTarget): t is { slug: string; campaignId: string } =>
	liveMode && Boolean(t.campaignId);

export async function loadUpdates(t: CommunityTarget): Promise<CampaignUpdate[]> {
	if (!isLiveTarget(t)) return protoUpdates.loadUpdates(t.slug);
	return community.fetchUpdates(supabase(), t.campaignId, t.slug);
}

export async function postUpdate(t: CommunityTarget, title: string, body: string): Promise<string> {
	if (!isLiveTarget(t)) {
		protoUpdates.addUpdate({ campaignSlug: t.slug, title, body });
		return '';
	}
	try {
		await community.postUpdate(supabase(), t.campaignId, title, body);
		return '';
	} catch (err) {
		return friendlyMessage(err);
	}
}

export async function loadSupport(
	t: CommunityTarget
): Promise<(SupportMessage & { hidden?: boolean })[]> {
	if (!isLiveTarget(t)) return protoSupport.loadSupport(t.slug);
	return community.fetchSupport(supabase(), t.campaignId, t.slug);
}

export async function postSupport(
	t: CommunityTarget,
	name: string,
	message: string
): Promise<string> {
	if (!isLiveTarget(t)) {
		protoSupport.addSupport({ campaignSlug: t.slug, name, message });
		return '';
	}
	try {
		await community.postSupport(supabase(), t.campaignId, name, message);
		return '';
	} catch (err) {
		return friendlyMessage(err);
	}
}

export async function replyToSupport(
	t: CommunityTarget,
	id: string,
	reply: string
): Promise<string> {
	if (!isLiveTarget(t)) {
		protoSupport.addHostReply(id, reply);
		return '';
	}
	try {
		await community.replyToSupport(supabase(), id, reply);
		return '';
	} catch (err) {
		return friendlyMessage(err);
	}
}

export async function setSupportHidden(id: string, hidden: boolean): Promise<string> {
	if (!liveMode) return '';
	try {
		await community.setSupportHidden(supabase(), id, hidden);
		return '';
	} catch (err) {
		return friendlyMessage(err);
	}
}

// ---------------------------------------------------------------------------
// Host profiles and faces
// ---------------------------------------------------------------------------

export type {
	HostKind,
	HostProfile,
	MyHostProfile,
	ProfileEdits,
	PublicHostProfile
} from '#lib/backend/profile.ts';
export { BIO_MAX, checkAvatarFile, checkProfile } from '#lib/backend/profile.ts';

/** A stable id for a prototype host: its name, as a URL slug. */
export function prototypeHostId(name: string): string {
	return name
		.toLowerCase()
		.normalize('NFKD')
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-+|-+$/g, '');
}

/** Where a campaign's host profile lives. */
export function hostProfileId(c: { hostId?: string; hostName: string }): string {
	return liveMode ? (c.hostId ?? '') : prototypeHostId(c.hostName);
}

export type HostProfilePage = {
	profile: profile.PublicHostProfile;
	campaigns: CardCampaign[];
	activity: profile.ActivityItem[];
};

export type { ActivityItem, Badge, BadgeId, FollowedHost, Socials } from '#lib/backend/profile.ts';
export {
	BADGE_IDS,
	CAUSE_TAGS_MAX,
	TAGLINE_MAX,
	cleanHandle,
	socialUrl
} from '#lib/backend/profile.ts';

/**
 * A prototype profile reads like a real one: its activity and badges come from
 * the example campaigns, so the page can be previewed without a database.
 */
function prototypeActivity(campaigns: CardCampaign[]): profile.ActivityItem[] {
	const items: profile.ActivityItem[] = [];
	for (const c of campaigns) {
		const start = c.createdAt || new Date().toISOString();
		items.push({ kind: 'started', at: start, slug: c.slug, title: c.title, pct: null, detail: '' });
		const pct = c.goal > 0 ? (c.received / c.goal) * 100 : 0;
		for (const m of [25, 50, 75, 100]) {
			if (pct < m) break;
			const at = new Date(new Date(start).getTime() + m * 3_600_000 * 6).toISOString();
			items.push({ kind: 'milestone', at, slug: c.slug, title: c.title, pct: m, detail: '' });
		}
	}
	return items.sort((a, b) => b.at.localeCompare(a.at));
}

/** The public profile page, or null when there is nothing public to show. */
export async function loadHostProfile(id: string): Promise<HostProfilePage | null> {
	if (!liveMode) {
		const campaigns = catalogueCards()
			.filter((c) => prototypeHostId(c.hostName) === id)
			.map((c) => ({ ...c, hasPage: c.hasPage }));
		if (campaigns.length === 0) return null;
		const first = campaigns[0];
		return {
			profile: {
				id,
				displayName: first.hostName,
				bio: '',
				kind: first.hostKind ?? 'organisation',
				avatarPath: null,
				avatarUrl: first.hostAvatar ?? '',
				verified: false,
				memberSince: first.createdAt,
				raisedCents: campaigns.reduce((sum, c) => sum + c.attestedCents, 0),
				campaignCount: campaigns.length,
				goalsReached: campaigns.filter((c) => c.goal > 0 && c.received >= c.goal).length,
				tagline: '',
				causeTags: [...new Set(campaigns.map((c) => String(c.category)))].slice(0, 3),
				socials: { instagram: '', facebook: '', tiktok: '', website: '' },
				followerCount: 0,
				badges: [
					{ id: 'first_campaign', earnedAt: first.createdAt },
					...(campaigns.some((c) => c.goal > 0 && c.received >= c.goal)
						? [{ id: 'goal_reached' as const, earnedAt: first.createdAt }]
						: [])
				]
			},
			campaigns,
			activity: prototypeActivity(campaigns)
		};
	}
	const db = supabase();
	const found = await profile.fetchPublicProfile(db, id);
	if (!found) return null;
	const [campaigns, activity] = await Promise.all([
		live.fetchHostPublicCampaigns(db, id).then((list) => list.map(toCard)),
		profile.fetchActivity(db, id).catch(() => [])
	]);
	return { profile: found, campaigns, activity };
}

/**
 * Asks ChipIn to email this person when the host starts a new campaign. They
 * confirm by email first. The prototype only pretends.
 */
export async function followHostByEmail(
	hostId: string,
	email: string
): Promise<{ value: profile.FollowResult | null; error: string }> {
	if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim()))
		return { value: null, error: 'Enter an email address like name@example.com.' };
	if (!liveMode) return { value: 'check_email', error: '' };
	try {
		return { value: await profile.followHost(supabase(), hostId, email), error: '' };
	} catch (err) {
		return { value: null, error: friendlyMessage(err) };
	}
}

export async function confirmFollowLink(token: string): Promise<profile.FollowedHost | null> {
	if (!liveMode || !token) return null;
	return profile.confirmFollow(supabase(), token);
}

export async function stopFollowingLink(token: string): Promise<profile.FollowedHost | null> {
	if (!liveMode || !token) return null;
	return profile.unfollowHost(supabase(), token);
}

/** The signed-in host's profile with menu counts; null when signed out or in the prototype. */
export async function loadMyProfile(): Promise<profile.MyHostProfile | null> {
	if (!liveMode) return null;
	try {
		return await profile.fetchMyProfile(supabase());
	} catch {
		return null;
	}
}

/** '' on success, otherwise the sentence to show. */
export async function saveMyProfile(edits: profile.ProfileEdits): Promise<string> {
	try {
		const db = supabase();
		const user = await live.currentUser(db);
		if (!user) return 'Sign in again to save your profile.';
		await profile.saveProfile(db, user.id, edits);
		return '';
	} catch (err) {
		return err instanceof Error && !('code' in err) ? err.message : friendlyMessage(err);
	}
}

/** Shrinks, uploads and sets a new profile photo. '' on success. */
export async function setMyPhoto(file: File, previousPath: string | null): Promise<string> {
	const problem = profile.checkAvatarFile(file);
	if (problem) return problem;
	try {
		const db = supabase();
		const user = await live.currentUser(db);
		if (!user) return 'Sign in again to change your photo.';
		const small = await profile.shrinkPhoto(file);
		await profile.uploadAvatar(db, user.id, small, previousPath);
		return '';
	} catch (err) {
		return friendlyMessage(err);
	}
}

export async function removeMyPhoto(previousPath: string | null): Promise<string> {
	try {
		const db = supabase();
		const user = await live.currentUser(db);
		if (!user) return 'Sign in again to change your photo.';
		await profile.removeAvatar(db, user.id, previousPath);
		return '';
	} catch (err) {
		return friendlyMessage(err);
	}
}

// ---------------------------------------------------------------------------
// Notifications
// ---------------------------------------------------------------------------

export type { AppNotification } from '#lib/backend/notifications.ts';
export { safeLink } from '#lib/backend/notifications.ts';

export async function loadNotifications(): Promise<notifications.AppNotification[]> {
	if (!liveMode) return [];
	return notifications.fetchNotifications(supabase());
}

/** '' on success. Omit ids to mark everything read. */
export async function markNotificationsRead(ids?: number[]): Promise<string> {
	try {
		await notifications.markRead(supabase(), ids);
		return '';
	} catch (err) {
		return friendlyMessage(err);
	}
}

// ---------------------------------------------------------------------------
// Recent gifts
// ---------------------------------------------------------------------------

export type { PublicGift } from '#lib/backend/live.ts';

/** Latest confirmed gifts for the campaign page. Empty in the prototype. */
export async function loadRecentGifts(slug: string): Promise<live.PublicGift[]> {
	if (!liveMode) return [];
	try {
		return await live.fetchRecentGifts(supabase(), slug);
	} catch {
		return [];
	}
}

/** Show (or hide) the donor's name on the campaign page. Best effort. */
export async function showDonorName(token: string, show: boolean): Promise<boolean> {
	if (!liveMode) return false;
	try {
		return await live.setDonorNameShown(supabase(), token, show);
	} catch {
		return false;
	}
}

// ---------------------------------------------------------------------------
// Co-hosts and team pages (live only; the prototype has no accounts)
// ---------------------------------------------------------------------------

export type {
	InvitePreview,
	NewTeamPage,
	TeamMember,
	TeamPage,
	TeamPageWithCampaign
} from '#lib/backend/team.ts';
export { checkTeamPage } from '#lib/backend/team.ts';

type Result<T> = { value: T; error: '' } | { value: null; error: string };

async function attempt<T>(fn: () => Promise<T>): Promise<Result<T>> {
	try {
		return { value: await fn(), error: '' };
	} catch (err) {
		const message =
			err instanceof Error && !('code' in err) && !err.message.startsWith('chipin:')
				? err.message
				: friendlyMessage(err);
		return { value: null, error: message };
	}
}

export function createCohostInvite(campaignId: string) {
	return attempt(() => team.createCohostInvite(supabase(), campaignId));
}

export async function previewCohostInvite(token: string): Promise<team.InvitePreview | null> {
	if (!liveMode) return null;
	try {
		return await team.previewCohostInvite(supabase(), token);
	} catch {
		return null;
	}
}

export function acceptCohostInvite(token: string, displayName: string) {
	return attempt(() => team.acceptCohostInvite(supabase(), token, displayName));
}

export function removeCohost(campaignId: string, userId: string) {
	return attempt(() => team.removeCohost(supabase(), campaignId, userId));
}

export function revokeCohostInvites(campaignId: string) {
	return attempt(() => team.revokeCohostInvites(supabase(), campaignId));
}

export async function loadCampaignTeam(campaignId: string): Promise<team.TeamMember[]> {
	if (!liveMode) return [];
	try {
		return await team.fetchCampaignTeam(supabase(), campaignId);
	} catch {
		return [];
	}
}

export async function loadPublicCohosts(slug: string): Promise<team.TeamMember[]> {
	if (!liveMode) return [];
	try {
		return await team.fetchPublicCohosts(supabase(), slug);
	} catch {
		return [];
	}
}

export async function loadTeamPage(slug: string): Promise<team.TeamPageWithCampaign | null> {
	if (!liveMode) return null;
	return team.fetchTeamPage(supabase(), slug);
}

export async function loadCampaignTeamPages(campaignSlug: string): Promise<team.TeamPage[]> {
	if (!liveMode) return [];
	try {
		return await team.fetchCampaignTeamPages(supabase(), campaignSlug);
	} catch {
		return [];
	}
}

export function createTeamPage(campaignSlug: string, page: team.NewTeamPage) {
	return attempt(() => team.createTeamPage(supabase(), campaignSlug, page));
}

export function setTeamPageHidden(pageId: string, hidden: boolean) {
	return attempt(() => team.setTeamPageHidden(supabase(), pageId, hidden));
}

export function setAllowTeamPages(campaignId: string, allow: boolean) {
	return attempt(() => team.setAllowTeamPages(supabase(), campaignId, allow));
}

/** Best effort, right after a gift is reported through a team page. */
export async function attributeGiftToTeamPage(
	statusToken: string,
	teamSlug: string
): Promise<boolean> {
	if (!liveMode) return false;
	try {
		return await team.attributeTeamPage(supabase(), statusToken, teamSlug);
	} catch {
		return false;
	}
}

export async function loadMyTeamPages() {
	if (!liveMode) return [];
	try {
		return await team.fetchMyTeamPages(supabase());
	} catch {
		return [];
	}
}

/** Signed-in user id, or null. For pages that act on the user's own behalf. */
export async function currentUserId(): Promise<string | null> {
	if (!liveMode) return null;
	const user = await live.currentUser(supabase());
	return user?.id ?? null;
}

// ---------------------------------------------------------------------------
// Privacy-safe campaign insights (aggregate views & share clicks only)
// ---------------------------------------------------------------------------

export type CampaignInsights = {
	views: number;
	shares: number;
};

const INSIGHTS_KEY_PREFIX = 'chipin:insights:';
const VIEWED_SESSION_PREFIX = 'chipin:viewed:';
const RAINBOW_SEED_INSIGHTS: CampaignInsights = { views: 142, shares: 28 };

function readProtoInsights(slug: string): CampaignInsights {
	const fallback = slug === 'rainbow' ? { ...RAINBOW_SEED_INSIGHTS } : { views: 0, shares: 0 };
	try {
		const raw = localStorage.getItem(INSIGHTS_KEY_PREFIX + slug);
		if (!raw) return fallback;
		const parsed = JSON.parse(raw) as Partial<CampaignInsights>;
		return {
			views: Math.max(0, Number(parsed.views) || 0),
			shares: Math.max(0, Number(parsed.shares) || 0)
		};
	} catch {
		return fallback;
	}
}

function writeProtoInsights(slug: string, value: CampaignInsights): void {
	try {
		localStorage.setItem(INSIGHTS_KEY_PREFIX + slug, JSON.stringify(value));
	} catch {
		// Restricted browser storage — ignore gracefully.
	}
}

/**
 * Record an anonymous aggregate page view or share click for a campaign.
 * Views are deduplicated once per browser tab session via sessionStorage.
 * Never throws and never stores visitor identifiers.
 */
export function recordCampaignSignal(slug: string, kind: 'view' | 'share'): void {
	const clean = slug.trim();
	if (!clean) return;

	if (kind === 'view') {
		try {
			const seenKey = VIEWED_SESSION_PREFIX + clean;
			if (sessionStorage.getItem(seenKey)) return;
			sessionStorage.setItem(seenKey, '1');
		} catch {
			// sessionStorage unavailable — proceed without session dedupe.
		}
	}

	if (!liveMode) {
		const current = readProtoInsights(clean);
		const next: CampaignInsights =
			kind === 'view'
				? { ...current, views: current.views + 1 }
				: { ...current, shares: current.shares + 1 };
		writeProtoInsights(clean, next);
		return;
	}

	void Promise.resolve(
		supabase().rpc('record_campaign_signal', { p_slug: clean, p_kind: kind })
	).catch(() => {
		// Best-effort telemetry; never interrupt the visitor.
	});
}

/**
 * Load aggregate page view and share click counts for a campaign.
 * Returns zeros gracefully if the backend or migration is unavailable.
 */
export async function loadCampaignInsights(
	slug: string,
	campaignId?: string
): Promise<CampaignInsights> {
	const clean = slug.trim();
	if (!clean) return { views: 0, shares: 0 };
	if (!liveMode) return readProtoInsights(clean);
	if (!campaignId) return { views: 0, shares: 0 };
	try {
		const { data, error } = await supabase()
			.from('campaign_insights')
			.select('view_count, share_count')
			.eq('campaign_id', campaignId)
			.maybeSingle();
		if (error || !data) return { views: 0, shares: 0 };
		return {
			views: Math.max(0, Number(data.view_count ?? 0)),
			shares: Math.max(0, Number(data.share_count ?? 0))
		};
	} catch {
		return { views: 0, shares: 0 };
	}
}
