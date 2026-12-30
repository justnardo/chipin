import faqs from '#lib/faqs.json';

/**
 * Site origin and safe JSON-LD serialization for SEO / AEO structured data.
 */
export const SITE_URL = 'https://www.chipin242.com';

export function buildHomepageStructuredData() {
	return {
		'@context': 'https://schema.org',
		'@graph': [
			{
				'@type': 'Organization',
				'@id': `${SITE_URL}/#organization`,
				name: 'ChipIn',
				url: `${SITE_URL}/`,
				logo: `${SITE_URL}/icons/icon-512.png`,
				email: 'hello@chipin242.com',
				sameAs: ['https://www.facebook.com/chipin242'],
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
}

export function jsonLdScript(data: Record<string, unknown>): string {
	const json = JSON.stringify(data).replace(/</g, '\\u003c');
	return `<script type="application/ld+json">${json}<` + '/script>';
}
