/**
 * purge-proofs: deletes payment screenshots that are past their retention.
 *
 * A screenshot is kept for 30 days after the host's first decision on its report
 * (received, partly received, not found, or closed by an admin), then deleted.
 * Upload slots never used, and rejected uploads, are cleaned up too. The report
 * keeps an emptied proof row so the host can still see a screenshot existed.
 *
 * Run daily from Supabase Cron (see docs/BACKEND.md). Requires the CRON_SECRET
 * bearer token; it is not callable by app users.
 */

import { createClient } from 'npm:@supabase/supabase-js@2';

const BUCKET = 'transfer-proofs';
const BATCH = 200;
const MAX_BATCHES = 20;

function sameSecret(a: string, b: string): boolean {
	if (a.length !== b.length) return false;
	let diff = 0;
	for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
	return diff === 0;
}

Deno.serve(async (req) => {
	const secret = Deno.env.get('CRON_SECRET') ?? '';
	const given = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
	if (secret.length < 32 || !sameSecret(given, secret)) {
		return new Response('forbidden', { status: 403 });
	}

	const admin = createClient(
		Deno.env.get('SUPABASE_URL')!,
		Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
		{ auth: { persistSession: false } }
	);

	let purged = 0;
	for (let batch = 0; batch < MAX_BATCHES; batch++) {
		const { data: due, error } = await admin.rpc('proofs_due_for_purge', { p_limit: BATCH });
		if (error) return Response.json({ purged, error: 'list_failed' }, { status: 500 });
		const rows = (due ?? []) as { id: string; storage_path: string }[];
		if (rows.length === 0) break;

		// Missing files are fine: never-used slots have nothing to delete.
		const { error: removeError } = await admin.storage
			.from(BUCKET)
			.remove(rows.map((r) => r.storage_path));
		if (removeError) return Response.json({ purged, error: 'remove_failed' }, { status: 500 });

		for (const row of rows) {
			const { error: markError } = await admin.rpc('mark_proof_purged', { p_id: row.id });
			if (markError) return Response.json({ purged, error: 'mark_failed' }, { status: 500 });
			purged++;
		}
		if (rows.length < BATCH) break;
	}

	return Response.json({ purged });
});
