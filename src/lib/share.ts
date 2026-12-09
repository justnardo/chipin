/**
 * Share links for WhatsApp and Facebook.
 *
 * Plain links rather than an SDK: no third-party script loads on a campaign
 * page, and nobody is tracked until they choose to share.
 */

/** An absolute URL for a site path, so the link works outside ChipIn. */
export function absoluteUrl(pathOrUrl: string, origin: string): string {
	try {
		return new URL(pathOrUrl, origin).href;
	} catch {
		return pathOrUrl;
	}
}

/** WhatsApp's own share link: opens the app on a phone, WhatsApp Web elsewhere. */
export function whatsappHref(message: string, url: string): string {
	const text = message ? `${message}\n${url}` : url;
	return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

/** Facebook's share dialog. It reads the title and picture from the page's own tags. */
export function facebookHref(url: string): string {
	return `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`;
}

export type MessageAccount = {
	bankName: string;
	accountName: string;
	accountNumber: string;
	branch: string;
	handle: string;
};

/**
 * The host's ready-to-send WhatsApp message: what it is for, how far along,
 * the bank details to send to, and the link to tell the host afterwards.
 * Plain text with WhatsApp's *bold* so it reads well in a group chat.
 */
/**
 * The opening line changes with progress, so the same button gives the host
 * a fresh reason to post at launch, a quarter, half way, near the end and
 * when the goal is met.
 */
export function milestoneLine(percent: number): string {
	if (!Number.isFinite(percent) || percent < 5)
		return "We've just started, and every dollar counts.";
	if (percent < 25) return "We're on our way. Thank you to everyone who has chipped in!";
	if (percent < 50) return "We're a quarter of the way there. Thank you all!";
	if (percent < 75) return "We're halfway there! Thank you all!";
	if (percent < 100) return 'Almost there. One more push and we make it!';
	return 'We did it! Thank you all. Every extra dollar still helps.';
}

export function hostWhatsAppMessage(input: {
	title: string;
	raised: string;
	goal: string;
	deadline: string;
	accounts: MessageAccount[];
	url: string;
	/** Share of the goal raised, 0 to 100+. Picks the opening line. */
	percent?: number;
}): string {
	const lines = [`*${input.title}*`];
	if (input.percent !== undefined) lines.push(milestoneLine(input.percent));
	lines.push(`We've raised ${input.raised} of ${input.goal}.`);
	if (input.deadline && input.deadline !== 'Ended') lines.push(`${input.deadline}.`);
	lines.push('');
	if (input.accounts.length > 0) {
		lines.push(
			input.accounts.length === 1
				? 'Send any amount straight to our account:'
				: 'Send any amount straight to one of our accounts:'
		);
		for (const a of input.accounts) {
			const parts = [a.accountName];
			if (a.accountNumber) parts.push(`Acct ${a.accountNumber}`);
			if (a.branch) parts.push(`Branch ${a.branch}`);
			if (a.handle) parts.push(a.handle);
			lines.push(`• *${a.bankName}*: ${parts.join(', ')}`);
		}
		lines.push('');
		lines.push(`Then tap here to let us know, so we can confirm it and thank you:`);
	} else {
		lines.push('Chip in here:');
	}
	lines.push(input.url);
	return lines.join('\n');
}

/**
 * A reminder the donor sends to themselves (WhatsApp's "Message yourself"
 * chat), for when they mean to give later, after payday.
 */
export function reminderMessage(title: string, url: string, deadline: string): string {
	const when = deadline && deadline !== 'Ended' ? ` (${deadline.toLowerCase()})` : '';
	return `Reminder: chip in to "${title}"${when}\n${url}`;
}
