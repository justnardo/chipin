/**
 * Campaign updates and words of support, on the live tables.
 *
 * Row-level security does the gatekeeping: anyone can read updates and
 * visible notes on a public campaign and leave a note on an active one; only
 * the campaign's host can post updates, reply to a note, or hide one. Inserts
 * ask for nothing back, so a visitor's write never depends on also being
 * allowed to read the row.
 */

import type { SupabaseClient } from '@supabase/supabase-js';
import type { CampaignUpdate } from '#lib/prototype/updates.ts';
import type { SupportMessage } from '#lib/prototype/support.ts';
import { ChipInError, toChipInError } from './errors';

type Db = SupabaseClient;

/** A note as the host sees it: hidden ones stay listed so they can be shown again. */
export type LiveSupportMessage = SupportMessage & { hidden: boolean };

type UpdateRow = { id: string; title: string; body: string; created_at: string };

type SupportRow = {
	id: string;
	name: string;
	message: string;
	created_at: string;
	host_reply: string | null;
	host_replied_at: string | null;
	hidden_at: string | null;
};

export async function fetchUpdates(
	db: Db,
	campaignId: string,
	campaignSlug: string
): Promise<CampaignUpdate[]> {
	const { data, error } = await db
		.from('campaign_updates')
		.select('id, title, body, created_at')
		.eq('campaign_id', campaignId)
		.order('created_at', { ascending: false })
		.limit(50);
	if (error) throw toChipInError(error);
	return ((data ?? []) as UpdateRow[]).map((u) => ({
		id: u.id,
		campaignSlug,
		title: u.title,
		body: u.body,
		createdAt: u.created_at
	}));
}

export async function postUpdate(
	db: Db,
	campaignId: string,
	title: string,
	body: string
): Promise<void> {
	const { error } = await db
		.from('campaign_updates')
		.insert({ campaign_id: campaignId, title: title.trim(), body: body.trim() });
	if (error) {
		throw new ChipInError('update_refused', 'Only the campaign host can post updates.');
	}
}

export function mapSupport(row: SupportRow, campaignSlug: string): LiveSupportMessage {
	return {
		id: row.id,
		campaignSlug,
		name: row.name,
		message: row.message,
		createdAt: row.created_at,
		hidden: row.hidden_at !== null,
		replies: row.host_reply
			? [
					{
						id: `${row.id}-reply`,
						message: row.host_reply,
						createdAt: row.host_replied_at ?? row.created_at
					}
				]
			: []
	};
}

export async function fetchSupport(
	db: Db,
	campaignId: string,
	campaignSlug: string
): Promise<LiveSupportMessage[]> {
	const { data, error } = await db
		.from('support_messages')
		.select('id, name, message, created_at, host_reply, host_replied_at, hidden_at')
		.eq('campaign_id', campaignId)
		.order('created_at', { ascending: false })
		.limit(100);
	if (error) throw toChipInError(error);
	return ((data ?? []) as SupportRow[]).map((r) => mapSupport(r, campaignSlug));
}

export async function postSupport(
	db: Db,
	campaignId: string,
	name: string,
	message: string
): Promise<void> {
	const { error } = await db.from('support_messages').insert({
		campaign_id: campaignId,
		name: (name.trim() || 'Anonymous').slice(0, 60),
		message: message.trim().slice(0, 600)
	});
	if (error) {
		throw new ChipInError(
			'support_refused',
			'This campaign is not taking messages right now. Try again later.'
		);
	}
}

/** The host's one public thank-you under a note. Sending again replaces it. */
export async function replyToSupport(db: Db, id: string, reply: string): Promise<void> {
	const { error } = await db
		.from('support_messages')
		.update({ host_reply: reply.trim().slice(0, 600), host_replied_at: new Date().toISOString() })
		.eq('id', id);
	if (error) throw new ChipInError('reply_refused', 'Your reply did not save. Try again.');
}

/** Hide a note from the public page, or show it again. The host still sees it. */
export async function setSupportHidden(db: Db, id: string, hidden: boolean): Promise<void> {
	const { error } = await db
		.from('support_messages')
		.update({ hidden_at: hidden ? new Date().toISOString() : null })
		.eq('id', id);
	if (error) throw new ChipInError('hide_refused', 'That did not save. Try again.');
}
