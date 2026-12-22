/**
 * Smart, actionable "Next best step" nudges for campaign hosts.
 *
 * Pure logic so it can be unit-tested without a browser or database.
 */

import { isOverdue, resolveRail } from '#lib/prototype/banks.ts';

export type HostNudgeTarget = 'inbox' | 'updates' | 'toolkit';
export type HostNudgeTone = 'urgent' | 'celebrate' | 'gold' | 'aqua';

export type HostNudge = {
	tone: HostNudgeTone;
	badge: string;
	headline: string;
	body: string;
	ctaLabel: string;
	target: HostNudgeTarget;
};

export type HostNudgeInput = {
	pendingCount: number;
	overdueCount?: number;
	overdueCents?: number;
	confirmedCount: number;
	receivedCents: number;
	goalCents: number;
	updateCount: number;
	shareCount: number;
	/** False when the share / WhatsApp toolkit is hidden (e.g. paused, expired, or closed live campaigns). */
	toolkitAvailable?: boolean;
};

export type OverdueCheckReport = {
	status: string;
	reportedCents: number;
	transferDate?: string;
	senderBankId?: string;
	recipientBankId?: string;
};

/**
 * Counts pending reports whose bank transfer date has passed the expected
 * clearing window (same-bank, ACH, or wallet), returning both count and total
 * reported cents waiting.
 */
export function countOverduePending(
	reports: readonly OverdueCheckReport[],
	defaultRecipientBankId = 'other',
	now = new Date()
): { count: number; cents: number } {
	let count = 0;
	let cents = 0;
	for (const r of reports) {
		if (r.status !== 'submitted' && r.status !== 'clarification_requested') continue;
		if (!r.transferDate) continue;
		const sent = new Date(`${r.transferDate}T00:00:00`);
		if (Number.isNaN(sent.getTime())) continue;
		const rail = resolveRail(
			r.senderBankId || 'other',
			r.recipientBankId || defaultRecipientBankId || 'other'
		);
		if (isOverdue(rail, sent, now)) {
			count += 1;
			cents += r.reportedCents;
		}
	}
	return { count, cents };
}

export function pickHostNudge(input: HostNudgeInput): HostNudge {
	if ((input.overdueCount ?? 0) > 0) {
		const n = input.overdueCount ?? 0;
		return {
			tone: 'urgent',
			badge: 'Overdue check',
			headline:
				n === 1
					? '1 transfer has passed its bank clearing window.'
					: `${n} transfers have passed their bank clearing window.`,
			body: 'Check your bank statement and mark what arrived so your public progress stays accurate and donors are never left wondering.',
			ctaLabel: 'Review overdue transfers',
			target: 'inbox'
		};
	}

	if (input.pendingCount > 0) {
		const n = input.pendingCount;
		return {
			tone: 'urgent',
			badge: 'Action needed',
			headline:
				n === 1
					? '1 transfer is waiting for your confirmation.'
					: `${n} transfers are waiting for your confirmation.`,
			body: 'Confirming gifts promptly updates your public progress bar and builds instant trust with new visitors.',
			ctaLabel: 'Review waiting transfers',
			target: 'inbox'
		};
	}

	const ratio = input.goalCents > 0 ? input.receivedCents / input.goalCents : 0;

	if (input.goalCents > 0 && ratio >= 1) {
		return {
			tone: 'celebrate',
			badge: 'Goal reached!',
			headline: 'You hit your target — post a thank-you update.',
			body: 'Let everyone who chipped in know what happens next. Grateful organisers build lasting community trust.',
			ctaLabel: 'Post a thank-you update',
			target: 'updates'
		};
	}

	if (input.confirmedCount > 0 && input.updateCount === 0) {
		return {
			tone: 'aqua',
			badge: 'Momentum tip',
			headline: 'Post your first progress update.',
			body: 'Even a two-sentence thank-you reassures neighbours that the fundraiser is active and moving forward.',
			ctaLabel: 'Write an update',
			target: 'updates'
		};
	}

	if (input.toolkitAvailable === false) {
		return {
			tone: 'aqua',
			badge: 'Keep supporters informed',
			headline: 'Post an update for anyone visiting your page.',
			body: 'Sharing tools are paused while this fundraiser is not actively accepting contributions, but you can still post updates for supporters.',
			ctaLabel: 'Write an update',
			target: 'updates'
		};
	}

	if (ratio >= 0.5) {
		const pct = Math.min(99, Math.floor(ratio * 100));
		return {
			tone: 'gold',
			badge: `${pct}% funded`,
			headline: 'Celebrate your milestone on WhatsApp Status.',
			body: 'Sharing a fresh progress image when you cross the halfway mark often sparks the next wave of support.',
			ctaLabel: 'Open WhatsApp & QR kit',
			target: 'toolkit'
		};
	}

	if (input.confirmedCount === 0 || input.shareCount === 0) {
		return {
			tone: 'aqua',
			badge: 'Launch boost',
			headline: 'Share in 2 family or church WhatsApp groups first.',
			body: 'Most early gifts come from people who already know you. You can also download a printable QR flyer below.',
			ctaLabel: 'Open WhatsApp & QR kit',
			target: 'toolkit'
		};
	}

	return {
		tone: 'aqua',
		badge: 'Keep it moving',
		headline: 'Share a quick reminder or download your QR flyer.',
		body: 'Passing your link to one new group or posting a fresh Status image keeps your fundraiser top of mind.',
		ctaLabel: 'Open WhatsApp & QR kit',
		target: 'toolkit'
	};
}
