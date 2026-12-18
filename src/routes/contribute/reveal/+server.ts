import { json } from '@sveltejs/kit';
import { PUBLIC_SUPABASE_URL } from '$app/env/public';
import { REVEAL_IP_SALT, SUPABASE_SERVICE_ROLE_KEY } from '$app/env/private';
import { createClient } from '@supabase/supabase-js';
import { createHash } from 'node:crypto';
import { revealAllowed } from '#lib/server/rate-limit.ts';
import type { RequestHandler } from './$types';

const SLUG = /^[a-z0-9](?:[a-z0-9-]{1,58}[a-z0-9])$/;

function hashIp(ip: string, salt: string): string {
	return createHash('sha256').update(`${salt}:${ip}`).digest('hex');
}

/**
 * Gated receiving-account reveal (threat model Option B).
 *
 * The browser never calls reveal_receiving_accounts directly. This route rate
 * limits by IP, asks the database with the service role, and returns
 * Cache-Control: private, no-store so a shared cache cannot keep account numbers.
 */
export const POST: RequestHandler = async ({ request, getClientAddress }) => {
	const url = PUBLIC_SUPABASE_URL;
	const service = SUPABASE_SERVICE_ROLE_KEY;
	const salt = REVEAL_IP_SALT || SUPABASE_SERVICE_ROLE_KEY;
	if (!url || !service) {
		return json({ error: 'reveal_unavailable' }, { status: 503 });
	}

	let slug: string;
	try {
		const body = (await request.json()) as { slug?: unknown };
		slug = typeof body.slug === 'string' ? body.slug.trim().toLowerCase() : '';
	} catch {
		return json({ error: 'bad_request' }, { status: 400 });
	}
	if (!SLUG.test(slug)) {
		return json({ error: 'bad_slug' }, { status: 400 });
	}

	const ip = getClientAddress();
	const ipHash = hashIp(ip, salt);
	if (!revealAllowed(`${ipHash}:${slug}`)) {
		return json(
			{ error: 'rate_limited' },
			{ status: 429, headers: { 'Cache-Control': 'private, no-store' } }
		);
	}

	const db = createClient(url, service, { auth: { persistSession: false } });
	const { data, error } = await db.rpc('reveal_receiving_accounts', {
		p_slug: slug,
		p_ip_hash: ipHash
	});
	if (error) {
		const code = error.message.match(/chipin:([a-z_]+)/)?.[1] ?? 'reveal_failed';
		const status = code === 'rate_limited' ? 429 : code === 'campaign_not_open' ? 404 : 400;
		return json({ error: code }, { status, headers: { 'Cache-Control': 'private, no-store' } });
	}

	return json(data, { headers: { 'Cache-Control': 'private, no-store' } });
};
