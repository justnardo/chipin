/** The in-app "what you missed" list. Emails carry the same events. */

import type { SupabaseClient } from '@supabase/supabase-js';
import { toChipInError } from './errors';

type Db = SupabaseClient;

export type AppNotification = {
	id: number;
	kind: string;
	title: string;
	body: string;
	link: string;
	read: boolean;
	createdAt: string;
};

type Row = {
	id: number;
	kind: string;
	title: string;
	body: string;
	link: string;
	read_at: string | null;
	created_at: string;
};

export function mapNotification(r: Row): AppNotification {
	return {
		id: r.id,
		kind: r.kind,
		title: r.title,
		body: r.body ?? '',
		link: r.link ?? '',
		read: r.read_at !== null,
		createdAt: r.created_at
	};
}

/** The newest notifications for the signed-in user. RLS limits it to their own. */
export async function fetchNotifications(db: Db, limit = 20): Promise<AppNotification[]> {
	const { data, error } = await db
		.from('notifications')
		.select('id, kind, title, body, link, read_at, created_at')
		.order('created_at', { ascending: false })
		.limit(limit);
	if (error) throw toChipInError(error);
	return ((data ?? []) as Row[]).map(mapNotification);
}

/** Marks the given ids read, or everything when ids is omitted. */
export async function markRead(db: Db, ids?: number[]): Promise<void> {
	const { error } = await db.rpc('mark_notifications_read', { p_ids: ids ?? null });
	if (error) throw toChipInError(error);
}

/**
 * Notification links are written by the database as site paths ("/c/slug/host").
 * Anything else (a full URL, a protocol-relative path) is dropped rather than
 * followed, so a notification can never send someone off-site.
 */
export function safeLink(link: string): string {
	return /^\/(?!\/)[\w\-./?=&#%]*$/.test(link) ? link : '';
}
