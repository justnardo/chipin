import type { SupabaseClient } from '@supabase/supabase-js';
import { describe, expect, it } from 'vitest';
import * as community from './community';

const ROW = {
	id: 's1',
	name: 'Keisha M.',
	message: 'Glad to chip in.',
	created_at: '2026-12-06T12:00:00Z',
	host_reply: null as string | null,
	host_replied_at: null as string | null,
	hidden_at: null as string | null
};

describe('mapSupport', () => {
	it('shows a note with no reply as an empty thread', () => {
		const m = community.mapSupport(ROW, 'choir');
		expect(m).toMatchObject({ id: 's1', campaignSlug: 'choir', hidden: false, replies: [] });
	});

	it("turns the host's reply into the thread's one reply", () => {
		const m = community.mapSupport(
			{ ...ROW, host_reply: 'Thank you!', host_replied_at: '2026-12-06T13:00:00Z' },
			'choir'
		);
		expect(m.replies).toEqual([
			{ id: 's1-reply', message: 'Thank you!', createdAt: '2026-12-06T13:00:00Z' }
		]);
	});

	it('marks hidden notes so the host can show them again', () => {
		expect(community.mapSupport({ ...ROW, hidden_at: '2026-12-06T14:00:00Z' }, 'c').hidden).toBe(
			true
		);
	});
});

describe('postSupport', () => {
	function fakeDb(fail = false) {
		const inserted: unknown[] = [];
		const db = {
			from: (table: string) => ({
				insert: async (row: unknown) => {
					inserted.push({ table, row });
					return { error: fail ? { message: 'new row violates row-level security' } : null };
				}
			})
		} as unknown as SupabaseClient;
		return { db, inserted };
	}

	it('posts as Anonymous when no name is given, without asking for the row back', async () => {
		const { db, inserted } = fakeDb();
		await community.postSupport(db, 'c1', '  ', '  We are with you.  ');
		expect(inserted).toEqual([
			{
				table: 'support_messages',
				row: { campaign_id: 'c1', name: 'Anonymous', message: 'We are with you.' }
			}
		]);
	});

	it('explains a refusal instead of showing database text', async () => {
		const { db } = fakeDb(true);
		await expect(community.postSupport(db, 'c1', 'Kim', 'Stay strong')).rejects.toThrow(
			'This campaign is not taking messages right now. Try again later.'
		);
	});
});
