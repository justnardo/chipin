/**
 * send-emails: drains the private email outbox over SMTP with ChipIn-branded
 * layouts (Warm Paper, Ink, Aquamarine, Coin Gold; Bricolage Grotesque headings).
 *
 * Rows are queued by database triggers. This function claims a batch, renders
 * each one (render.js), sends it from hello@chipin242.com through Namecheap
 * Private Email with the wordmark attached inline, and marks it sent or
 * schedules a retry (up to 5 attempts).
 *
 * Run every minute by the pg_cron job `chipin-send-emails`. The caller must
 * present the Vault secret `chipin_cron_secret`.
 *
 * Required Edge Function secrets: SMTP_USER, SMTP_PASS.
 * Optional: SMTP_HOST (mail.privateemail.com), SMTP_PORT (465), MAIL_FROM.
 */

import { createClient } from 'npm:@supabase/supabase-js@2';
import nodemailer from 'npm:nodemailer@6.9.16';
import { renderHtml, renderText } from './render.js';
import { LOGO_PNG_B64 } from './logo.js';

/** The follower unfollow link, only ever on chipin242.com. */
function unsubscribeUrl(m: Record<string, unknown>): string {
	const d = (m.data ?? {}) as Record<string, unknown>;
	const u = typeof d.unsubscribe_url === 'string' ? d.unsubscribe_url : '';
	return /^https:\/\/(www\.)?chipin242\.com\/follow\/stop\?t=[A-Za-z0-9_-]+$/.test(u) ? u : '';
}

const BATCH = 20;

Deno.serve(async (req) => {
	const given = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
	if (given.length < 32) return new Response('forbidden', { status: 403 });

	const admin = createClient(
		Deno.env.get('SUPABASE_URL')!,
		Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
		{ auth: { persistSession: false } }
	);

	const { data: allowed, error: authError } = await admin.rpc('cron_secret_ok', { p_given: given });
	if (authError || allowed !== true) return new Response('forbidden', { status: 403 });

	const user = Deno.env.get('SMTP_USER');
	const pass = Deno.env.get('SMTP_PASS');
	// Leave the queue untouched until SMTP is configured.
	if (!user || !pass)
		return Response.json({ sent: 0, error: 'smtp_not_configured' }, { status: 503 });

	const port = Number(Deno.env.get('SMTP_PORT') ?? '465');
	const transport = nodemailer.createTransport({
		host: Deno.env.get('SMTP_HOST') ?? 'mail.privateemail.com',
		port,
		secure: port === 465,
		auth: { user, pass }
	});
	const from = Deno.env.get('MAIL_FROM') ?? `ChipIn <${user}>`;

	const { data, error } = await admin.rpc('email_outbox_claim', { p_limit: BATCH });
	if (error) return Response.json({ sent: 0, error: 'claim_failed' }, { status: 500 });

	let sent = 0;
	let failed = 0;
	for (const m of (data ?? []) as Record<string, unknown>[]) {
		try {
			await transport.sendMail({
				from,
				to: m.to_email as string,
				subject: m.subject as string,
				text: renderText(m),
				html: renderHtml(m, 'cid:chipin-logo'),
				// Follower emails carry a one-click way out that mail apps show by the sender.
				...(unsubscribeUrl(m) ? { list: { unsubscribe: unsubscribeUrl(m) } } : {}),
				attachments: [
					{
						filename: 'chipin.png',
						content: LOGO_PNG_B64,
						encoding: 'base64',
						cid: 'chipin-logo',
						contentDisposition: 'inline'
					}
				]
			});
			await admin.rpc('email_outbox_mark', { p_id: m.id, p_ok: true, p_error: '' });
			sent++;
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e);
			await admin.rpc('email_outbox_mark', { p_id: m.id, p_ok: false, p_error: msg });
			failed++;
		}
	}
	transport.close();
	return Response.json({ sent, failed });
});
