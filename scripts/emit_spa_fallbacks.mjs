/**
 * Emit every SPA fallback filename the common static hosts look for.
 *
 * Static hosts disagree about which file catches an unknown path, and getting it
 * wrong only shows up once deployed:
 *
 *   - GitHub Pages serves `404.html`. It has no concept of a catch-all rewrite,
 *     so `200.html` alone means every deep link — /c/<slug>, /c/<slug>/status/<token>,
 *     the entire prototype past the home page — returns a 404 page.
 *   - Netlify, Surge, and friends use `200.html`.
 *
 * Both are the same SvelteKit shell, so shipping both costs one small file and
 * removes a host-specific footgun. adapter-static writes whichever is configured
 * as `fallback`; this copies it to the others.
 *
 * Also writes `.nojekyll`. Pages' Actions-based deploys do not run Jekyll, but a
 * branch-based deploy would, and Jekyll drops directories beginning with an
 * underscore — which would silently delete SvelteKit's entire `_app/` bundle.
 */

import { copyFile, readFile, writeFile, access } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadEnv } from 'vite';

const rootDir = join(dirname(fileURLToPath(import.meta.url)), '..');
const buildDir = join(rootDir, 'build');
const FALLBACKS = ['200.html', '404.html', 'index.html'];
const SITE_URL = 'https://www.chipin242.com';
const DISALLOWED_PATHS = [
	'/admin',
	'/host',
	'/join/',
	'/follow/',
	'/c/rainbow',
	'/c/*/status/',
	'/c/*/host',
	'/c/*/chip-in'
];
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

async function exists(path) {
	try {
		await access(path);
		return true;
	} catch {
		return false;
	}
}

const SOCIAL_SCRAPERS = ['facebookexternalhit', 'Facebot', 'meta-externalagent', 'WhatsApp'];
const PRIVATE_PATHS = DISALLOWED_PATHS.filter((p) => p !== '/c/rainbow');

function buildSocialSections() {
	const socialRules = PRIVATE_PATHS.map((p) => `Disallow: ${p}`).join('\n');
	return SOCIAL_SCRAPERS.map((agent) => `User-agent: ${agent}\nAllow: /\n${socialRules}`);
}

function buildPrototypeRobotsTxt() {
	return (
		'# Prototype build: keep fictional demo campaigns out of search indexes,\n' +
		'# while allowing social link preview scrapers when a link is explicitly shared.\n' +
		'User-agent: *\n' +
		'Disallow: /\n\n' +
		`${buildSocialSections().join('\n\n')}\n`
	);
}

function buildLiveRobotsTxt() {
	const searchRules = DISALLOWED_PATHS.map((p) => `Disallow: ${p}`).join('\n');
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

const STATIC_SITEMAP_PAGES = [
	['/', 'weekly', '1.0'],
	['/discover', 'daily', '0.9'],
	['/start', 'monthly', '0.8'],
	['/trust', 'monthly', '0.8'],
	['/contact', 'monthly', '0.5'],
	['/terms', 'yearly', '0.3'],
	['/privacy', 'yearly', '0.3']
];

function buildStaticSitemap() {
	const urls = STATIC_SITEMAP_PAGES.map(
		([path, freq, priority]) =>
			`\t<url>\n\t\t<loc>${SITE_URL}${path}</loc>\n\t\t<changefreq>${freq}</changefreq>\n\t\t<priority>${priority}</priority>\n\t</url>`
	);
	return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`;
}

async function buildHomepageHeadTags() {
	const rawFaqs = await readFile(join(rootDir, 'src', 'lib', 'faqs.json'), 'utf8');
	const faqs = JSON.parse(rawFaqs);
	const structuredData = {
		'@context': 'https://schema.org',
		'@graph': [
			{
				'@type': 'Organization',
				'@id': `${SITE_URL}/#organization`,
				name: 'ChipIn',
				url: `${SITE_URL}/`,
				logo: `${SITE_URL}/icons/icon-512.png`,
				email: 'hello@chipin242.com',
				areaServed: {
					'@type': 'Country',
					name: 'The Bahamas'
				},
				description:
					'Non-custodial community fundraising platform for The Bahamas with a 0% platform fee. Supporters transfer directly from their Bahamian bank to the host’s bank account.'
			},
			{
				'@type': 'WebSite',
				'@id': `${SITE_URL}/#website`,
				url: `${SITE_URL}/`,
				name: 'ChipIn',
				description:
					'Raise money together in The Bahamas with direct bank transfers — 0% platform fee.',
				publisher: { '@id': `${SITE_URL}/#organization` }
			},
			{
				'@type': 'WebApplication',
				name: 'ChipIn',
				url: `${SITE_URL}/`,
				applicationCategory: 'FinanceApplication',
				operatingSystem: 'Web, iOS, Android',
				offers: {
					'@type': 'Offer',
					price: '0',
					priceCurrency: 'BSD'
				},
				description:
					'Start a free community fundraiser in The Bahamas. Supporters send straight from RBC, CIBC, Scotiabank, Fidelity, Bank of The Bahamas, or Commonwealth Bank to the host’s account with 0% platform fee.'
			},
			{
				'@type': 'FAQPage',
				mainEntity: faqs.map((item) => ({
					'@type': 'Question',
					name: item.question,
					acceptedAnswer: {
						'@type': 'Answer',
						text: item.answer
					}
				}))
			}
		]
	};
	const json = JSON.stringify(structuredData).replace(/</g, '\\u003c');
	return [
		'<title>ChipIn | Everybody puts something in</title>',
		'<meta data-home-aeo name="description" content="Raise money with your people, straight to your own Bahamian bank. Free fundraising pages for medical bills, funerals, churches, schools and storm relief." />',
		`<link data-home-aeo rel="canonical" href="${SITE_URL}/" />`,
		`<script data-home-aeo type="application/ld+json">${json}<` + '/script>'
	].join('\n\t\t');
}

async function main() {
	// Only allow crawling on live builds (both Supabase env vars present, matching
	// src/lib/backend/config.ts via Vite's env resolution). Prototype builds keep Disallow: /.
	const env = loadEnv(process.env.MODE ?? 'production', rootDir, 'PUBLIC_');
	const isLiveBuild =
		(env.PUBLIC_SUPABASE_URL ?? process.env.PUBLIC_SUPABASE_URL ?? '').trim().length > 0 &&
		(
			env.PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
			process.env.PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
			''
		).trim().length > 0;

	const hasStaticBuild = await exists(buildDir);
	if (!hasStaticBuild) {
		console.log(
			`[spa] skip static fallbacks: no build/ directory (robots=${isLiveBuild ? 'live' : 'prototype'} via SvelteKit route)`
		);
		return;
	}

	// Vercel serves a live /sitemap.xml; static hosts get the fixed public pages.
	if (!(await exists(join(buildDir, 'sitemap.xml')))) {
		await writeFile(join(buildDir, 'sitemap.xml'), buildStaticSitemap());
	}

	await writeFile(
		join(buildDir, 'robots.txt'),
		isLiveBuild ? buildLiveRobotsTxt() : buildPrototypeRobotsTxt()
	);

	const source = (
		await Promise.all(
			FALLBACKS.map(async (name) => ((await exists(join(buildDir, name))) ? name : null))
		)
	).find(Boolean);

	if (!source) {
		throw new Error(`No SPA shell in build/. Looked for: ${FALLBACKS.join(', ')}`);
	}

	const written = [source];
	for (const name of FALLBACKS) {
		if (name === source) continue;
		if (await exists(join(buildDir, name))) continue;
		await copyFile(join(buildDir, source), join(buildDir, name));
		written.push(name);
	}

	// Inject homepage AEO metadata directly into build/index.html so non-JS crawlers
	// receive title, description, canonical, and JSON-LD on the initial HTML response,
	// without putting a hardcoded "/" canonical onto 200.html or 404.html (which
	// _redirects and GitHub Pages serve for deep routes).
	const indexPath = join(buildDir, 'index.html');
	const indexHtml = await readFile(indexPath, 'utf8');
	if (!indexHtml.includes('application/ld+json')) {
		const headTags = await buildHomepageHeadTags();
		await writeFile(indexPath, indexHtml.replace('</head>', `\t\t${headTags}\n\t</head>`));
	}

	await writeFile(join(buildDir, '.nojekyll'), '');
	console.log(
		`[spa] shell ${source} -> ${written.join(', ')} (+ .nojekyll, robots=${isLiveBuild ? 'live' : 'prototype'}, index.html JSON-LD)`
	);
}

main().catch((error) => {
	console.error(`[spa] ${error.message}`);
	process.exit(1);
});
