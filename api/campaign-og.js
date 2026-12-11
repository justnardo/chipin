/**
 * Vercel Serverless Function that returns campaign-specific Open Graph &
 * Twitter Card metadata for social link crawlers (WhatsApp, Facebook,
 * iMessage, X, Slack, Telegram, Discord) requesting `/c/:slug`.
 *
 * Normal browser traffic continues straight to the static SPA shell.
 */

const RAINBOW_META = {
	title: 'Reopen the Rainbow Community Centre',
	description:
		'BSD $5,240 raised of $8,000 goal · Organised by Rainbow Community Centre in Nassau, The Bahamas. 0% platform fee.',
	imagePath: '/photos/friends-wide.jpg'
};

function escapeHtml(value) {
	return String(value ?? '')
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;')
		.replace(/'/g, '&#39;');
}

function formatBsd(cents) {
	const dollars = Math.round((Number(cents) || 0) / 100);
	return `BSD $${dollars.toLocaleString('en-US')}`;
}

function toAbsoluteUrl(rawUrl, origin) {
	if (!rawUrl || typeof rawUrl !== 'string') return `${origin}/og-card.png`;
	const trimmed = rawUrl.trim();
	if (/^https?:\/\//i.test(trimmed)) return trimmed;
	if (trimmed.startsWith('/')) return `${origin}${trimmed}`;
	return `${origin}/og-card.png`;
}

export default async function handler(req, res) {
	const proto = req.headers['x-forwarded-proto'] || 'https';
	const host = req.headers['x-forwarded-host'] || req.headers.host || 'chipin.bs';
	const origin = `${proto}://${host}`;

	const rawSlug = Array.isArray(req.query?.slug) ? req.query.slug[0] : req.query?.slug;
	const slug = typeof rawSlug === 'string' ? rawSlug.trim().toLowerCase() : '';
	const canonicalUrl = slug ? `${origin}/c/${encodeURIComponent(slug)}` : origin;

	let title = 'ChipIn | Direct community fundraising for The Bahamas';
	let description =
		'Supporters send straight from their Bahamian bank to yours — 0% platform fee, no middleman.';
	let image = `${origin}/og-card.png`;

	if (slug === 'rainbow') {
		title = `${RAINBOW_META.title} | ChipIn`;
		description = RAINBOW_META.description;
		image = `${origin}${RAINBOW_META.imagePath}`;
	} else if (slug && /^[a-z0-9-]+$/.test(slug)) {
		const supabaseUrl = (
			process.env.PUBLIC_SUPABASE_URL ||
			process.env.VITE_SUPABASE_URL ||
			''
		).trim();
		const supabaseKey = (
			process.env.PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
			process.env.PUBLIC_SUPABASE_ANON_KEY ||
			process.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
			process.env.VITE_SUPABASE_ANON_KEY ||
			''
		).trim();
		if (supabaseUrl && supabaseKey) {
			try {
				const params = new URLSearchParams({
					select:
						'title,goal_cents,attested_cents,host_display_name,location,cover_image,cover_image_wide',
					slug: `eq.${slug}`,
					status: 'in.(active,paused,goal_met,expired,closed)',
					limit: '1'
				});
				const headers = {
					apikey: supabaseKey,
					Accept: 'application/json'
				};
				if (supabaseKey.split('.').length === 3) {
					headers.Authorization = `Bearer ${supabaseKey}`;
				}
				const resp = await fetch(`${supabaseUrl.replace(/\/$/, '')}/rest/v1/campaigns?${params}`, {
					headers
				});
				if (resp.ok) {
					const rows = await resp.json();
					const row = Array.isArray(rows) ? rows[0] : null;
					if (row && row.title) {
						title = `${row.title} | ChipIn`;
						const raised = formatBsd(row.attested_cents);
						const goal = formatBsd(row.goal_cents);
						const who = row.host_display_name ? ` · Organised by ${row.host_display_name}` : '';
						const where = row.location ? ` in ${row.location}` : '';
						description = `${raised} raised of ${goal} goal${who}${where}. 0% platform fee.`;
						image = toAbsoluteUrl(row.cover_image_wide || row.cover_image, origin);
					}
				}
			} catch {
				// Fall back to default ChipIn metadata on network error.
			}
		}
	}

	const html = `<!doctype html>
<html lang="en">
<head>
	<meta charset="utf-8" />
	<title>${escapeHtml(title)}</title>
	<meta name="description" content="${escapeHtml(description)}" />
	<meta property="og:type" content="website" />
	<meta property="og:site_name" content="ChipIn" />
	<meta property="og:url" content="${escapeHtml(canonicalUrl)}" />
	<meta property="og:title" content="${escapeHtml(title)}" />
	<meta property="og:description" content="${escapeHtml(description)}" />
	<meta property="og:image" content="${escapeHtml(image)}" />
	<meta name="twitter:card" content="summary_large_image" />
	<meta name="twitter:title" content="${escapeHtml(title)}" />
	<meta name="twitter:description" content="${escapeHtml(description)}" />
	<meta name="twitter:image" content="${escapeHtml(image)}" />
</head>
<body>
	<p><a href="${escapeHtml(canonicalUrl)}">${escapeHtml(title)}</a></p>
</body>
</html>`;

	res.setHeader('Content-Type', 'text/html; charset=utf-8');
	res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=300');
	res.status(200).send(html);
}
