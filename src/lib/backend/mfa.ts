import type { SupabaseClient } from '@supabase/supabase-js';
import { ChipInError, toChipInError } from './errors';

type Db = SupabaseClient;

export type MfaState = 'ready' | 'enroll' | 'challenge';

export async function reviewerMfaState(db: Db): Promise<MfaState> {
	const { data, error } = await db.auth.mfa.getAuthenticatorAssuranceLevel();
	if (error) throw toChipInError(error);
	if (data.currentLevel === 'aal2') return 'ready';
	if (data.nextLevel === 'aal2') return 'challenge';
	return 'enroll';
}

export async function startTotpEnroll(
	db: Db
): Promise<{ factorId: string; qr: string; secret: string }> {
	const { data, error } = await db.auth.mfa.enroll({ factorType: 'totp' });
	if (error || !data)
		throw new ChipInError('mfa_enroll_failed', 'Could not start authenticator setup.');
	return { factorId: data.id, qr: data.totp.qr_code, secret: data.totp.secret };
}

export async function verifyTotp(db: Db, factorId: string, code: string): Promise<void> {
	const challenge = await db.auth.mfa.challenge({ factorId });
	if (challenge.error || !challenge.data) {
		throw new ChipInError('mfa_challenge_failed', 'Could not start the authenticator check.');
	}
	const verify = await db.auth.mfa.verify({
		factorId,
		challengeId: challenge.data.id,
		code: code.trim()
	});
	if (verify.error) {
		throw new ChipInError(
			'bad_mfa_code',
			'That authenticator code did not work. Try the latest one.'
		);
	}
}

export async function firstTotpFactorId(db: Db): Promise<string | null> {
	const { data, error } = await db.auth.mfa.listFactors();
	if (error) throw toChipInError(error);
	return data.totp.find((factor) => factor.status === 'verified')?.id ?? data.totp[0]?.id ?? null;
}
