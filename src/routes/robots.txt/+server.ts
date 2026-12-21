import { liveMode } from '#lib/backend/config.ts';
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

const AI_CRAWLERS = ['OAI-SearchBot', 'GPTBot', 'PerplexityBot', 'ClaudeBot', 'Google-Extended'];
const SOCIAL_SCRAPERS = ['facebookexternalhit', 'Facebot', 'meta-externalagent', 'WhatsApp'];

const PROTOTYPE_ROBOTS =
	'# Prototype build: keep fictional demo campaigns out of search indexes.\n' +
	'User-agent: *\n' +
	'Disallow: /\n';

function buildLiveRobots(): string {
	const searchRules = SEARCH_DISALLOWED.map((p) => `Disallow: ${p}`).join('\n');
	const socialRules = PRIVATE_PATHS.map((p) => `Disallow: ${p}`).join('\n');

	const searchSections = ['*', ...AI_CRAWLERS].map(
		(agent) => `User-agent: ${agent}\nAllow: /\n${searchRules}`
	);
	const socialSections = SOCIAL_SCRAPERS.map(
		(agent) => `User-agent: ${agent}\nAllow: /\n${socialRules}`
	);

	return (
		'# Live build: public pages are open to search engines, AI answer engines, and social preview scrapers.\n' +
		'# Private dashboards, forms, and tokenised links stay disallowed; /c/rainbow stays out of search indexes.\n' +
		`${[...searchSections, ...socialSections].join('\n\n')}\n\n` +
		`Sitemap: ${SITE_URL}/sitemap.xml\n`
	);
}

function isLiveServer(): boolean {
	if (liveMode) return true;
	const env = typeof process !== 'undefined' && process.env ? process.env : {};
	const url = (env.PUBLIC_SUPABASE_URL || env.VITE_SUPABASE_URL || '').trim();
	const key = (
		env.PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
		env.PUBLIC_SUPABASE_ANON_KEY ||
		env.VITE_SUPABASE_PUBLISHABLE_KEY ||
		env.VITE_SUPABASE_ANON_KEY ||
		''
	).trim();
	return url.length > 0 && key.length > 0;
}

export const GET: RequestHandler = () => {
	const body = isLiveServer() ? buildLiveRobots() : PROTOTYPE_ROBOTS;
	return new Response(body, {
		status: 200,
		headers: {
			'Content-Type': 'text/plain; charset=utf-8',
			'Cache-Control': 'public, max-age=300, s-maxage=300'
		}
	});
};
