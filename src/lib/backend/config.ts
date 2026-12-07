/**
 * Whether this build talks to the live Supabase backend or runs the
 * localStorage prototype.
 *
 * Live mode needs both values. With either missing the app stays a prototype,
 * so a preview deploy without secrets can never half-connect and mix real
 * reports with fictional ones.
 */

const url = (import.meta.env.PUBLIC_SUPABASE_URL ?? '').trim();
const key = (import.meta.env.PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '').trim();

export const backendConfig = { url, key } as const;

export const liveMode: boolean = url.length > 0 && key.length > 0;

/** Storage bucket for donor payment screenshots (see supabase/migrations). */
export const PROOF_BUCKET = 'transfer-proofs';
