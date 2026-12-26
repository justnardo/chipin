import type { SupabaseClient } from '@supabase/supabase-js';
import QRCode from 'qrcode';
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
	// Remove any abandoned unverified TOTP factors so re-opening setup never fails with 422.
	const existing = await db.auth.mfa.listFactors();
	if (!existing.error && existing.data) {
		const stale = existing.data.all.filter(
			(f) => f.factor_type === 'totp' && f.status === 'unverified'
		);
		for (const f of stale) {
			await db.auth.mfa.unenroll({ factorId: f.id });
		}
	}

	const { data, error } = await db.auth.mfa.enroll({
		factorType: 'totp',
		friendlyName: `ChipIn Admin ${Date.now().toString().slice(-4)}`
	});
	if (error || !data)
		throw new ChipInError('mfa_enroll_failed', 'Could not start authenticator setup.');

	let qr = data.totp.qr_code;
	if (data.totp.uri) {
		try {
			qr = await QRCode.toDataURL(data.totp.uri, {
				width: 220,
				margin: 1,
				color: { dark: '#0c1b1a', light: '#ffffff' }
			});
		} catch {
			// Fall back to Supabase's inline SVG data URI.
		}
	}

	return { factorId: data.id, qr, secret: data.totp.secret };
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
