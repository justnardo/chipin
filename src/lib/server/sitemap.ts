import { readSupabaseConfig, supabaseHeaders } from './og.ts';

const SITE_URL = 'https://www.chipin242.com';

/** Public pages that always exist. */
const STATIC_PAGES: { path: string; changefreq: string; priority: string }[] = [
	{ path: '/', changefreq: 'weekly', priority: '1.0' },
	{ path: '/discover', changefreq: 'daily', priority: '0.9' },
	{ path: '/start', changefreq: 'monthly', priority: '0.8' },
	{ path: '/trust', changefreq: 'monthly', priority: '0.8' },
	{ path: '/contact', changefreq: 'monthly', priority: '0.5' },
	{ path: '/terms', changefreq: 'yearly', priority: '0.3' },
	{ path: '/privacy', changefreq: 'yearly', priority: '0.3' }
];

type Row = { slug?: unknown; host_id?: unknown; status?: unknown; updated_at?: unknown };

function escapeXml(value: string): string {
	return value
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;');
}

function day(value: unknown): string | null {
	if (typeof value !== 'string') return null;
	const d = new Date(value);
	return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10);
}

/** Live and finished public campaigns, newest first. Paused ones are left out. */
export async function publicCampaigns(fetchFn: typeof fetch): Promise<Row[]> {
	const { url, key } = readSupabaseConfig();
	if (!url || !key) return [];
	try {
		const params = new URLSearchParams({
			select: 'slug,host_id,status,updated_at',
			status: 'in.(active,goal_met,expired,closed)',
			order: 'updated_at.desc',
			limit: '5000'
		});
		const resp = await fetchFn(`${url}/rest/v1/campaigns?${params}`, {
			headers: supabaseHeaders(key)
		});
		if (!resp.ok) return [];
		const rows = (await resp.json()) as unknown;
		return Array.isArray(rows) ? (rows as Row[]) : [];
	} catch {
		return [];
	}
}

export function buildSitemap(rows: Row[]): string {
	const entries: string[] = STATIC_PAGES.map(
		(p) =>
			`\t<url>\n\t\t<loc>${SITE_URL}${p.path}</loc>\n\t\t<changefreq>${p.changefreq}</changefreq>\n\t\t<priority>${p.priority}</priority>\n\t</url>`
	);

	const hosts = new Map<string, string | null>();
	for (const row of rows) {
		if (typeof row.slug !== 'string' || !/^[a-z0-9-]+$/i.test(row.slug)) continue;
		if (row.slug.toLowerCase() === 'rainbow') continue;
		const lastmod = day(row.updated_at);
		const live = row.status === 'active';
		entries.push(
			`\t<url>\n\t\t<loc>${SITE_URL}/c/${escapeXml(row.slug.toLowerCase())}</loc>` +
				(lastmod ? `\n\t\t<lastmod>${lastmod}</lastmod>` : '') +
				`\n\t\t<changefreq>${live ? 'daily' : 'monthly'}</changefreq>\n\t\t<priority>${live ? '0.8' : '0.4'}</priority>\n\t</url>`
		);
		if (typeof row.host_id === 'string' && /^[0-9a-f-]{36}$/i.test(row.host_id)) {
			const seen = hosts.get(row.host_id);
			if (seen === undefined || (lastmod && (!seen || lastmod > seen))) {
				hosts.set(row.host_id, lastmod);
			}
		}
	}

	for (const [id, lastmod] of hosts) {
		entries.push(
			`\t<url>\n\t\t<loc>${SITE_URL}/h/${id.toLowerCase()}</loc>` +
				(lastmod ? `\n\t\t<lastmod>${lastmod}</lastmod>` : '') +
				`\n\t\t<changefreq>weekly</changefreq>\n\t\t<priority>0.5</priority>\n\t</url>`
		);
	}

	return (
		'<?xml version="1.0" encoding="UTF-8"?>\n' +
		'<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
		entries.join('\n') +
		'\n</urlset>\n'
	);
}
