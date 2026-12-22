import { describe, expect, it } from 'vitest';
import {
	buildContactBody,
	buildContactMailto,
	buildContactSubject,
	CONTACT_EMAIL,
	getContactTopic,
	isContactTopicId,
	validateContactForm,
	type ContactSubmission
} from './contact';

const validInput: ContactSubmission = {
	topic: 'starting',
	name: 'Devon Rolle',
	email: 'devon@example.com',
	whatsapp: '(242) 555-1234',
	island: 'New Providence',
	campaignRef: 'https://chipin242.com/c/rainbow',
	message: 'Hi team, I need a quick hand setting up our church youth trip fundraiser.'
};

describe('contact helpers', () => {
	it('routes all topics to hello@chipin242.com', () => {
		expect(getContactTopic('starting').email).toBe(CONTACT_EMAIL);
		expect(getContactTopic('partners').email).toBe(CONTACT_EMAIL);
		expect(getContactTopic('donation').email).toBe(CONTACT_EMAIL);
		expect(getContactTopic('safety').email).toBe(CONTACT_EMAIL);
		expect(getContactTopic('feedback').email).toBe(CONTACT_EMAIL);
		expect(getContactTopic('other').email).toBe(CONTACT_EMAIL);
		expect(isContactTopicId('feedback')).toBe(true);
		expect(isContactTopicId('unknown')).toBe(false);
	});

	it('validates name, email, and message length', () => {
		expect(validateContactForm(validInput)).toBeNull();
		expect(validateContactForm({ ...validInput, name: 'A' })).toMatch(/name/i);
		expect(validateContactForm({ ...validInput, email: 'not-an-email' })).toMatch(/email/i);
		expect(validateContactForm({ ...validInput, message: 'Too short' })).toMatch(/detail/i);
	});

	it('builds an encoded mailto URL and includes optional WhatsApp contact in the body', () => {
		const subject = buildContactSubject(validInput);
		expect(subject).toBe('[Starting a ChipIn] from Devon Rolle');

		const body = buildContactBody(validInput);
		expect(body).toContain('Topic: Starting a fundraiser');
		expect(body).toContain('WhatsApp: (242) 555-1234');
		expect(body).toContain('Island: New Providence');
		expect(body).toContain('Campaign: https://chipin242.com/c/rainbow');

		const href = buildContactMailto({ ...validInput, topic: 'safety' });
		expect(href.startsWith(`mailto:${CONTACT_EMAIL}?subject=`)).toBe(true);
		expect(decodeURIComponent(href)).toContain('[Trust & safety] from Devon Rolle');
	});
});
