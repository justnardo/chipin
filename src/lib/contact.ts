/**
 * Pure contact routing, validation, and mailto/copy formatting helpers for /contact.
 */

export const CONTACT_EMAIL = 'hello@chipin242.com' as const;

export type ContactTopicId = 'starting' | 'donation' | 'safety' | 'partners' | 'feedback' | 'other';

export type ContactTopic = {
	id: ContactTopicId;
	label: string;
	hint: string;
	email: string;
	subjectPrefix: string;
};

export const CONTACT_TOPICS: readonly ContactTopic[] = [
	{
		id: 'starting',
		label: 'Starting a fundraiser',
		hint: 'Help setting up your campaign, cover photo, or bank details.',
		email: CONTACT_EMAIL,
		subjectPrefix: 'Starting a ChipIn'
	},
	{
		id: 'donation',
		label: 'Question about a gift',
		hint: 'Help with a bank transfer report, status link, or host confirmation.',
		email: CONTACT_EMAIL,
		subjectPrefix: 'Donation help'
	},
	{
		id: 'safety',
		label: 'Trust & safety',
		hint: 'Report a concern or verify a campaign before giving.',
		email: CONTACT_EMAIL,
		subjectPrefix: 'Trust & safety'
	},
	{
		id: 'partners',
		label: 'Churches, schools & banks',
		hint: 'Community organisations, local banks, or media enquiries.',
		email: CONTACT_EMAIL,
		subjectPrefix: 'Organisation enquiry'
	},
	{
		id: 'feedback',
		label: 'Suggestion / Feedback',
		hint: 'Share a feature idea, missing local bank, or way we can improve ChipIn.',
		email: CONTACT_EMAIL,
		subjectPrefix: 'ChipIn suggestion'
	},
	{
		id: 'other',
		label: 'Something else',
		hint: 'General questions about ChipIn.',
		email: CONTACT_EMAIL,
		subjectPrefix: 'ChipIn enquiry'
	}
];

export type ContactSubmission = {
	topic: ContactTopicId;
	name: string;
	email: string;
	whatsapp?: string;
	island: string;
	campaignRef: string;
	message: string;
};

export function isContactTopicId(value: string | null | undefined): value is ContactTopicId {
	return CONTACT_TOPICS.some((t) => t.id === value);
}

export function getContactTopic(id: ContactTopicId): ContactTopic {
	return CONTACT_TOPICS.find((t) => t.id === id) ?? CONTACT_TOPICS[0];
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateContactForm(input: ContactSubmission): string | null {
	if (input.name.trim().length < 2) {
		return 'Please add your name so we know who we’re replying to.';
	}
	if (!EMAIL_RE.test(input.email.trim())) {
		return 'Please enter a valid email address so we can reply.';
	}
	if (input.message.trim().length < 15) {
		return 'Please share a bit more detail (at least a short sentence) so we can help.';
	}
	return null;
}

export function buildContactSubject(input: ContactSubmission): string {
	const topic = getContactTopic(input.topic);
	const cleanName = input.name.trim();
	return cleanName ? `[${topic.subjectPrefix}] from ${cleanName}` : `[${topic.subjectPrefix}]`;
}

export function buildContactBody(input: ContactSubmission): string {
	const topic = getContactTopic(input.topic);
	const lines = [
		`Topic: ${topic.label}`,
		`Name: ${input.name.trim()}`,
		`Reply email: ${input.email.trim()}`
	];
	if (input.whatsapp?.trim()) {
		lines.push(`WhatsApp: ${input.whatsapp.trim()}`);
	}
	if (input.island.trim()) {
		lines.push(`Island: ${input.island.trim()}`);
	}
	if (input.campaignRef.trim()) {
		lines.push(`Campaign: ${input.campaignRef.trim()}`);
	}
	lines.push('', input.message.trim());
	return lines.join('\n');
}

export function buildContactMailto(input: ContactSubmission): string {
	const topic = getContactTopic(input.topic);
	const subject = encodeURIComponent(buildContactSubject(input));
	const body = encodeURIComponent(buildContactBody(input));
	return `mailto:${topic.email}?subject=${subject}&body=${body}`;
}
