import type { SupabaseClient } from '@supabase/supabase-js';
import { describe, expect, it } from 'vitest';
import * as safety from './safety';

function rpcDb(responses: Record<string, unknown>, calls: { fn: string; args: unknown }[] = []) {
	return {
		rpc: async (fn: string, args: unknown) => {
			calls.push({ fn, args });
			const r = responses[fn];
			if (r instanceof Error) return { data: null, error: { message: r.message } };
			return { data: r ?? null, error: null };
		}
	} as unknown as SupabaseClient;
}

describe('checkPhoto', () => {
	const file = (type: string, size: number) => ({ type, size }) as unknown as File;

	it('needs a photo of an accepted type under 8 MB', () => {
		expect(safety.checkPhoto(null, 'selfie')).toBe('Add the selfie.');
		expect(safety.checkPhoto(file('application/pdf', 10), 'selfie')).toMatch(/JPEG, PNG or WebP/);
		expect(safety.checkPhoto(file('image/jpeg', 9 * 1024 * 1024), 'selfie')).toMatch(/over 8 MB/);
		expect(safety.checkPhoto(file('image/png', 200_000), 'selfie')).toBe('');
	});
});

describe('fetchVerification', () => {
	it('reads an approved host as verified', async () => {
		const db = rpcDb({
			host_verification_status: {
				verified: true,
				verified_at: '2026-12-06T12:00:00Z',
				latest: { status: 'approved', submitted_at: null, note: '' }
			}
		});
		const v = await safety.fetchVerification(db);
		expect(v.state).toBe('approved');
		expect(v.verified).toBe(true);
	});

	it('shows the decline note only for a declined check', async () => {
		const db = rpcDb({
			host_verification_status: {
				verified: false,
				verified_at: null,
				latest: { status: 'rejected', submitted_at: null, note: 'Photo too blurry.' }
			}
		});
		const v = await safety.fetchVerification(db);
		expect(v.state).toBe('rejected');
		expect(v.note).toBe('Photo too blurry.');
	});

	it('treats a host who never started as not verified', async () => {
		const v = await safety.fetchVerification(
			rpcDb({ host_verification_status: { verified: false, verified_at: null, latest: null } })
		);
		expect(v.state).toBe('none');
	});
});

describe('fetchAttestation', () => {
	it('falls back to the built-in wording if the server cannot answer', async () => {
		const a = await safety.fetchAttestation(rpcDb({ attestation_statement: new Error('offline') }));
		expect(a).toEqual(safety.ATTESTATION_FALLBACK);
	});
});

describe('reportCampaign', () => {
	it('trims what it sends and reports a repeat', async () => {
		const calls: { fn: string; args: unknown }[] = [];
		const db = rpcDb({ report_campaign: { received: true, duplicate: true } }, calls);
		const duplicate = await safety.reportCampaign(db, {
			slug: 'roof-abc',
			reason: 'scam_or_fraud',
			details: '  same photo as before  ',
			contact: ' '
		});
		expect(duplicate).toBe(true);
		expect(calls[0]).toEqual({
			fn: 'report_campaign',
			args: {
				p_slug: 'roof-abc',
				p_reason: 'scam_or_fraud',
				p_details: 'same photo as before',
				p_contact: ''
			}
		});
	});

	it('turns a database refusal into a sentence', async () => {
		const db = rpcDb({ report_campaign: new Error('chipin:rate_limited') });
		await expect(
			safety.reportCampaign(db, { slug: 's', reason: 'other', details: '', contact: '' })
		).rejects.toThrow('You have done that a lot today. Try again tomorrow.');
	});
});
