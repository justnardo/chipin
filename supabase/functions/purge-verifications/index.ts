/**
 * purge-verifications: deletes host ID and selfie photos once they are no
 * longer needed.
 *
 * Photos are deleted as soon as a reviewer approves or rejects (purge_after is
 * set to the decision time), and upload slots that were never submitted are
 * cleaned up an hour after they expire. The verification row stays, with its
 * decision and note, as the record; only the images go.
 *
 * Run every 5 minutes by the pg_cron job `chipin-purge-verifications`. The
 * caller must present the Vault secret `chipin_cron_secret`.
 */

import { createClient } from 'npm:@supabase/supabase-js@2';

const BUCKET = 'host-verifications';
const BATCH = 100;
const MAX_BATCHES = 10;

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

	let purged = 0;
	for (let batch = 0; batch < MAX_BATCHES; batch++) {
		const { data: due, error } = await admin.rpc('verification_files_due_for_purge', {
			p_limit: BATCH
		});
		if (error) return Response.json({ purged, error: 'list_failed' }, { status: 500 });
		const rows = (due ?? []) as { id: string; paths: string[] }[];
		if (rows.length === 0) break;

		// Missing files are fine: a host may never have uploaded both photos.
		const { error: removeError } = await admin.storage
			.from(BUCKET)
			.remove(rows.flatMap((r) => r.paths));
		if (removeError) return Response.json({ purged, error: 'remove_failed' }, { status: 500 });

		for (const row of rows) {
			const { error: markError } = await admin.rpc('mark_verification_purged', { p_id: row.id });
			if (markError) return Response.json({ purged, error: 'mark_failed' }, { status: 500 });
			purged++;
		}
		if (rows.length < BATCH) break;
	}

	return Response.json({ purged });
});
