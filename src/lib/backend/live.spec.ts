import type { SupabaseClient } from '@supabase/supabase-js';
import { describe, expect, it } from 'vitest';
import { friendlyMessage } from './errors';
import * as live from './live';
import {
	editedFieldsFromServer,
	editedFieldsToServer,
	mapHostReport,
	type HostReportJson
} from './mappers';

type Call = { kind: string; name: string; args?: unknown };

/**
 * A stand-in for the Supabase client that records every call. Answers come from
 * `rpc` (keyed by function name) and the `upload` / `invoke` switches.
 */
function fakeDb(
	opts: {
		rpc?: Record<string, { data?: unknown; error?: { message: string } }>;
		uploadFails?: boolean;
		finalizeFails?: boolean;
	} = {}
) {
	const calls: Call[] = [];
	const db = {
		rpc: async (name: string, args: unknown) => {
			calls.push({ kind: 'rpc', name, args });
			const answer = opts.rpc?.[name] ?? { data: null };
			return { data: answer.data ?? null, error: answer.error ?? null };
		},
		storage: {
			from: (bucket: string) => ({
				upload: async (path: string) => {
					calls.push({ kind: 'upload', name: bucket, args: path });
					return { data: null, error: opts.uploadFails ? { message: 'denied' } : null };
				},
				createSignedUrl: async (path: string, seconds: number) => {
					calls.push({ kind: 'sign', name: bucket, args: { path, seconds } });
					return { data: { signedUrl: `https://signed/${path}` }, error: null };
				}
			})
		},
		functions: {
			invoke: async (name: string, init: unknown) => {
				calls.push({ kind: 'invoke', name, args: init });
				return { data: null, error: opts.finalizeFails ? { message: 'rejected' } : null };
			}
		}
	};
	return { db: db as unknown as SupabaseClient, calls };
}

const INPUT: live.DonorReportInput = {
	slug: 'rainbow-centre',
	pledgeCents: 10_000,
	reportedCents: 10_000,
	transferDate: '2026-12-05',
	senderBankId: 'rbc',
	recipientAccountId: '379f6526-8756-4988-92a7-3efcefc28330',
	bankReference: 'TRX-88231',
	contact: '',
	donorName: 'Kendra',
	source: 'screenshot',
	extracted: { amountCents: 9500, recipientTail: '5678' },
	editedFields: ['reportInput'],
	submitKey: 'submit-key-0001',
	statusToken: 'browser-made-token-browser-made-01'
};

const SUBMITTED = {
	report_id: 'r1',
	status_token: 'tok_tok_tok_tok_tok_tok_tok_tok_',
	screenshot_upload_path: 'c/r1/p1'
};

describe('submitReport', () => {
	it('calls submit_report with the database argument names and server field names', async () => {
		const { db, calls } = fakeDb({ rpc: { submit_report: { data: SUBMITTED } } });
		await live.submitReport(db, INPUT, null);
		const call = calls.find((c) => c.name === 'submit_report')!;
		expect(call.args).toMatchObject({
			p_slug: 'rainbow-centre',
			p_reported_cents: 10_000,
			p_recipient_account_id: INPUT.recipientAccountId,
			p_submit_key: 'submit-key-0001',
			p_source: 'screenshot',
			p_edited_fields: ['amount'],
			p_with_screenshot: false,
			p_extracted: { amount_cents: 9500, recipient_tail: '5678' },
			p_status_token: 'browser-made-token-browser-made-01'
		});
	});

	it('makes status tokens the database accepts', () => {
		const a = live.newStatusToken();
		const b = live.newStatusToken();
		expect(a).toMatch(/^[A-Za-z0-9_-]{32}$/);
		expect(a).not.toBe(b);
	});

	it('uploads the screenshot into the path it was given, then finalizes it', async () => {
		const { db, calls } = fakeDb({ rpc: { submit_report: { data: SUBMITTED } } });
		const file = new File([new Uint8Array([0xff, 0xd8, 0xff])], 's.jpg', { type: 'image/jpeg' });
		const result = await live.submitReport(db, INPUT, file);
		expect(result.screenshotError).toBeNull();
		expect(calls.find((c) => c.kind === 'upload')).toMatchObject({
			name: 'transfer-proofs',
			args: 'c/r1/p1'
		});
		expect(calls.find((c) => c.kind === 'invoke')).toMatchObject({
			name: 'finalize-proof',
			args: { body: { path: 'c/r1/p1' } }
		});
	});

	it('keeps the report when only the screenshot fails, and says so', async () => {
		const { db } = fakeDb({ rpc: { submit_report: { data: SUBMITTED } }, finalizeFails: true });
		const file = new File([new Uint8Array([1])], 's.png', { type: 'image/png' });
		const result = await live.submitReport(db, INPUT, file);
		expect(result.statusToken).toBe(SUBMITTED.status_token);
		expect(result.screenshotError).toMatch(/could not be processed/);
	});

	it('turns a database refusal into a plain sentence', async () => {
		const { db } = fakeDb({
			rpc: { submit_report: { error: { message: 'chipin:campaign_not_open' } } }
		});
		await expect(live.submitReport(db, INPUT, null)).rejects.toMatchObject({
			code: 'campaign_not_open',
			message: 'This campaign is not taking contributions right now.'
		});
	});
});

describe('runHostAction', () => {
	it('records a receipt with a fresh idempotency key each time', async () => {
		const { db, calls } = fakeDb();
		await live.runHostAction(db, 'r1', {
			kind: 'record',
			amountCents: 9500,
			method: 'amount_date'
		});
		await live.runHostAction(db, 'r1', { kind: 'record', amountCents: 500, method: 'amount_date' });
		const records = calls.filter((c) => c.name === 'host_mark_received');
		expect(records).toHaveLength(2);
		const keys = records.map((c) => (c.args as { p_idempotency_key: string }).p_idempotency_key);
		expect(new Set(keys).size).toBe(2);
		expect(records[0].args).toMatchObject({ p_report_id: 'r1', p_amount_cents: 9500 });
	});

	it('reuses the key it is given, so a retried command is recognised', async () => {
		const { db, calls } = fakeDb();
		const action = { kind: 'record', amountCents: 9500, method: 'amount_date' } as const;
		await live.runHostAction(db, 'r1', action, 'same-key-0001');
		await live.runHostAction(db, 'r1', action, 'same-key-0001');
		const keys = calls
			.filter((c) => c.name === 'host_mark_received')
			.map((c) => (c.args as { p_idempotency_key: string }).p_idempotency_key);
		expect(keys).toEqual(['same-key-0001', 'same-key-0001']);
	});

	it('sends a default reason for "not found", since the database requires one', async () => {
		const { db, calls } = fakeDb();
		await live.runHostAction(db, 'r1', { kind: 'not_found' });
		const call = calls.find((c) => c.name === 'host_mark_not_found')!;
		expect((call.args as { p_reason: string }).p_reason.length).toBeGreaterThan(10);
	});

	it('routes void and correct to the match, not the report', async () => {
		const { db, calls } = fakeDb();
		await live.runHostAction(db, 'r1', { kind: 'void', allocationId: 'm1', reason: 'Wrong donor' });
		await live.runHostAction(db, 'r1', {
			kind: 'correct',
			allocationId: 'm2',
			amountCents: 10_000,
			reason: 'Statement says $100',
			method: 'amount_date'
		});
		expect(calls.find((c) => c.name === 'host_void_match')?.args).toMatchObject({
			p_match_id: 'm1'
		});
		expect(calls.find((c) => c.name === 'host_correct_match')?.args).toMatchObject({
			p_match_id: 'm2',
			p_amount_cents: 10_000
		});
	});
});

describe('screenshotUrl', () => {
	it('asks for a 60-second link and nothing longer', async () => {
		const { db, calls } = fakeDb();
		const url = await live.screenshotUrl(db, 'c/r1/p1');
		expect(url).toBe('https://signed/c/r1/p1');
		expect(calls.find((c) => c.kind === 'sign')?.args).toEqual({ path: 'c/r1/p1', seconds: 60 });
	});
});

describe('mappers', () => {
	it('round-trips edited field names between the form and the database', () => {
		const server = editedFieldsToServer(['reportInput', 'transferDate', 'bankReference', 'nope']);
		expect(server).toEqual(['amount', 'transfer_date', 'reference']);
		expect(editedFieldsFromServer(server)).toEqual([
			'reportInput',
			'transferDate',
			'bankReference'
		]);
	});

	it('maps a host report, keeping checks and resolving the receiving bank', () => {
		const json: HostReportJson = {
			id: 'r1',
			campaign_id: 'c1',
			status: 'partially_matched',
			pledge_cents: 10_000,
			reported_cents: 10_000,
			matched_cents: 9500,
			transfer_date: '2026-12-05',
			bank_reference: 'TRX-88231',
			note: '',
			contact: '',
			donor_display_name: 'Kendra',
			sender_bank_id: 'rbc',
			recipient_account_id: 'a1',
			recipient_tail: '5678',
			source: 'screenshot',
			extracted: {},
			edited_fields: ['amount'],
			clarification_question: '',
			clarification_reply: '',
			not_found_reason: '',
			created_at: '2026-12-06T12:00:00Z',
			decided_at: '2026-12-06T13:00:00Z',
			checks: [{ key: 'amount', result: 'warn', label: 'Amount', detail: 'Differs' }],
			matches: [
				{
					id: 'm1',
					amount_cents: 9500,
					status: 'active',
					method: 'amount_date',
					note: '',
					void_reason: '',
					correction_of: null,
					created_at: '2026-12-06T13:00:00Z',
					voided_at: null
				}
			],
			proofs: [
				{
					id: 'p1',
					storage_path: 'c1/r1/p1',
					uploaded_at: '2026-12-06T12:01:00Z',
					processed: true,
					purge_after: null,
					purged_at: null
				}
			]
		};
		const view = mapHostReport(json, 'rainbow-centre', [
			{ id: 'a1', bankId: 'bob', accountName: 'X', accountNumber: '1', branch: '', handle: '' }
		]);
		expect(view.recipientBankId).toBe('bob');
		expect(view.statusToken).toBe('');
		expect(view.allocations[0]).toMatchObject({ id: 'm1', amountCents: 9500, status: 'active' });
		expect(view.checks?.[0].result).toBe('warn');
		expect(view.proofs?.[0].storagePath).toBe('c1/r1/p1');
		expect(view.editedFields).toEqual(['reportInput']);
	});

	it('never shows raw database errors to people', () => {
		expect(friendlyMessage({ message: 'relation "transfer_reports" does not exist' })).toBe(
			'Something went wrong. Check your connection and try again.'
		);
	});
});
