import type { Handle } from '@sveltejs/kit/hooks';
import {
	injectHeadTags,
	isShareableOgPath,
	renderSocialPreview,
	shareableHeadTags
} from '#lib/server/og.ts';

/**
 * Headers that must be true of every HTML and API response on the live host.
 * vercel.json repeats the same values for the static prototype build, which
 * never runs this hook.
 */
export const handle: Handle = async ({ event, resolve }) => {
	const ogResponse = await renderSocialPreview(event.request, event.url, event.fetch);
	let response: Response;
	if (ogResponse) {
		response = ogResponse;
	} else {
		// Campaign, team and host pages render in the browser, so give everyone
		// (people, Google, AI answer engines) the page's own title, description and
		// canonical in the first HTML response.
		const headTags =
			event.request.method === 'GET' ? await shareableHeadTags(event.url, event.fetch) : null;
		response = await resolve(
			event,
			headTags ? { transformPageChunk: ({ html }) => injectHeadTags(html, headTags) } : undefined
		);
	}
	const headers = new Headers(response.headers);
	headers.set('Referrer-Policy', 'no-referrer');
	headers.set('X-Content-Type-Options', 'nosniff');
	headers.set('X-Frame-Options', 'DENY');
	headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');

	const path = event.url.pathname;
	if (isShareableOgPath(path)) {
		const vary = headers.get('Vary');
		if (!vary) {
			headers.set('Vary', 'User-Agent');
		} else if (!/\buser-agent\b/i.test(vary)) {
			headers.set('Vary', `${vary}, User-Agent`);
		}
	}

	const fingerprinted = path.startsWith('/_app/immutable/') || path.startsWith('/ocr/');
	if (!fingerprinted && !headers.has('Cache-Control')) {
		headers.set('Cache-Control', 'private, no-store');
	}

	return new Response(response.body, {
		status: response.status,
		statusText: response.statusText,
		headers
	});
};
