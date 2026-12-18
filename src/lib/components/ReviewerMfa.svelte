<script lang="ts">
	/**
	 * Reviewers must reach AAL2 before the queue loads. Owners and agents both
	 * see identity documents, so a stolen email code is not enough.
	 */
	import { onMount } from 'svelte';
	import Field from '#lib/components/Field.svelte';
	import { supabase } from '#lib/backend/client.ts';
	import {
		firstTotpFactorId,
		reviewerMfaState,
		startTotpEnroll,
		verifyTotp
	} from '#lib/backend/mfa.ts';
	import { friendlyMessage } from '#lib/backend/errors.ts';

	let { onready }: { onready: () => void } = $props();

	let mode = $state<'loading' | 'enroll' | 'challenge'>('loading');
	let factorId = $state('');
	let qr = $state('');
	let secret = $state('');
	let code = $state('');
	let error = $state('');
	let busy = $state(false);

	onMount(() => {
		void boot();
	});

	async function boot() {
		try {
			const db = supabase();
			const state = await reviewerMfaState(db);
			if (state === 'ready') {
				onready();
				return;
			}
			if (state === 'challenge') {
				factorId = (await firstTotpFactorId(db)) ?? '';
				mode = 'challenge';
				return;
			}
			const started = await startTotpEnroll(db);
			factorId = started.factorId;
			qr = started.qr;
			secret = started.secret;
			mode = 'enroll';
		} catch (err) {
			error = friendlyMessage(err);
			mode = 'enroll';
		}
	}

	async function confirm(event: Event) {
		event.preventDefault();
		if (busy) return;
		if (!/^\d{6}$/.test(code.trim())) {
			error = 'Enter the 6-digit code from your authenticator app.';
			return;
		}
		busy = true;
		error = '';
		try {
			await verifyTotp(supabase(), factorId, code);
			onready();
		} catch (err) {
			error = friendlyMessage(err);
		}
		busy = false;
	}
</script>

<section class="card" aria-labelledby="mfa-heading">
	<p class="eyebrow">Reviewers</p>
	<h1 id="mfa-heading">Confirm it is you</h1>
	{#if mode === 'loading'}
		<p role="status">Checking authenticator…</p>
	{:else}
		<p>
			ChipIn reviewers see identity documents. After the email code, confirm a second factor from an
			authenticator app.
		</p>
		{#if mode === 'enroll' && qr}
			<img class="qr" src={qr} alt="Authenticator QR code" />
			{#if secret}
				<p class="secret">If you cannot scan, enter this key: <code>{secret}</code></p>
			{/if}
		{/if}
		<form onsubmit={confirm}>
			<Field label="Authenticator code">
				<input
					type="text"
					inputmode="numeric"
					autocomplete="one-time-code"
					bind:value={code}
					maxlength="6"
				/>
			</Field>
			{#if error}<p class="error" role="alert">{error}</p>{/if}
			<button type="submit" class="primary" disabled={busy}>
				{busy ? 'Checking…' : 'Confirm'}
			</button>
		</form>
	{/if}
</section>

<style>
	.qr {
		width: 180px;
		height: 180px;
		background: white;
		padding: 8px;
	}

	.secret {
		font-size: var(--text-sm);
		overflow-wrap: anywhere;
	}

	.error {
		color: var(--status-dispute);
	}
</style>
