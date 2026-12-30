import type { RequestHandler } from './$types';
import { buildSitemap, publicCampaigns } from '#lib/server/sitemap.ts';

export const GET: RequestHandler = async ({ fetch }) => {
	const body = buildSitemap(await publicCampaigns(fetch));
	return new Response(body, {
		headers: {
			'Content-Type': 'application/xml; charset=utf-8',
			'Cache-Control': 'public, max-age=900, s-maxage=900'
		}
	});
};
