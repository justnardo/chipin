/**
 * purge-proofs: deletes payment screenshots that are past their retention.
 *
 * A screenshot is kept for 30 days after the host's first decision on its report
 * (received, partly received, not found, or closed by an admin), then deleted.
 * Upload slots never used, and rejected uploads, are cleaned up too. The report
 * keeps an emptied proof row so the host can still see a screenshot existed.
 *
 * Run daily by a pg_cron job (see docs/BACKEND.md). The caller must present the
 * secret stored in Supabase Vault as `chipin_cron_secret`; the check happens in
 * the database (public.cron_secret_ok), so the secret is never an environment
 * variable someone has to copy around. Not callable by app users.
 */

import { createClient } from 'npm:@supabase/supabase-js@2';

const BUCKET = 'transfer-proofs';
const BATCH = 200;
const MAX_BATCHES = 20;

Deno.serve(async (req) => {
	const given = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
	if (given.length < 32) return new Response('forbidden', { status: 403 });

	const admin = createClient(
		Deno.env.get('SUPABASE_URL')!,
		Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
		{ auth: { persistSession: false } }
	);

	const { data: allowed, error: authError } = await admin.rpc('cron_secret_ok', {
		p_given: given
	});
	if (authError || allowed !== true) return new Response('forbidden', { status: 403 });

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
