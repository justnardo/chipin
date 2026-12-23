import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { renderHtml, renderText } from './render.js';

describe('send-emails renderer', () => {
	it('renders branded HTML and text for gift confirmation with progress bar and share buttons', () => {
		const msg = {
			kind: 'gift_confirmed',
			subject: 'Your $100.00 gift was confirmed',
			text_body: 'Rainbow Community Centre confirmed receiving your transfer.',
			cta_label: 'View campaign',
			cta_url: 'https://www.chipin242.com/c/rainbow',
			data: {
				headline: 'Thank you for chipping in!',
				amount_cents: 10_000,
				donor_name: 'Keisha M.',
				transfer_date: '2026-12-20',
				campaign_title: 'Reopen the Rainbow Community Centre',
				campaign_url: 'https://www.chipin242.com/c/rainbow',
				raised_cents: 524_000,
				goal_cents: 800_000
			}
		};

		const html = renderHtml(msg, 'cid:chipin-logo');
		expect(html).toContain('cid:chipin-logo');
		expect(html).toContain('Thank you');
		expect(html).toContain('$100.00');
		expect(html).toContain('66% of $8,000.00');
		expect(html).toContain('https://www.chipin242.com/c/rainbow');
		expect(html).toContain('WhatsApp');
		expect(html).toContain('ChipIn never holds donations.');

		const text = renderText(msg);
		expect(text).toContain('Amount: $100.00');
		expect(text).toContain('View campaign: https://www.chipin242.com/c/rainbow');
	});

	it('renders cohost_joined and campaign_withdrawn with dedicated eyebrows', () => {
		const cohost = renderHtml({
			kind: 'cohost_joined',
			subject: 'A co-host joined your fundraiser',
			text_body: 'Devon joined as a co-host.',
			cta_label: 'Open host dashboard',
			cta_url: 'https://chipin242.com/c/rainbow/host'
		});
		expect(cohost).toContain('New co-host');

		const withdrawn = renderHtml({
			kind: 'campaign_withdrawn',
			subject: 'Campaign withdrawn',
			text_body: 'This campaign has been withdrawn.',
			cta_label: 'View dashboard',
			cta_url: 'https://chipin242.com/host'
		});
		expect(withdrawn).toContain('Campaign withdrawn');

		const digest = renderHtml({
			kind: 'host_daily_digest',
			subject: '2 transfers waiting for your confirmation',
			text_body: 'Check your bank statement and mark what arrived.',
			cta_label: 'Review waiting transfers',
			cta_url: 'https://chipin242.com/c/rainbow/host',
			data: {
				amount_cents: 35_000,
				campaign_title: 'Reopen the Rainbow Community Centre',
				raised_cents: 524_000,
				goal_cents: 800_000
			}
		});
		expect(digest).toContain('Daily digest');
		expect(digest).toContain('$350.00');

		const signup = renderHtml({
			kind: 'admin_new_signup',
			subject: 'New ChipIn signup: host@example.com',
			text_body: 'host@example.com just created a ChipIn account.',
			cta_label: 'Open Admin Overview',
			cta_url: 'https://chipin242.com/admin'
		});
		expect(signup).toContain('New signup');

		const published = renderHtml({
			kind: 'admin_campaign_published',
			subject: 'Campaign published: "Youth Choir"',
			text_body: 'Youth Choir is now live on ChipIn.',
			cta_label: 'View live campaign',
			cta_url: 'https://chipin242.com/c/youth-choir',
			data: {
				campaign_title: 'Youth Choir',
				raised_cents: 0,
				goal_cents: 500_000
			}
		});
		expect(published).toContain('Campaign live');
	});

	it('drops unsafe or lookalike external CTA URLs', () => {
		const html = renderHtml({
			kind: 'campaign_live',
			subject: 'Your campaign is live',
			text_body: 'Share it with your community.',
			cta_label: 'Open campaign',
			cta_url: 'https://chipin242.com.evil.example/c/phish',
			data: {
				campaign_url: 'javascript:alert(1)'
			}
		});
		expect(html).not.toContain('evil.example');
		expect(html).not.toContain('javascript:');
	});

	it('keeps all Supabase Auth HTML templates branded with ChipIn palette and code-only OTP placeholders', () => {
		const templatesDir = resolve(process.cwd(), 'supabase/templates');
		const cases = [
			{ file: 'magic_link.html', tokens: ['{{ .Token }}'] },
			{ file: 'reauthentication.html', tokens: ['{{ .Token }}'] },
			{ file: 'confirmation.html', tokens: ['{{ .Token }}'] },
			{ file: 'email_change.html', tokens: ['{{ .Token }}', '{{ .NewEmail }}'] }
		];

		for (const c of cases) {
			const content = readFileSync(resolve(templatesDir, c.file), 'utf8');
			const lower = content.toLowerCase();
			expect(lower).toContain('#fbf7ee');
			expect(lower).toContain('#05a39b');
			expect(lower).toContain('#f2b01e');
			expect(content).toContain('ChipIn never holds donations.');
			expect(content).not.toContain('{{ .ConfirmationURL }}');
			for (const token of c.tokens) {
				expect(content).toContain(token);
			}
		}
	});
});
