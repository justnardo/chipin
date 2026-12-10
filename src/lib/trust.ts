/**
 * Pure trust & verification copy, badge rules, and community accountability signal builders.
 *
 * Upholds ChipIn's non-custodial principle (Threat Model T10):
 * - Badges confirm identity, organisation authority, and receiving bank-account name match.
 * - Badges NEVER imply ChipIn holds funds, guarantees spending, or verifies bank transfers.
 */

export type VerificationKind = 'person' | 'organisation';

export type AccountabilitySignal = {
	id: 'gifts' | 'updates' | 'cohosts' | 'bank-match';
	icon: 'check' | 'update' | 'users' | 'bank';
	label: string;
	detail: string;
};

export function badgeLabel(kind: VerificationKind = 'person'): string {
	return kind === 'organisation' ? 'Verified organisation' : 'Verified host';
}

export function badgeSummary(opts: { kind?: VerificationKind; bankMatched?: boolean }): {
	headline: string;
	details: string[];
	boundary: string;
} {
	const kind = opts.kind ?? 'person';
	const details: string[] =
		kind === 'organisation'
			? [
					'Organisation registration or official authority document reviewed by ChipIn.',
					'Authorised officer’s government ID matched to their selfie.'
				]
			: ['Government ID matched to a live selfie by a ChipIn reviewer.'];

	if (opts.bankMatched) {
		details.push(
			kind === 'organisation'
				? 'Receiving bank account name matched to this organisation.'
				: 'Receiving bank account name matched to this host’s verified ID.'
		);
	}

	return {
		headline:
			kind === 'organisation'
				? 'Identity & organisation authority checked'
				: 'Host identity checked by ChipIn',
		details,
		boundary:
			'This confirms who is behind the page — not how funds are spent. ChipIn never holds money, so always give to people and causes you trust.'
	};
}

export function buildAccountabilitySignals(input: {
	confirmedGifts?: number | null;
	updateCount?: number;
	verifiedCohosts?: number;
	bankMatched?: boolean;
}): AccountabilitySignal[] {
	const signals: AccountabilitySignal[] = [];

	if (input.bankMatched) {
		signals.push({
			id: 'bank-match',
			icon: 'bank',
			label: 'Receiving bank name matched',
			detail: 'Reviewer confirmed the receiving account name matches the verified host.'
		});
	}

	if (typeof input.confirmedGifts === 'number' && input.confirmedGifts > 0) {
		signals.push({
			id: 'gifts',
			icon: 'check',
			label: `${input.confirmedGifts} ${input.confirmedGifts === 1 ? 'gift' : 'gifts'} confirmed by host`,
			detail: 'Total only updates after the host confirms arrival on their own bank statement.'
		});
	}

	if (typeof input.updateCount === 'number' && input.updateCount > 0) {
		signals.push({
			id: 'updates',
			icon: 'update',
			label: `${input.updateCount} ${input.updateCount === 1 ? 'update' : 'updates'} posted`,
			detail: 'Host has shared progress notes with supporters.'
		});
	}

	if (typeof input.verifiedCohosts === 'number' && input.verifiedCohosts > 0) {
		signals.push({
			id: 'cohosts',
			icon: 'users',
			label: `Co-hosted by ${input.verifiedCohosts} verified ${input.verifiedCohosts === 1 ? 'host' : 'hosts'}`,
			detail: 'Additional verified community members help run this campaign.'
		});
	}

	return signals;
}
