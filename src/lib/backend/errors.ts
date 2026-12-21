/**
 * Turn backend refusals into sentences a donor or host can act on.
 *
 * Database functions raise `chipin:<code>`; everything else (network, auth,
 * storage) falls through to a generic message. Raw error text is never shown:
 * it can carry table names and internals that mean nothing to a donor.
 */

const MESSAGES: Record<string, string> = {
	campaign_not_open: 'This campaign is not taking contributions right now.',
	campaign_not_found: 'We could not find that campaign on your account.',
	account_not_on_campaign:
		'That receiving account is no longer on this campaign. Reload and pick again.',
	unknown_bank: 'Choose the bank or wallet you sent from.',
	bad_transfer_date: 'The transfer date must be today or within the last 60 days.',
	duplicate_submission: 'This report was already sent. Check your status link.',
	bad_edited_fields: 'Something went wrong with the form. Reload and try again.',
	bad_idempotency_key: 'Something went wrong with the form. Reload and try again.',
	status_link_invalid: 'This status link has expired or was turned off.',
	report_already_decided: 'The host has already decided on this report.',
	too_many_screenshots: 'This report already has the maximum number of screenshots.',
	no_question_open: 'The host has no open question on this report.',
	bad_reply: 'Write a short reply so the host can keep matching.',
	report_not_found: 'That report is not on one of your campaigns.',
	transition_not_allowed: 'That action is not available for this report right now.',
	bad_question: 'Write a short question for the donor.',
	bad_amount: 'Enter the amount that actually reached your account.',
	bad_matching_method: 'Choose how you matched this transfer.',
	reason_required: 'Give a short reason. The donor will see it.',
	match_not_found: 'That entry no longer exists. Reload the page.',
	match_already_voided: 'That entry has already been withdrawn.',
	amount_unchanged: 'The corrected amount is the same as before.',
	needs_receiving_account: 'Add at least one account where donors can send money.',
	locked_after_review: 'The link and goal are fixed once a campaign has been reviewed.',
	not_allowed: 'Your account cannot do that.',
	slug_taken: 'Could not create the campaign. Try again.',
	attestation_required: 'Tick the confirmation box before you submit.',
	unknown_statement_version: 'Reload the page and tick the confirmation again.',
	bad_reason: 'Choose what is wrong with this campaign.',
	details_required: 'Tell us a little more about what is wrong.',
	cannot_report_own_campaign: 'You cannot report your own campaign.',
	rate_limited: 'You have done that a lot today. Try again tomorrow.',
	bad_email: 'Enter an email address like name@example.com.',
	host_not_found: 'We could not find that host.',
	reauth_required: 'Sign in again with a fresh email code before withdrawing a confirmed amount.',
	mfa_required: 'Reviewers must confirm a second factor before opening this queue.',
	not_a_host: 'Start a campaign first, then verify your ID.',
	already_verified: 'You are already a verified host.',
	verification_in_review: 'Your ID is already with ChipIn for review.',
	bad_id_type: 'Choose the kind of ID you are uploading.',
	verification_not_found: 'That ID check could not be found. Start again.',
	upload_window_closed: 'The upload took too long. Start again.',
	photos_missing: 'Both photos are needed. Add your ID and your selfie.',
	bad_decision: 'Choose approve or decline.',
	agent_cannot_reject: 'Only the owner can decline an ID check.',
	owner_decides: 'Approve or decline this check.',
	bad_outcome: 'Choose what to do with these reports.',
	not_verified: 'This host is not verified.',
	bad_verification_kind: 'Choose whether you are verifying as an individual or an organisation.',
	org_name_required: 'Enter your church, charity, school, or organisation name.',
	accounts_changed_since_review:
		'Receiving accounts changed since you loaded this check. Reload and confirm the current account names.',
	avatar_not_yours: 'That photo belongs to another account. Upload your own.',
	bad_end_date: 'Pick an end date from tomorrow up to a year from now.',
	too_many_cohosts: 'A campaign can have up to five co-hosts. Remove one to add another.',
	too_many_invites: 'You have five unused invite links. Cancel them before making more.',
	invite_not_found:
		'This invite link has been used, cancelled or has expired. Ask the host for a new one.',
	sign_in_first: 'Sign in first, then try again.',
	team_pages_closed: "This campaign isn't taking new team pages right now.",
	too_many_team_pages: 'You already have three pages for this campaign.',
	team_page_not_found: 'That team page could not be found.',
	bad_title: 'Give it a title of at least five letters.'
};

const GENERIC = 'Something went wrong. Check your connection and try again.';

export class ChipInError extends Error {
	constructor(
		readonly code: string,
		message: string
	) {
		super(message);
		this.name = 'ChipInError';
	}
}

/** Extract the `chipin:<code>` a database function raised, if any. */
export function errorCode(err: unknown): string | null {
	const text =
		typeof err === 'object' && err !== null && 'message' in err
			? String((err as { message: unknown }).message)
			: typeof err === 'string'
				? err
				: '';
	const match = text.match(/chipin:([a-z_]+)/);
	return match ? match[1] : null;
}

export function friendlyMessage(err: unknown): string {
	if (err instanceof ChipInError) return err.message;
	const code = errorCode(err);
	return (code && MESSAGES[code]) || GENERIC;
}

export function toChipInError(err: unknown): ChipInError {
	if (err instanceof ChipInError) return err;
	return new ChipInError(errorCode(err) ?? 'unknown', friendlyMessage(err));
}
