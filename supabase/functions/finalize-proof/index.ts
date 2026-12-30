/**
 * finalize-proof: called by the donor's browser right after a payment screenshot
 * lands in storage.
 *
 *   1. Checks the path belongs to an upload slot that has not been finalized.
 *   2. Downloads the file and identifies it by its bytes (JPEG / PNG / WebP only,
 *      8 MB max). Anything else is deleted and the slot rejected.
 *   3. Hashes the original bytes (so the same image reused on another report is
 *      flagged to the host), strips location/device metadata, and overwrites
 *      the stored file with the cleaned copy.
 *   4. Records type, size and hash via public.finalize_proof().
 *
 * It never reads the screenshot's content and never decides anything about the
 * transfer. The host does that.
 */

import { createClient } from 'npm:@supabase/supabase-js@2';
import { sha256Hex, sniffImage, stripMetadata, type ImageMime } from '../_shared/strip_metadata.ts';

const BUCKET = 'transfer-proofs';
const MAX_BYTES = 8 * 1024 * 1024;
const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const PATH_RE = new RegExp(`^${UUID}/${UUID}/${UUID}$`);

/**
 * Sites allowed to call this from a browser. ALLOWED_ORIGINS (comma-separated)
 * replaces the list if set. Vercel preview deployments of this project are
 * allowed by pattern so a PR preview can be tested against the real backend.
 */
const allowedOrigins = (
	Deno.env.get('ALLOWED_ORIGINS') ??
	'https://chipin242.com,https://www.chipin242.com,http://localhost:5173,http://localhost:4173'
)
	.split(',')
	.map((o) => o.trim())
	.filter(Boolean);
const PREVIEW_ORIGIN = /^https:\/\/chipin-[a-z0-9-]+-nardog03hotmailcoms-projects\.vercel\.app$/;

function originAllowed(origin: string): boolean {
	return allowedOrigins.includes(origin) || PREVIEW_ORIGIN.test(origin);
}

function cors(req: Request): Record<string, string> {
	const origin = req.headers.get('origin') ?? '';
	return {
		'Access-Control-Allow-Origin': originAllowed(origin) ? origin : allowedOrigins[0],
		'Access-Control-Allow-Methods': 'POST, OPTIONS',
		'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
		Vary: 'Origin'
	};
}

function json(req: Request, status: number, body: unknown): Response {
	return new Response(JSON.stringify(body), {
		status,
		headers: { ...cors(req), 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }
	});
}

/**
 * Decode and rewrite pixels so leftover payloads in the original file do not survive.
 * ImageScript is loaded only for JPEG and PNG: its Node codec crashes the Edge
 * runtime at import time, and version 1.3 cannot decode WebP.
 */
async function reencodePixels(bytes: Uint8Array, mime: ImageMime): Promise<Uint8Array> {
	if (mime === 'image/webp') return bytes;
	try {
		const { Image } = await import('npm:imagescript@1.3.0');
		const image = await Image.decode(bytes);
		if (mime === 'image/jpeg') return await image.encodeJPEG(90);
		return await image.encode();
	} catch {
		return bytes;
	}
}

Deno.serve(async (req) => {
	if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(req) });
	if (req.method !== 'POST') return json(req, 405, { error: 'method_not_allowed' });

	let path: unknown;
	try {
		({ path } = await req.json());
	} catch {
		return json(req, 400, { error: 'bad_request' });
	}
	if (typeof path !== 'string' || !PATH_RE.test(path)) {
		return json(req, 400, { error: 'bad_path' });
	}

	const admin = createClient(
		Deno.env.get('SUPABASE_URL')!,
		Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
		{ auth: { persistSession: false } }
	);

	const { data: slot, error: slotError } = await admin
		.from('report_proofs')
		.select('uploaded_at, rejected_reason')
		.eq('storage_path', path)
		.maybeSingle();
	if (slotError) return json(req, 500, { error: 'lookup_failed' });
	if (!slot) return json(req, 404, { error: 'unknown_slot' });
	if (slot.rejected_reason) return json(req, 422, { error: 'rejected' });
	if (slot.uploaded_at) return json(req, 200, { ok: true, already: true });

	const { data: file, error: downloadError } = await admin.storage.from(BUCKET).download(path);
	if (downloadError || !file) return json(req, 404, { error: 'not_uploaded' });

	const original = new Uint8Array(await file.arrayBuffer());

	async function reject(reason: string, status = 422): Promise<Response> {
		await admin.storage.from(BUCKET).remove([path as string]);
		await admin.rpc('reject_proof', { p_storage_path: path, p_reason: reason });
		return json(req, status, { error: reason });
	}

	if (original.length === 0 || original.length > MAX_BYTES) return reject('bad_size');
	const mime = sniffImage(original);
	if (!mime) return reject('not_an_image');

	let cleaned: Uint8Array;
	try {
		cleaned = await reencodePixels(stripMetadata(original, mime), mime);
	} catch {
		return reject('unreadable_image');
	}

	const sha256 = await sha256Hex(original);

	const { error: uploadError } = await admin.storage
		.from(BUCKET)
		.upload(path, cleaned, { contentType: mime, upsert: true, cacheControl: 'no-store' });
	if (uploadError) return json(req, 500, { error: 'rewrite_failed' });

	const { error: rpcError } = await admin.rpc('finalize_proof', {
		p_storage_path: path,
		p_mime_type: mime,
		p_size_bytes: cleaned.length,
		p_sha256: sha256
	});
	if (rpcError) return json(req, 500, { error: 'record_failed' });

	return json(req, 200, { ok: true });
});
