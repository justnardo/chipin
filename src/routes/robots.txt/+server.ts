import { PUBLIC_SUPABASE_PUBLISHABLE_KEY, PUBLIC_SUPABASE_URL } from '$app/env/public';
import type { RequestHandler } from './$types';

const SITE_URL = 'https://www.chipin242.com';

const PRIVATE_PATHS = [
	'/admin',
	'/host',
	'/join/',
	'/follow/',
	'/c/*/status/',
	'/c/*/host',
	'/c/*/chip-in'
];

const SEARCH_DISALLOWED = [...PRIVATE_PATHS, '/c/rainbow'];

const AI_CRAWLERS = [
	'OAI-SearchBot',
	'ChatGPT-User',
	'GPTBot',
	'PerplexityBot',
	'Perplexity-User',
	'ClaudeBot',
	'Claude-SearchBot',
	'Claude-User',
	'Google-Extended',
	'Applebot-Extended'
];
const SOCIAL_SCRAPERS = ['facebookexternalhit', 'Facebot', 'meta-externalagent', 'WhatsApp'];

function buildSocialSections(): string[] {
	const socialRules = PRIVATE_PATHS.map((p) => `Disallow: ${p}`).join('\n');
	return SOCIAL_SCRAPERS.map((agent) => `User-agent: ${agent}\nAllow: /\n${socialRules}`);
}

function buildPrototypeRobots(): string {
	return (
		'# Prototype build: keep fictional demo campaigns out of search indexes,\n' +
		'# while allowing social link preview scrapers when a link is explicitly shared.\n' +
		'User-agent: *\n' +
		'Disallow: /\n\n' +
		`${buildSocialSections().join('\n\n')}\n`
	);
}

function buildLiveRobots(): string {
	const searchRules = SEARCH_DISALLOWED.map((p) => `Disallow: ${p}`).join('\n');

	const searchSections = ['*', ...AI_CRAWLERS].map(
		(agent) => `User-agent: ${agent}\nAllow: /\n${searchRules}`
	);

	return (
		'# Live build: public pages are open to search engines, AI answer engines, and social preview scrapers.\n' +
		'# Private dashboards, forms, and tokenised links stay disallowed; /c/rainbow stays out of search indexes.\n' +
		`${[...searchSections, ...buildSocialSections()].join('\n\n')}\n\n` +
		`Sitemap: ${SITE_URL}/sitemap.xml\n`
	);
}

const isLiveBuild =
	(PUBLIC_SUPABASE_URL ?? '').trim().length > 0 &&
	(PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '').trim().length > 0;

export const GET: RequestHandler = () => {
	const body = isLiveBuild ? buildLiveRobots() : buildPrototypeRobots();
	return new Response(body, {
		status: 200,
		headers: {
			'Content-Type': 'text/plain; charset=utf-8',
			'Cache-Control': 'public, max-age=300, s-maxage=300'
		}
	});
};
