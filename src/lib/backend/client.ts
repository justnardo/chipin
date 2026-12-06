import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { backendConfig, liveMode } from './config';

let client: SupabaseClient | null = null;

/**
 * The browser's Supabase client. Created on first use, and only in live mode.
 *
 * Sessions persist so a host stays signed in between visits. Donors never sign
 * in; their access is the status token in their link, which is sent to the
 * database function and never stored by this client.
 */
export function supabase(): SupabaseClient {
	if (!liveMode) {
		throw new Error('ChipIn is running as a prototype; the live backend is not configured.');
	}
	if (!client) {
		client = createClient(backendConfig.url, backendConfig.key, {
			auth: {
				persistSession: true,
				autoRefreshToken: true,
				detectSessionInUrl: false,
				storageKey: 'chipin.auth'
			}
		});
	}
	return client;
}
