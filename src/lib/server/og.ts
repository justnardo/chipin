/**
 * Server-side Open Graph & Twitter Card preview HTML for social link crawlers
 * (Facebook, WhatsApp, iMessage, X, LinkedIn, Slack, Telegram, Discord).
 *
 * Because the app runs with `ssr = false`, crawlers that do not execute JS
 * otherwise see only the generic homepage tags in `app.html`. Serving campaign-,
 * team-, and host-specific OG metadata directly from `src/hooks.server.ts`
 * ensures Facebook Share and WhatsApp link previews show the exact cover photo,
 * title, raised total, and story on Vercel's Node server adapter.
 */

const CRAWLER_RE =
	/facebookexternalhit|Facebot|meta-externalagent|WhatsApp|Twitterbot|LinkedInBot|Slackbot|TelegramBot|Discordbot|Applebot|iMessage|Pinterest|Snapchat/i;

const RAINBOW_META = {
	title: 'Reopen the Rainbow Community Centre',
	story:
		'For more than a decade, the Rainbow Community Centre has offered homework help, weekend workshops, and a safe place for young people to gather.',
	raisedCents: 524000,
	goalCents: 800000,
	hostName: 'Rainbow Community Centre',
	location: 'Nassau, The Bahamas',
	imagePath: '/photos/friends-wide.jpg',
	imageAlt: 'Volunteers and young people gathered around tables at Rainbow Community Centre'
};

type OgMeta = {
	/** True when the page's record was found; false means the generic fallback. */
	found?: boolean;
	url: string;
	title: string;
	description: string;
	image: string;
	imageAlt: string;
};

export function isSocialCrawler(userAgent: string): boolean {
	return CRAWLER_RE.test(userAgent);
}

export function isShareableOgPath(pathname: string): boolean {
	return (
		/^\/c\/[a-z0-9-]+\/?$/i.test(pathname) ||
		/^\/t\/[a-z0-9-]+\/?$/i.test(pathname) ||
		/^\/h\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/?$/i.test(pathname)
	);
}

function escapeHtml(value: string): string {
	return String(value ?? '')
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;')
		.replace(/'/g, '&#39;');
}

function formatBsd(cents: unknown): string {
	const dollars = Math.round((Number(cents) || 0) / 100);
	return `BSD $${dollars.toLocaleString('en-US')}`;
}

function excerpt(raw: unknown, maxLen = 140): string {
	if (typeof raw !== 'string') return '';
	const clean = raw.replace(/\s+/g, ' ').trim();
	if (!clean) return '';
	if (clean.length <= maxLen) return clean;
	return `${clean.slice(0, maxLen - 1).trimEnd()}…`;
}

function toAbsoluteImageUrl(rawUrl: unknown, origin: string): string {
	if (typeof rawUrl !== 'string') return `${origin}/og-share-card.jpg`;
	const trimmed = rawUrl.trim();
	if (/^https?:\/\//i.test(trimmed)) return trimmed;
	if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return `${origin}${trimmed}`;
	return `${origin}/og-share-card.jpg`;
}

export function readSupabaseConfig(): { url: string; key: string } {
	const env = typeof process !== 'undefined' && process.env ? process.env : {};
	const url = (
		env.PUBLIC_SUPABASE_URL ||
		env.VITE_SUPABASE_URL ||
		import.meta.env.PUBLIC_SUPABASE_URL ||
		''
	).trim();
	const key = (
		env.PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
		env.PUBLIC_SUPABASE_ANON_KEY ||
		env.VITE_SUPABASE_PUBLISHABLE_KEY ||
		env.VITE_SUPABASE_ANON_KEY ||
		import.meta.env.PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
		''
	).trim();
	return { url: url.replace(/\/$/, ''), key };
}

export function supabaseHeaders(key: string): Record<string, string> {
	const headers: Record<string, string> = {
		apikey: key,
		Accept: 'application/json'
	};
	if (key.split('.').length === 3) {
		headers.Authorization = `Bearer ${key}`;
	}
	return headers;
}

function buildCampaignDescription(input: {
	attestedCents: unknown;
	goalCents: unknown;
	hostName?: unknown;
	location?: unknown;
	story?: unknown;
}): string {
	const raised = formatBsd(input.attestedCents);
	const goal = formatBsd(input.goalCents);
	const who =
		typeof input.hostName === 'string' && input.hostName.trim()
			? ` · Organised by ${input.hostName.trim()}`
			: '';
	const where =
		typeof input.location === 'string' && input.location.trim()
			? ` in ${input.location.trim()}`
			: '';
	const summary = excerpt(input.story, 120);
	const base = `${raised} raised of ${goal} goal${who}${where}.`;
	return summary ? `${base} ${summary}` : `${base} 0% platform fee on ChipIn.`;
}

function renderOgHtml(meta: OgMeta): string {
	const secureImage = meta.image.startsWith('https://')
		? `\n\t<meta property="og:image:secure_url" content="${escapeHtml(meta.image)}" />`
		: '';
	return `<!doctype html>
<html lang="en">
<head>
	<meta charset="utf-8" />
	<title>${escapeHtml(meta.title)}</title>
	<meta name="description" content="${escapeHtml(meta.description)}" />
	<link rel="canonical" href="${escapeHtml(meta.url)}" />
	<meta property="og:type" content="website" />
	<meta property="og:site_name" content="ChipIn" />
	<meta property="og:url" content="${escapeHtml(meta.url)}" />
	<meta property="og:title" content="${escapeHtml(meta.title)}" />
	<meta property="og:description" content="${escapeHtml(meta.description)}" />
	<meta property="og:image" content="${escapeHtml(meta.image)}" />${secureImage}
	<meta property="og:image:alt" content="${escapeHtml(meta.imageAlt)}" />
	<meta name="twitter:card" content="summary_large_image" />
	<meta name="twitter:title" content="${escapeHtml(meta.title)}" />
	<meta name="twitter:description" content="${escapeHtml(meta.description)}" />
	<meta name="twitter:image" content="${escapeHtml(meta.image)}" />
</head>
<body>
	<p><a href="${escapeHtml(meta.url)}">${escapeHtml(meta.title)}</a></p>
</body>
</html>`;
}

async function fetchCampaignOg(
	slug: string,
	origin: string,
	fetchFn: typeof fetch
): Promise<OgMeta> {
	const canonicalUrl = `${origin}/c/${encodeURIComponent(slug)}`;
	const fallback: OgMeta = {
		url: canonicalUrl,
		title: 'ChipIn — Raise Money Together in The Bahamas (0% Fee)',
		description:
			'Supporters transfer straight from their Bahamian bank to yours — 0% platform fee, no middleman.',
		image: `${origin}/og-share-card.jpg`,
		imageAlt: 'ChipIn — Raise Money Together in The Bahamas (0% Fee)'
	};

	if (slug === 'rainbow') {
		return {
			url: canonicalUrl,
			found: true,
			title: `${RAINBOW_META.title} | ChipIn`,
			description: buildCampaignDescription({
				attestedCents: RAINBOW_META.raisedCents,
				goalCents: RAINBOW_META.goalCents,
				hostName: RAINBOW_META.hostName,
				location: RAINBOW_META.location,
				story: RAINBOW_META.story
			}),
			image: `${origin}${RAINBOW_META.imagePath}`,
			imageAlt: RAINBOW_META.imageAlt
		};
	}

	const { url: supabaseUrl, key: supabaseKey } = readSupabaseConfig();
	if (!supabaseUrl || !supabaseKey) return fallback;

	try {
		const params = new URLSearchParams({
			select:
				'title,story,goal_cents,attested_cents,host_display_name,location,cover_image,cover_image_wide,cover_alt',
			slug: `eq.${slug}`,
			status: 'in.(active,paused,goal_met,expired,closed)',
			limit: '1'
		});
		const resp = await fetchFn(`${supabaseUrl}/rest/v1/campaigns?${params}`, {
			headers: supabaseHeaders(supabaseKey)
		});
		if (!resp.ok) return fallback;
		const rows = (await resp.json()) as Array<Record<string, unknown>>;
		const row = Array.isArray(rows) ? rows[0] : null;
		if (!row || typeof row.title !== 'string' || !row.title.trim())
			return { ...fallback, found: false };

		return {
			url: canonicalUrl,
			found: true,
			title: `${row.title.trim()} | ChipIn`,
			description: buildCampaignDescription({
				attestedCents: row.attested_cents,
				goalCents: row.goal_cents,
				hostName: row.host_display_name,
				location: row.location,
				story: row.story
			}),
			image: toAbsoluteImageUrl(row.cover_image_wide || row.cover_image, origin),
			imageAlt:
				typeof row.cover_alt === 'string' && row.cover_alt.trim()
					? row.cover_alt.trim()
					: row.title.trim()
		};
	} catch {
		return fallback;
	}
}

async function fetchTeamOg(slug: string, origin: string, fetchFn: typeof fetch): Promise<OgMeta> {
	const canonicalUrl = `${origin}/t/${encodeURIComponent(slug)}`;
	const fallback: OgMeta = {
		url: canonicalUrl,
		title: 'Team fundraiser | ChipIn',
		description:
			'Supporters send straight from their Bahamian bank to the host — 0% platform fee on ChipIn.',
		image: `${origin}/og-share-card.jpg`,
		imageAlt: 'ChipIn team fundraiser'
	};

	const { url: supabaseUrl, key: supabaseKey } = readSupabaseConfig();
	if (!supabaseUrl || !supabaseKey) return fallback;

	try {
		const resp = await fetchFn(`${supabaseUrl}/rest/v1/rpc/team_page`, {
			method: 'POST',
			headers: { ...supabaseHeaders(supabaseKey), 'Content-Type': 'application/json' },
			body: JSON.stringify({ p_slug: slug })
		});
		if (!resp.ok) return fallback;
		const row = (await resp.json()) as Record<string, unknown> | null;
		const campaign = (row?.campaign ?? null) as Record<string, unknown> | null;
		if (!row || !campaign || typeof row.title !== 'string') return { ...fallback, found: false };

		const supporter =
			typeof row.display_name === 'string' && row.display_name.trim()
				? ` · Supporting ${String(campaign.title ?? '').trim()} with ${row.display_name.trim()}`
				: '';
		const summary = excerpt(row.story, 120);
		const raised = formatBsd(row.raised_cents);
		const goal = formatBsd(row.goal_cents);
		const base = `${raised} raised of ${goal} goal${supporter}.`;
		return {
			url: canonicalUrl,
			found: true,
			title: `${row.title.trim()} | ChipIn`,
			description: summary ? `${base} ${summary}` : `${base} 0% platform fee on ChipIn.`,
			image: toAbsoluteImageUrl(campaign.cover_image, origin),
			imageAlt:
				typeof campaign.cover_alt === 'string' && campaign.cover_alt.trim()
					? campaign.cover_alt.trim()
					: row.title.trim()
		};
	} catch {
		return fallback;
	}
}

async function fetchHostOg(hostId: string, origin: string, fetchFn: typeof fetch): Promise<OgMeta> {
	const canonicalUrl = `${origin}/h/${encodeURIComponent(hostId)}`;
	const fallback: OgMeta = {
		url: canonicalUrl,
		title: 'Host profile | ChipIn',
		description: 'Raise money together in The Bahamas — 0% platform fee on ChipIn.',
		image: `${origin}/og-share-card.jpg`,
		imageAlt: 'ChipIn host profile'
	};

	const { url: supabaseUrl, key: supabaseKey } = readSupabaseConfig();
	if (!supabaseUrl || !supabaseKey) return fallback;

	try {
		const resp = await fetchFn(`${supabaseUrl}/rest/v1/rpc/host_public_profile`, {
			method: 'POST',
			headers: { ...supabaseHeaders(supabaseKey), 'Content-Type': 'application/json' },
			body: JSON.stringify({ p_host: hostId })
		});
		if (!resp.ok) return fallback;
		const row = (await resp.json()) as Record<string, unknown> | null;
		if (!row || typeof row.display_name !== 'string' || !row.display_name.trim())
			return { ...fallback, found: false };

		const name = row.display_name.trim();
		const blurb = excerpt(row.tagline || row.bio, 150);
		const rawAvatarPath = typeof row.avatar_path === 'string' ? row.avatar_path.trim() : '';
		const avatarImage = rawAvatarPath
			? /^https?:\/\//i.test(rawAvatarPath)
				? rawAvatarPath
				: `${supabaseUrl}/storage/v1/object/public/avatars/${rawAvatarPath.replace(/^\/+/, '')}`
			: row.avatar_url;
		return {
			url: canonicalUrl,
			found: true,
			title: `${name} | ChipIn`,
			description: blurb || `Follow ${name}'s fundraisers on ChipIn — 0% platform fee.`,
			image: toAbsoluteImageUrl(avatarImage, origin),
			imageAlt: name
		};
	} catch {
		return fallback;
	}
}

export async function renderSocialPreview(
	request: Request,
	url: URL,
	fetchFn: typeof fetch = fetch
): Promise<Response | null> {
	if (request.method !== 'GET' && request.method !== 'HEAD') return null;
	const ua = request.headers.get('user-agent') ?? '';
	if (!isSocialCrawler(ua)) return null;

	const pathname = url.pathname.replace(/\/+$/, '') || '/';
	const origin = url.origin;

	let meta: OgMeta | null = null;
	const campaignMatch = pathname.match(/^\/c\/([a-z0-9-]+)$/i);
	const teamMatch = pathname.match(/^\/t\/([a-z0-9-]+)$/i);
	const hostMatch = pathname.match(
		/^\/h\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i
	);

	if (campaignMatch) {
		meta = await fetchCampaignOg(campaignMatch[1].toLowerCase(), origin, fetchFn);
	} else if (teamMatch) {
		meta = await fetchTeamOg(teamMatch[1].toLowerCase(), origin, fetchFn);
	} else if (hostMatch) {
		meta = await fetchHostOg(hostMatch[1].toLowerCase(), origin, fetchFn);
	}

	if (!meta) return null;

	const html = renderOgHtml(meta);
	return new Response(request.method === 'HEAD' ? null : html, {
		status: 200,
		headers: {
			'Content-Type': 'text/html; charset=utf-8',
			'Cache-Control': 'public, max-age=300, s-maxage=300',
			Vary: 'User-Agent'
		}
	});
}

/** Which shareable record a path points at, if any. */
function matchShareable(
	pathname: string
): { kind: 'campaign' | 'team' | 'host'; id: string } | null {
	const clean = pathname.replace(/\/+$/, '') || '/';
	const campaign = clean.match(/^\/c\/([a-z0-9-]+)$/i);
	if (campaign) return { kind: 'campaign', id: campaign[1].toLowerCase() };
	const team = clean.match(/^\/t\/([a-z0-9-]+)$/i);
	if (team) return { kind: 'team', id: team[1].toLowerCase() };
	const host = clean.match(
		/^\/h\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i
	);
	if (host) return { kind: 'host', id: host[1].toLowerCase() };
	return null;
}

/** Canonical links always point at the www host, whichever host served the page. */
const CANONICAL_ORIGIN = 'https://www.chipin242.com';

function jsonLd(value: unknown): string {
	return JSON.stringify(value).replace(/</g, '\\u003c');
}

/**
 * Head tags for campaign, team and host pages, served to every visitor (people,
 * search engines and AI answer engines alike) so the first HTML response
 * already names the page. The page body still renders in the browser.
 *
 * Returns null for any other path. A record that is missing or not public
 * gets a noindex tag so search engines drop it.
 */
export async function shareableHeadTags(
	url: URL,
	fetchFn: typeof fetch = fetch
): Promise<string | null> {
	const match = matchShareable(url.pathname);
	if (!match) return null;
	const origin = CANONICAL_ORIGIN;
	const meta =
		match.kind === 'campaign'
			? await fetchCampaignOg(match.id, origin, fetchFn)
			: match.kind === 'team'
				? await fetchTeamOg(match.id, origin, fetchFn)
				: await fetchHostOg(match.id, origin, fetchFn);

	// found === false: Supabase answered and the record isn't public. undefined:
	// Supabase couldn't be reached, so say nothing rather than drop a live page.
	const isDemo = match.kind === 'campaign' && match.id === 'rainbow';
	const indexable = meta.found === true && !isDemo;
	const hide = meta.found === false || isDemo;
	const tags = [
		`<title>${escapeHtml(meta.title)}</title>`,
		`<meta name="description" content="${escapeHtml(meta.description)}" />`,
		`<link rel="canonical" href="${escapeHtml(meta.url)}" />`,
		`<meta property="og:url" content="${escapeHtml(meta.url)}" />`,
		`<meta property="og:title" content="${escapeHtml(meta.title)}" />`,
		`<meta property="og:description" content="${escapeHtml(meta.description)}" />`,
		`<meta property="og:image" content="${escapeHtml(meta.image)}" />`,
		`<meta property="og:image:alt" content="${escapeHtml(meta.imageAlt)}" />`,
		`<meta name="twitter:card" content="summary_large_image" />`,
		`<meta name="twitter:title" content="${escapeHtml(meta.title)}" />`,
		`<meta name="twitter:description" content="${escapeHtml(meta.description)}" />`,
		`<meta name="twitter:image" content="${escapeHtml(meta.image)}" />`
	];
	if (hide) {
		tags.push('<meta name="robots" content="noindex" />');
	} else if (indexable) {
		const pageType = match.kind === 'host' ? 'ProfilePage' : 'WebPage';
		tags.push(
			`<script type="application/ld+json">${jsonLd({
				'@context': 'https://schema.org',
				'@type': pageType,
				'@id': `${meta.url}#page`,
				url: meta.url,
				name: meta.title.replace(/ \| ChipIn$/, ''),
				description: meta.description,
				primaryImageOfPage: { '@type': 'ImageObject', url: meta.image },
				inLanguage: 'en-BS',
				isPartOf: { '@id': `${origin}/#website` },
				publisher: { '@id': `${origin}/#organization` }
			})}</script>`
		);
	}
	// Marked with the page path so the browser can drop them after navigating away.
	const marker = ` data-ssr-head="${escapeHtml(url.pathname.replace(/\/+$/, '') || '/')}"`;
	return tags.map((tag) => tag.replace(/^<(\w+)/, `<$1${marker}`)).join('\n\t\t');
}

const DEFAULT_SOCIAL_RE = /<!-- social-defaults -->[\s\S]*?<!-- \/social-defaults -->/;

/** Swap the shell's generic social tags for page-specific ones. */
export function injectHeadTags(html: string, tags: string): string {
	const withoutDefaults = DEFAULT_SOCIAL_RE.test(html) ? html.replace(DEFAULT_SOCIAL_RE, '') : html;
	// A replacer function, so `$&`-style sequences in campaign text stay literal.
	return withoutDefaults.replace('</head>', () => `\t${tags}\n\t</head>`);
}
