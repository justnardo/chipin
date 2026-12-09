import { describe, expect, it } from 'vitest';
import {
	absoluteUrl,
	facebookHref,
	hostWhatsAppMessage,
	milestoneLine,
	reminderMessage,
	whatsappHref
} from './share';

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

describe('hostWhatsAppMessage', () => {
	const base = {
		title: 'Send the choir to Kingston',
		raised: '$3,180',
		goal: '$6,000',
		deadline: '12 days left',
		url: 'https://chipin242.com/c/choir'
	};

	it('lists each account and ends with the link', () => {
		const text = hostWhatsAppMessage({
			...base,
			accounts: [
				{
					bankName: 'RBC',
					accountName: 'St Agnes Choir',
					accountNumber: '0101 2020',
					branch: '05325',
					handle: ''
				}
			]
		});
		expect(text).toContain('*Send the choir to Kingston*');
		expect(text).toContain('12 days left.');
		expect(text).toContain('• *RBC*: St Agnes Choir, Acct 0101 2020, Branch 05325');
		expect(text.endsWith('https://chipin242.com/c/choir')).toBe(true);
	});

	it('still works with no accounts and no deadline', () => {
		const text = hostWhatsAppMessage({ ...base, deadline: '', accounts: [] });
		expect(text).toContain('Chip in here:');
		expect(text).not.toContain('days left');
	});
});

describe('reminderMessage', () => {
	it('includes the deadline when there is one', () => {
		expect(reminderMessage('Choir', 'https://x/c/choir', '3 days left')).toBe(
			'Reminder: chip in to "Choir" (3 days left)\nhttps://x/c/choir'
		);
		expect(reminderMessage('Choir', 'https://x/c/choir', '')).toBe(
			'Reminder: chip in to "Choir"\nhttps://x/c/choir'
		);
	});
});

describe('milestoneLine', () => {
	it('changes with progress', () => {
		expect(milestoneLine(0)).toMatch(/just started/);
		expect(milestoneLine(30)).toMatch(/quarter/);
		expect(milestoneLine(53)).toMatch(/halfway/);
		expect(milestoneLine(90)).toMatch(/Almost there/);
		expect(milestoneLine(100)).toMatch(/We did it/);
	});

	it('leads the host message when a percent is given', () => {
		const text = hostWhatsAppMessage({
			title: 'Choir trip',
			raised: '$3,000',
			goal: '$6,000',
			deadline: '',
			accounts: [],
			url: 'https://chipin242.com/c/choir',
			percent: 50
		});
		expect(text.split('\n')[1]).toMatch(/halfway/);
	});
});
