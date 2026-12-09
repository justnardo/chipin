import { describe, expect, it } from 'vitest';
import { absoluteUrl, facebookHref, whatsappHref } from './share';

describe('share links', () => {
	it('makes site paths absolute', () => {
		expect(absoluteUrl('/c/choir-trip', 'https://chipin242.com')).toBe(
			'https://chipin242.com/c/choir-trip'
		);
		expect(absoluteUrl('https://chipin242.com/h/x', 'https://other.test')).toBe(
			'https://chipin242.com/h/x'
		);
	});

	it('puts the message and link in one WhatsApp text', () => {
		const href = whatsappHref('Chip in to the choir trip', 'https://chipin242.com/c/choir-trip');
		expect(href.startsWith('https://wa.me/?text=')).toBe(true);
		expect(decodeURIComponent(href.split('text=')[1])).toBe(
			'Chip in to the choir trip\nhttps://chipin242.com/c/choir-trip'
		);
	});

	it('encodes the link for Facebook', () => {
		expect(facebookHref('https://chipin242.com/c/a?b=1&c=2')).toBe(
			'https://www.facebook.com/sharer/sharer.php?u=https%3A%2F%2Fchipin242.com%2Fc%2Fa%3Fb%3D1%26c%3D2'
		);
	});
});
