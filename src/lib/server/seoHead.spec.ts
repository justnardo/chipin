import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { injectHeadTags, shareableHeadTags } from './og.ts';

const row = {
	title: 'Help Rebuild St. Jude Roof',
	story: 'After the storm, our church roof needs urgent repairs for the parish.',
	goal_cents: 1200000,
	attested_cents: 450000,
	host_display_name: 'St. Jude Parish',
	location: 'Exuma',
	cover_image: 'https://example.supabase.co/storage/v1/object/public/covers/roof.jpg',
	cover_image_wide: '',
	cover_alt: 'St. Jude church roof'
};

function jsonFetch(body: unknown) {
	return vi.fn().mockResolvedValue(
		new Response(JSON.stringify(body), {
			status: 200,
			headers: { 'Content-Type': 'application/json' }
		})
	) as unknown as typeof fetch;
}

describe('page head tags for search and AI crawlers', () => {
	let prevUrl: string | undefined;
	let prevKey: string | undefined;
	beforeEach(() => {
		prevUrl = process.env.PUBLIC_SUPABASE_URL;
		prevKey = process.env.PUBLIC_SUPABASE_PUBLISHABLE_KEY;
		process.env.PUBLIC_SUPABASE_URL = 'https://example.supabase.co';
		process.env.PUBLIC_SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_test';
	});
	afterEach(() => {
		if (prevUrl === undefined) delete process.env.PUBLIC_SUPABASE_URL;
		else process.env.PUBLIC_SUPABASE_URL = prevUrl;
		if (prevKey === undefined) delete process.env.PUBLIC_SUPABASE_PUBLISHABLE_KEY;
		else process.env.PUBLIC_SUPABASE_PUBLISHABLE_KEY = prevKey;
	});

	it('ignores pages that are not campaign, team or host pages', async () => {
		expect(
			await shareableHeadTags(new URL('https://www.chipin242.com/trust'), jsonFetch([]))
		).toBeNull();
		expect(
			await shareableHeadTags(new URL('https://www.chipin242.com/c/x/chip-in'), jsonFetch([]))
		).toBeNull();
	});

	it('gives a live campaign its own title, canonical and structured data', async () => {
		const tags = await shareableHeadTags(
			new URL('https://chipin242.com/c/st-jude-roof'),
			jsonFetch([row])
		);
		expect(tags).toContain('Help Rebuild St. Jude Roof | ChipIn</title>');
		expect(tags).toContain('data-ssr-head="/c/st-jude-roof"');
		expect(tags).toContain('rel="canonical" href="https://www.chipin242.com/c/st-jude-roof" />');
		expect(tags).toContain('application/ld+json');
		expect(tags).not.toContain('noindex');
	});

	it('marks a missing campaign noindex', async () => {
		const tags = await shareableHeadTags(
			new URL('https://www.chipin242.com/c/does-not-exist'),
			jsonFetch([])
		);
		expect(tags).toContain('name="robots" content="noindex" />');
		expect(tags).not.toContain('application/ld+json');
	});

	it('keeps the demo campaign out of search', async () => {
		const tags = await shareableHeadTags(
			new URL('https://www.chipin242.com/c/rainbow'),
			jsonFetch([])
		);
		expect(tags).toContain('noindex');
	});

	it('escapes campaign text so it cannot break out of the page head', async () => {
		const tags = await shareableHeadTags(
			new URL('https://www.chipin242.com/c/evil'),
			jsonFetch([{ ...row, title: '</title><script>alert(1)</script>' }])
		);
		expect(tags).not.toContain('<script>alert(1)');
	});

	it('swaps the shell defaults for page tags', () => {
		const shell =
			'<html><head><meta property="og:site_name" content="ChipIn" />\n<!-- social-defaults -->\n<meta property="og:title" content="Generic" />\n<!-- /social-defaults -->\n</head><body></body></html>';
		const out = injectHeadTags(shell, '<title>Specific</title>');
		expect(out).not.toContain('Generic');
		expect(out).toContain('<title>Specific</title>\n\t</head>');
		expect(out).toContain('og:site_name');
	});
});

describe('when Supabase cannot be reached', () => {
	it('does not tell search engines to drop the page', async () => {
		const prevUrl = process.env.PUBLIC_SUPABASE_URL;
		const prevKey = process.env.PUBLIC_SUPABASE_PUBLISHABLE_KEY;
		process.env.PUBLIC_SUPABASE_URL = 'https://example.supabase.co';
		process.env.PUBLIC_SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_test';
		try {
			const failing = vi.fn().mockResolvedValue(new Response('down', { status: 503 }));
			const tags = await shareableHeadTags(
				new URL('https://www.chipin242.com/c/st-jude-roof'),
				failing as unknown as typeof fetch
			);
			expect(tags).not.toContain('noindex');
			expect(tags).toContain('canonical');
		} finally {
			if (prevUrl === undefined) delete process.env.PUBLIC_SUPABASE_URL;
			else process.env.PUBLIC_SUPABASE_URL = prevUrl;
			if (prevKey === undefined) delete process.env.PUBLIC_SUPABASE_PUBLISHABLE_KEY;
			else process.env.PUBLIC_SUPABASE_PUBLISHABLE_KEY = prevKey;
		}
	});
});

describe('injected tag safety', () => {
	it('keeps $-sequences in page text literal', () => {
		const out = injectHeadTags('<html><head></head></html>', "<title>Raise $& now $' $`</title>");
		expect(out).toContain("<title>Raise $& now $' $`</title>");
	});
});
