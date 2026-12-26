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

	let copied = $state(false);

	async function copySecret() {
		if (!secret) return;
		try {
			await navigator.clipboard.writeText(secret);
			copied = true;
			setTimeout(() => (copied = false), 2000);
		} catch {
			copied = false;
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

<section class="card mfa-card" aria-labelledby="mfa-heading">
	<p class="eyebrow">Super Admin &amp; Reviewers</p>
	<h1 id="mfa-heading">
		{mode === 'enroll' ? 'Set up your authenticator app' : 'Confirm it is you'}
	</h1>
	{#if mode === 'loading'}
		<p role="status">Checking authenticator…</p>
	{:else}
		<p class="lede">
			ChipIn admins can approve fundraisers and view host identity documents, so admin access
			requires a 6-digit code from an authenticator app (Google Authenticator, Authy, or Apple
			Passwords) in addition to your email login.
		</p>

		{#if mode === 'enroll' && qr}
			<div class="enroll-box">
				<ol class="steps">
					<li>
						Open <strong>Google Authenticator</strong>, <strong>Authy</strong>, or
						<strong>Apple Passwords</strong> on your phone.
					</li>
					<li>Tap <strong>+</strong> and scan this QR code (or copy the setup key below).</li>
					<li>Enter the 6-digit code your app generates to finish setup.</li>
				</ol>
				<div class="qr-row">
					<img class="qr" src={qr} alt="Authenticator QR code" width="196" height="196" />
					{#if secret}
						<div class="secret-box">
							<p class="secret-label">Manual setup key</p>
							<code>{secret}</code>
							<button type="button" class="copy-btn" onclick={copySecret}>
								{copied ? 'Copied ✓' : 'Copy key'}
							</button>
						</div>
					{/if}
				</div>
			</div>
		{:else if mode === 'enroll' && !qr}
			<div class="help-box">
				<p>Could not load your setup QR code.</p>
				<button type="button" class="copy-btn" onclick={() => void boot()}>Try again</button>
			</div>
		{/if}

		<form class="mfa-form" onsubmit={confirm}>
			<Field label="6-digit authenticator code">
				<input
					type="text"
					inputmode="numeric"
					autocomplete="one-time-code"
					placeholder="123456"
					bind:value={code}
					maxlength="6"
				/>
			</Field>
			{#if error}<p class="error" role="alert">{error}</p>{/if}
			<button type="submit" class="primary" disabled={busy}>
				{busy ? 'Checking…' : mode === 'enroll' ? 'Finish setup & open Admin' : 'Confirm'}
			</button>
		</form>

		{#if mode === 'challenge'}
			<details class="recovery">
				<summary>Don’t have this authenticator app set up?</summary>
				<p>
					Your account already has an authenticator factor saved in Supabase. If you switched phones
					or don’t remember setting it up, open your <strong
						>Supabase Dashboard → Authentication → Users</strong
					>, click your email, remove the old MFA factor, and reload this page to scan a fresh QR
					code.
				</p>
			</details>
		{/if}
	{/if}
</section>

<style>
	.mfa-card {
		display: grid;
		gap: var(--space-4);
		max-width: 620px;
		margin-inline: auto;
	}

	.lede {
		margin: 0;
		color: var(--ink-60);
		font-size: var(--text-sm);
		line-height: 1.55;
	}

	.enroll-box {
		display: grid;
		gap: var(--space-4);
		padding: var(--space-4);
		border: 1px solid var(--line);
		border-radius: var(--radius-md);
		background: var(--paper);
	}

	.steps {
		display: grid;
		gap: 6px;
		margin: 0;
		padding-left: 20px;
		color: var(--ink);
		font-size: var(--text-sm);
		line-height: 1.45;
	}

	.qr-row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-4);
	}

	.qr {
		width: 196px;
		height: 196px;
		padding: 10px;
		border: 1px solid var(--line);
		border-radius: var(--radius-md);
		background: white;
	}

	.secret-box {
		display: grid;
		justify-items: start;
		gap: 8px;
		flex: 1 1 200px;
		min-width: 0;
	}

	.secret-label {
		margin: 0;
		color: var(--ink-60);
		font-size: var(--text-xs);
		font-weight: 700;
		text-transform: uppercase;
		letter-spacing: 0.05em;
	}

	.secret-box code {
		padding: 8px 12px;
		border: 1px solid var(--line);
		border-radius: var(--radius-sm);
		background: var(--surface);
		font-family: var(--font-mono);
		font-size: var(--text-xs);
		overflow-wrap: anywhere;
	}

	.copy-btn {
		min-height: 36px;
		padding: 0 14px;
		border: 1px solid var(--border-strong);
		border-radius: var(--radius-full);
		background: var(--surface);
		color: var(--ink);
		font-family: var(--font-body);
		font-size: var(--text-xs);
		font-weight: 700;
		cursor: pointer;
	}

	.copy-btn:hover {
		border-color: var(--aqua);
		background: var(--aqua-tint);
		color: var(--aqua-deep);
	}

	.help-box {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3);
		padding: var(--space-3) var(--space-4);
		border-radius: var(--radius-md);
		background: var(--gold-tint);
		font-size: var(--text-sm);
	}

	.help-box p {
		margin: 0;
	}

	.mfa-form {
		display: grid;
		gap: var(--space-3);
	}

	.error {
		margin: 0;
		color: var(--status-dispute);
		font-size: var(--text-sm);
		font-weight: 600;
	}

	.recovery {
		padding-top: var(--space-3);
		border-top: 1px solid var(--line);
		font-size: var(--text-xs);
		color: var(--ink-60);
	}

	.recovery summary {
		font-weight: 700;
		color: var(--aqua-deep);
		cursor: pointer;
	}

	.recovery p {
		margin: 8px 0 0;
		line-height: 1.55;
	}
</style>
