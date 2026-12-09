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
