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
import { supabase } from '$lib/backend/client';
import { liveMode } from '$lib/backend/config';
import { friendlyMessage } from '$lib/backend/errors';
import * as live from '$lib/backend/live';
import type { LiveCampaign, ReportView } from '$lib/backend/mappers';
import {
	accountTail,
	catalogueCards,
	getCampaign,
	saveCampaign,
	usableAccounts,
	type PrototypeCampaign,
	type ReceivingAccount
} from '$lib/prototype/campaigns';
import type { ExtractedReceipt } from '$lib/prototype/receipt';
import * as proto from '$lib/prototype/reports';

export type { LiveCampaign, ReportCheck, ReportView } from '$lib/backend/mappers';

export const dataMode: 'live' | 'prototype' = liveMode ? 'live' : 'prototype';

/** A campaign as any page needs it, whichever backend it came from. */
export type CampaignView = PrototypeCampaign & {
	id?: string;
	status?: string;
	attestedCents: number;
	/** Reports filed. Known only in the prototype; live mode keeps it private. */
	reportCount: number | null;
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
	displayName: string
): Promise<string> {
	try {
		const db = supabase();
		const user = await live.verifySignInCode(db, email.trim().toLowerCase(), code.trim());
		await live.ensureHostProfile(db, user, displayName.trim() || email.split('@')[0]);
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

export { newStatusToken } from '$lib/backend/live';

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

export type NewCampaign = live.NewCampaignInput;

/**
 * The campaign a failed submit left behind, so pressing Submit again finishes
 * it rather than starting a second one. Kept for this visit only.
 */
let pendingDraft: { userId: string; draft: live.CampaignDraft } | null = null;

/**
 * Live: create the campaign as a draft and submit it for review.
 * Prototype: save it in this browser, published immediately, as before.
 */
export async function createCampaign(
	input: NewCampaign
): Promise<{ slug: string; reviewPending: boolean; error: string }> {
	if (!liveMode) {
		const saved = saveCampaign({
			title: input.title,
			hostName: input.hostDisplayName,
			location: input.location,
			island: input.island,
			category: input.category,
			story: input.story,
			goalCents: input.goalCents,
			coverImage: input.coverImage,
			coverImageWide: input.coverImageWide,
			coverAlt: input.coverAlt,
			receivingAccounts: input.accounts
		});
		return { slug: saved.slug, reviewPending: false, error: '' };
	}
	try {
		const db = supabase();
		const user = await live.currentUser(db);
		if (!user) return { slug: '', reviewPending: true, error: 'Sign in again to submit.' };
		const resume = pendingDraft?.userId === user.id ? pendingDraft.draft : null;
		const created = await live.createCampaign(db, user.id, input, resume, (draft) => {
			pendingDraft = { userId: user.id, draft };
		});
		pendingDraft = null;
		return { slug: created.slug, reviewPending: true, error: '' };
	} catch (err) {
		return { slug: '', reviewPending: true, error: friendlyMessage(err) };
	}
}

export async function isAdmin(): Promise<boolean> {
	if (!liveMode) return false;
	return live.amIAdmin(supabase());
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
