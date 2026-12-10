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

describe('verification review and bank-name match', () => {
	it('maps receiving account IDs and organisation fields from admin_list_verifications', async () => {
		const db = rpcDb({
			admin_list_verifications: [
				{
					id: 'ver-1',
					host_id: 'host-1',
					host_name: 'St. Jude Parish',
					host_email: 'parish@example.bs',
					host_phone: '242-555-0100',
					id_type: 'passport',
					verification_kind: 'organisation',
					org_name: 'St. Jude Parish',
					org_doc_path: 'host-1/ver-1/org-abc',
					receiving_account_names: ['St. Jude Parish Relief Fund'],
					receiving_account_ids: ['acct-1', 'acct-2'],
					status: 'pending',
					id_path: 'host-1/ver-1/id-abc',
					selfie_path: 'host-1/ver-1/selfie-abc',
					submitted_at: '2026-12-10T10:00:00Z',
					agent_grade: null,
					live_campaigns: 1
				}
			]
		});
		const rows = await safety.fetchVerificationQueue(db);
		expect(rows).toHaveLength(1);
		expect(rows[0].verificationKind).toBe('organisation');
		expect(rows[0].orgName).toBe('St. Jude Parish');
		expect(rows[0].receivingAccountNames).toEqual(['St. Jude Parish Relief Fund']);
		expect(rows[0].receivingAccountIds).toEqual(['acct-1', 'acct-2']);
	});

	it('forwards reviewed account IDs when approving with bank-name match', async () => {
		const calls: { fn: string; args: unknown }[] = [];
		const db = rpcDb({ review_verification: { status: 'approved' } }, calls);
		await safety.decideVerification(db, 'ver-1', 'approve', '  looks good  ', true, [
			'acct-1',
			'acct-2'
		]);
		expect(calls[0]).toEqual({
			fn: 'review_verification',
			args: {
				p_verification_id: 'ver-1',
				p_decision: 'approve',
				p_note: 'looks good',
				p_bank_name_matched: true,
				p_reviewed_account_ids: ['acct-1', 'acct-2']
			}
		});
	});

	it('calls admin_set_campaign_bank_match with reviewed account IDs and maps stale account errors', async () => {
		const calls: { fn: string; args: unknown }[] = [];
		const db = rpcDb({ admin_set_campaign_bank_match: true }, calls);
		const matched = await safety.setCampaignBankMatch(db, 'camp-1', true, ['acct-1']);
		expect(matched).toBe(true);
		expect(calls[0]).toEqual({
			fn: 'admin_set_campaign_bank_match',
			args: {
				p_campaign_id: 'camp-1',
				p_matched: true,
				p_reviewed_account_ids: ['acct-1']
			}
		});

		const staleDb = rpcDb({
			admin_set_campaign_bank_match: new Error('chipin:accounts_changed_since_review')
		});
		await expect(safety.setCampaignBankMatch(staleDb, 'camp-1', true, ['acct-1'])).rejects.toThrow(
			/Receiving accounts changed since you loaded this check/
		);
	});
});
