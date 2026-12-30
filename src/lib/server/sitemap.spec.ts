import { describe, expect, it } from 'vitest';
import { buildSitemap } from './sitemap.ts';

describe('sitemap', () => {
	it('always lists the public pages', () => {
		const xml = buildSitemap([]);
		expect(xml).toContain('<loc>https://www.chipin242.com/</loc>');
		expect(xml).toContain('<loc>https://www.chipin242.com/trust</loc>');
		expect(xml).not.toContain('/admin');
	});

	it('adds public campaigns and their host profiles once', () => {
		const host = '11111111-2222-3333-4444-555555555555';
		const xml = buildSitemap([
			{ slug: 'Surgery-Fund', host_id: host, status: 'active', updated_at: '2027-01-10T12:00:00Z' },
			{ slug: 'school-trip', host_id: host, status: 'closed', updated_at: '2027-01-02T12:00:00Z' }
		]);
		expect(xml).toContain('<loc>https://www.chipin242.com/c/surgery-fund</loc>');
		expect(xml).toContain('<lastmod>2027-01-10</lastmod>');
		expect(xml.match(new RegExp(`/h/${host}`, 'g'))).toHaveLength(1);
	});

	it('skips the demo campaign and unsafe slugs', () => {
		const xml = buildSitemap([
			{ slug: 'rainbow', status: 'active' },
			{ slug: '<script>', status: 'active' }
		]);
		expect(xml).not.toContain('/c/rainbow');
		expect(xml).not.toContain('<script>');
	});
});
