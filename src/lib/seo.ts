/**
 * Site origin and safe JSON-LD serialization for SEO / AEO structured data.
 */
export const SITE_URL = 'https://www.chipin242.com';

export function jsonLdScript(data: Record<string, unknown>): string {
	const json = JSON.stringify(data).replace(/</g, '\\u003c');
	return `<script type="application/ld+json">${json}<` + '/script>';
}
