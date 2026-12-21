import { describe, expect, it, vi } from 'vitest';
import { isShareableOgPath, isSocialCrawler, renderSocialPreview } from './og.ts';

describe('social crawler OG previews', () => {
	it('recognises Facebook, WhatsApp, and other major social crawlers', () => {
		expect(
			isSocialCrawler('facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)')
		).toBe(true);
		expect(isSocialCrawler('WhatsApp/2.23.20.0')).toBe(true);
		expect(isSocialCrawler('meta-externalagent/1.1')).toBe(true);
		expect(isSocialCrawler('Twitterbot/1.0')).toBe(true);
		expect(
			isSocialCrawler(
				'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36'
			)
		).toBe(false);
	});

	it('only matches exact shareable public routes', () => {
		expect(isShareableOgPath('/c/rainbow')).toBe(true);
		expect(isShareableOgPath('/c/my-cause/')).toBe(true);
		expect(isShareableOgPath('/t/youth-team')).toBe(true);
		expect(isShareableOgPath('/h/123e4567-e89b-12d3-a456-426614174000')).toBe(true);
		expect(isShareableOgPath('/c/rainbow/host')).toBe(false);
		expect(isShareableOgPath('/c/rainbow/chip-in')).toBe(false);
		expect(isShareableOgPath('/c/rainbow/status/secret-token')).toBe(false);
		expect(isShareableOgPath('/discover')).toBe(false);
	});

	it('returns null for normal browsers', async () => {
		const req = new Request('https://www.chipin242.com/c/rainbow', {
			headers: { 'user-agent': 'Mozilla/5.0 Chrome/120.0' }
		});
		const res = await renderSocialPreview(req, new URL(req.url));
		expect(res).toBeNull();
	});

	it('serves campaign-specific Open Graph tags for Facebook and WhatsApp on /c/rainbow', async () => {
		for (const ua of ['facebookexternalhit/1.1', 'WhatsApp/2.23.20.0']) {
			const req = new Request('https://www.chipin242.com/c/rainbow', {
				headers: { 'user-agent': ua }
			});
			const res = await renderSocialPreview(req, new URL(req.url));
			expect(res).not.toBeNull();
			expect(res?.status).toBe(200);
			expect(res?.headers.get('vary')).toBe('User-Agent');
			const html = await res!.text();
			expect(html).toContain('Reopen the Rainbow Community Centre | ChipIn');
			expect(html).toContain('BSD $5,240 raised of BSD $8,000 goal');
			expect(html).toContain('https://www.chipin242.com/photos/friends-wide.jpg');
			expect(html).toContain('property="og:image:secure_url"');
		}
	});

	it('queries Supabase for live campaign slugs and renders exact cover image and story', async () => {
		const prevUrl = process.env.PUBLIC_SUPABASE_URL;
		const prevKey = process.env.PUBLIC_SUPABASE_PUBLISHABLE_KEY;
		process.env.PUBLIC_SUPABASE_URL = 'https://example.supabase.co';
		process.env.PUBLIC_SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_test';

		const mockFetch = vi.fn().mockResolvedValue(
			new Response(
				JSON.stringify([
					{
						title: 'Help Rebuild St. Jude Roof',
						story: 'After the storm, our church roof needs urgent repairs for the parish.',
						goal_cents: 1200000,
						attested_cents: 450000,
						host_display_name: 'St. Jude Parish',
						location: 'Exuma',
						cover_image: 'https://example.supabase.co/storage/v1/object/public/covers/roof.jpg',
						cover_image_wide: '',
						cover_alt: 'St. Jude church roof'
					}
				]),
				{ status: 200, headers: { 'Content-Type': 'application/json' } }
			)
		);

		try {
			const req = new Request('https://www.chipin242.com/c/st-jude-roof', {
				headers: { 'user-agent': 'facebookexternalhit/1.1' }
			});
			const res = await renderSocialPreview(req, new URL(req.url), mockFetch as typeof fetch);
			expect(res).not.toBeNull();
			const html = await res!.text();
			expect(html).toContain('Help Rebuild St. Jude Roof | ChipIn');
			expect(html).toContain(
				'BSD $4,500 raised of BSD $12,000 goal · Organised by St. Jude Parish in Exuma.'
			);
			expect(html).toContain('After the storm, our church roof needs urgent repairs');
			expect(html).toContain(
				'https://example.supabase.co/storage/v1/object/public/covers/roof.jpg'
			);
		} finally {
			if (prevUrl === undefined) delete process.env.PUBLIC_SUPABASE_URL;
			else process.env.PUBLIC_SUPABASE_URL = prevUrl;
			if (prevKey === undefined) delete process.env.PUBLIC_SUPABASE_PUBLISHABLE_KEY;
			else process.env.PUBLIC_SUPABASE_PUBLISHABLE_KEY = prevKey;
		}
	});

	it('resolves host avatar_path to the public Supabase avatars bucket URL on /h/:id', async () => {
		const prevUrl = process.env.PUBLIC_SUPABASE_URL;
		const prevKey = process.env.PUBLIC_SUPABASE_PUBLISHABLE_KEY;
		process.env.PUBLIC_SUPABASE_URL = 'https://example.supabase.co';
		process.env.PUBLIC_SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_test';

		const mockFetch = vi.fn().mockResolvedValue(
			new Response(
				JSON.stringify({
					display_name: 'Nassau Youth Collective',
					tagline: 'After-school mentoring across New Providence',
					avatar_path: 'host-123/avatar.jpg'
				}),
				{ status: 200, headers: { 'Content-Type': 'application/json' } }
			)
		);

		try {
			const req = new Request('https://www.chipin242.com/h/123e4567-e89b-12d3-a456-426614174000', {
				headers: { 'user-agent': 'WhatsApp/2.23.20.0' }
			});
			const res = await renderSocialPreview(req, new URL(req.url), mockFetch as typeof fetch);
			expect(res).not.toBeNull();
			const html = await res!.text();
			expect(html).toContain('Nassau Youth Collective | ChipIn');
			expect(html).toContain('After-school mentoring across New Providence');
			expect(html).toContain(
				'https://example.supabase.co/storage/v1/object/public/avatars/host-123/avatar.jpg'
			);
		} finally {
			if (prevUrl === undefined) delete process.env.PUBLIC_SUPABASE_URL;
			else process.env.PUBLIC_SUPABASE_URL = prevUrl;
			if (prevKey === undefined) delete process.env.PUBLIC_SUPABASE_PUBLISHABLE_KEY;
			else process.env.PUBLIC_SUPABASE_PUBLISHABLE_KEY = prevKey;
		}
	});
});
