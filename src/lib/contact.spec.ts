import { describe, expect, it } from 'vitest';
import {
	buildContactBody,
	buildContactMailto,
	buildContactSubject,
	CONTACT_EMAILS,
	getContactTopic,
	validateContactForm,
	type ContactSubmission
} from './contact';

const validInput: ContactSubmission = {
	topic: 'starting',
	name: 'Devon Rolle',
	email: 'devon@example.com',
	island: 'New Providence',
	campaignRef: 'https://chipin242.com/c/rainbow',
	message: 'Hi team, I need a quick hand setting up our church youth trip fundraiser.'
};

describe('contact helpers', () => {
	it('routes topics to the right ChipIn mailbox', () => {
		expect(getContactTopic('starting').email).toBe(CONTACT_EMAILS.general);
		expect(getContactTopic('partners').email).toBe(CONTACT_EMAILS.general);
		expect(getContactTopic('donation').email).toBe(CONTACT_EMAILS.support);
		expect(getContactTopic('safety').email).toBe(CONTACT_EMAILS.support);
	});

	it('validates name, email, and message length', () => {
		expect(validateContactForm(validInput)).toBeNull();
		expect(validateContactForm({ ...validInput, name: 'A' })).toMatch(/name/i);
		expect(validateContactForm({ ...validInput, email: 'not-an-email' })).toMatch(/email/i);
		expect(validateContactForm({ ...validInput, message: 'Too short' })).toMatch(/detail/i);
	});

	it('builds an encoded mailto URL and readable summary body', () => {
		const subject = buildContactSubject(validInput);
		expect(subject).toBe('[Starting a ChipIn] from Devon Rolle');

		const body = buildContactBody(validInput);
		expect(body).toContain('Topic: Starting a fundraiser');
		expect(body).toContain('Island: New Providence');
		expect(body).toContain('Campaign: https://chipin242.com/c/rainbow');

		const href = buildContactMailto({ ...validInput, topic: 'safety' });
		expect(href.startsWith(`mailto:${CONTACT_EMAILS.support}?subject=`)).toBe(true);
		expect(decodeURIComponent(href)).toContain('[Trust & safety] from Devon Rolle');
	});
});
