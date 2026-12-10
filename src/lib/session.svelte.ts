/**
 * Who is signed in, for the header and menu.
 *
 * One shared, reactive record rather than each page asking the database: the
 * menu shows the host's face, their unread count and how many gifts are
 * waiting, and all of that should change everywhere the moment they sign in,
 * sign out or confirm a gift.
 */
import { browser } from '$app/env';
import { supabase } from '#lib/backend/client.ts';
import { liveMode } from '#lib/backend/config.ts';
import { loadMyProfile, type MyHostProfile } from '#lib/data/index.ts';

export const session = $state<{ ready: boolean; signedIn: boolean; me: MyHostProfile | null }>({
	ready: !liveMode,
	signedIn: false,
	me: null
});

let started = false;

/** Re-read the profile and counts. Call after anything that changes them. */
export async function refreshSession(): Promise<void> {
	if (!browser || !liveMode) return;
	try {
		const { data } = await supabase().auth.getSession();
		session.signedIn = Boolean(data.session);
		session.me = data.session ? await loadMyProfile() : null;
	} catch {
		session.me = null;
	} finally {
		session.ready = true;
	}
}

/** Idempotent: the first header to mount starts listening for sign-in changes. */
export function startSession(): void {
	if (started || !browser || !liveMode) return;
	started = true;
	void refreshSession();
	supabase().auth.onAuthStateChange((event) => {
		if (event === 'SIGNED_IN' || event === 'SIGNED_OUT' || event === 'USER_UPDATED') {
			void refreshSession();
		}
	});
}
