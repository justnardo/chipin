<script lang="ts">
	/**
	 * Host Sign In & Create Account card (passwordless 6-digit email code).
	 *
	 * Supports both returning hosts ("Sign in") and new hosts ("Create account")
	 * choosing whether they are fundraising as an Individual or as an
	 * Organisation / Church / Group. No passwords to forget or reuse; donors
	 * never see a host's email.
	 */
	import ConsentNote from './ConsentNote.svelte';
	import Field from '#lib/components/Field.svelte';
	import { sendHostCode, verifyHostCode } from '#lib/data/index.ts';

	let {
		onsignedin,
		eyebrow = 'Host account',
		title = '',
		level = 'h1',
		initialMode = 'signin'
	}: {
		onsignedin: () => void;
		eyebrow?: string;
		title?: string;
		/** h2 when the page around it already has its own h1. */
		level?: 'h1' | 'h2';
		initialMode?: 'signin' | 'signup';
	} = $props();

	// svelte-ignore state_referenced_locally
	let mode = $state<'signin' | 'signup'>(initialMode);
	let accountKind = $state<'person' | 'organisation'>('person');
	let step = $state<'email' | 'code'>('email');
	let email = $state('');
	let code = $state('');
	let displayName = $state('');
	let error = $state('');
	let busy = $state(false);

	const heading = $derived(
		title || (mode === 'signup' ? 'Create your ChipIn account' : 'Sign in to your account')
	);

	function switchMode(next: 'signin' | 'signup') {
		mode = next;
		step = 'email';
		code = '';
		error = '';
	}

	async function requestCode(event: Event) {
		event.preventDefault();
		if (busy) return;
		if (mode === 'signup' && displayName.trim().length < 2) {
			error =
				accountKind === 'organisation'
					? 'Enter your organisation, church, or group name.'
					: 'Enter your full name.';
			return;
		}
		if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
			error = 'Enter a valid email address.';
			return;
		}
		busy = true;
		error = await sendHostCode(email);
		busy = false;
		if (!error) step = 'code';
	}

	async function confirmCode(event: Event) {
		event.preventDefault();
		if (busy) return;
		if (!/^\d{6}$/.test(code.trim())) {
			error = 'Enter the 6-digit code from the email.';
			return;
		}
		busy = true;
		error = await verifyHostCode(email, code, displayName, accountKind);
		busy = false;
		if (!error) onsignedin();
	}
</script>

<section class="card sign-in" aria-labelledby="sign-in-heading">
	<div class="mode-tabs" role="tablist" aria-label="Sign in or create account">
		<button
			type="button"
			role="tab"
			class="mode-tab"
			class:active={mode === 'signin'}
			aria-selected={mode === 'signin'}
			onclick={() => switchMode('signin')}
		>
			Sign in
		</button>
		<button
			type="button"
			role="tab"
			class="mode-tab"
			class:active={mode === 'signup'}
			aria-selected={mode === 'signup'}
			onclick={() => switchMode('signup')}
		>
			Create account
		</button>
	</div>

	<div class="head">
		<p class="eyebrow">{eyebrow}</p>
		<svelte:element this={level} id="sign-in-heading" class="title">{heading}</svelte:element>
	</div>

	{#if step === 'email'}
		<p class="lede">
			{#if mode === 'signup'}
				Choose your account type and we’ll email you a 6-digit code — no password to remember.
			{:else}
				We’ll email you a one-time 6-digit code to open your host dashboard. No password needed.
			{/if}
		</p>

		<form onsubmit={requestCode} novalidate>
			{#if mode === 'signup'}
				<fieldset class="kind-fieldset">
					<legend>I’m signing up as…</legend>
					<div class="kind-grid">
						<button
							type="button"
							class="kind-card"
							class:selected={accountKind === 'person'}
							aria-pressed={accountKind === 'person'}
							onclick={() => (accountKind = 'person')}
						>
							<span class="kind-icon" aria-hidden="true">
								<svg viewBox="0 0 20 20">
									<circle cx="10" cy="6.8" r="3.2" />
									<path d="M4.2 16.5a5.8 5.8 0 0 1 11.6 0" />
								</svg>
							</span>
							<strong>Individual</strong>
							<span>Raising for yourself, family, or a neighbour</span>
						</button>

						<button
							type="button"
							class="kind-card"
							class:selected={accountKind === 'organisation'}
							aria-pressed={accountKind === 'organisation'}
							onclick={() => (accountKind = 'organisation')}
						>
							<span class="kind-icon" aria-hidden="true">
								<svg viewBox="0 0 20 20">
									<path
										d="M3 8.5 10 4l7 4.5M4.5 9.5V16M8.2 9.5V16M11.8 9.5V16M15.5 9.5V16M3 16.5h14"
									/>
								</svg>
							</span>
							<strong>Organisation, church, or group</strong>
							<span>Church, charity, school, club, or community group</span>
						</button>
					</div>
				</fieldset>

				<Field
					label={accountKind === 'organisation'
						? 'Organisation, church, or group name'
						: 'Your full name'}
					hint="Shown on your host profile. You can update it anytime."
				>
					<input
						type="text"
						bind:value={displayName}
						maxlength="80"
						autocomplete="name"
						placeholder={accountKind === 'organisation'
							? 'e.g. Rainbow Community Centre'
							: 'e.g. Devon Rolle'}
						required
					/>
				</Field>
			{/if}

			<Field label="Email address">
				<input
					type="email"
					bind:value={email}
					autocomplete="email"
					inputmode="email"
					placeholder="you@example.com"
					required
				/>
			</Field>

			{#if error}<p class="error" role="alert">{error}</p>{/if}

			<button type="submit" class="primary submit-btn" disabled={busy}>
				{#if busy}
					Sending code…
				{:else if mode === 'signup'}
					Send 6-digit code to create account →
				{:else}
					Email me a 6-digit code →
				{/if}
			</button>
			<ConsentNote />
		</form>
	{:else}
		<p class="lede">
			We sent a 6-digit code to <strong>{email}</strong>. Enter it below to
			{mode === 'signup' ? 'finish creating your account' : 'sign in'}.
		</p>
		<form onsubmit={confirmCode} novalidate>
			<Field label="6-digit code">
				<input
					type="text"
					class="code-input tabular"
					bind:value={code}
					inputmode="numeric"
					autocomplete="one-time-code"
					maxlength="6"
					placeholder="123456"
					required
				/>
			</Field>
			{#if mode === 'signin'}
				<Field
					label="Your name or organisation (first sign-in only)"
					hint="Optional if you already have a ChipIn account."
				>
					<input type="text" bind:value={displayName} maxlength="80" autocomplete="name" />
				</Field>
			{/if}
			{#if error}<p class="error" role="alert">{error}</p>{/if}
			<button type="submit" class="primary submit-btn" disabled={busy}>
				{busy ? 'Checking…' : mode === 'signup' ? 'Verify & create account' : 'Verify & sign in'}
			</button>
			<button
				type="button"
				class="text-button"
				onclick={() => {
					step = 'email';
					code = '';
					error = '';
				}}
			>
				Use a different email or resend code
			</button>
		</form>
	{/if}
</section>

<style>
	.sign-in {
		display: grid;
		max-width: 500px;
		gap: var(--space-4);
		margin-inline: auto;
		padding: clamp(22px, 4vw, 32px);
		border: 1px solid var(--line);
		border-radius: var(--radius-lg);
		background: var(--surface);
		box-shadow: var(--shadow-md);
	}

	.mode-tabs {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 4px;
		padding: 4px;
		border: 1px solid var(--line);
		border-radius: var(--radius-full);
		background: var(--paper);
	}

	.mode-tab {
		min-height: 40px;
		padding: 0 14px;
		border: 0;
		border-radius: var(--radius-full);
		background: transparent;
		color: var(--ink-60);
		font: inherit;
		font-size: var(--text-sm);
		font-weight: 700;
		cursor: pointer;
		transition:
			background-color var(--dur-fast) var(--ease),
			color var(--dur-fast) var(--ease);
	}

	.mode-tab.active {
		background: var(--ink);
		color: var(--paper);
	}

	.head {
		display: grid;
		gap: 4px;
	}

	.eyebrow {
		margin: 0;
		color: var(--aqua-deep);
		font-size: var(--text-xs);
		font-weight: 800;
		letter-spacing: 0.08em;
		text-transform: uppercase;
	}

	.sign-in .title {
		margin: 0;
		font-size: clamp(1.45rem, 2.8vw, 1.85rem);
		line-height: 1.15;
		letter-spacing: -0.02em;
	}

	.lede {
		margin: 0;
		color: var(--ink-60);
		font-size: var(--text-sm);
		line-height: 1.55;
	}

	form {
		display: grid;
		gap: var(--space-4);
	}

	.kind-fieldset {
		display: grid;
		gap: 8px;
		margin: 0;
		padding: 0;
		border: 0;
	}

	.kind-fieldset legend {
		margin-bottom: 4px;
		padding: 0;
		color: var(--ink);
		font-size: var(--text-sm);
		font-weight: 700;
	}

	.kind-grid {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 10px;
	}

	@media (min-width: 480px) {
		.kind-grid {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}

	.kind-card {
		display: grid;
		align-content: start;
		justify-items: start;
		gap: 5px;
		padding: 14px;
		border: 1.5px solid var(--line);
		border-radius: var(--radius-md);
		background: var(--paper);
		color: var(--ink);
		font: inherit;
		text-align: left;
		cursor: pointer;
		transition:
			border-color var(--dur-fast) var(--ease),
			background-color var(--dur-fast) var(--ease),
			box-shadow var(--dur-fast) var(--ease);
	}

	.kind-card:hover {
		border-color: var(--aqua);
	}

	.kind-card.selected {
		border-color: var(--aqua);
		background: var(--aqua-tint);
		box-shadow: 0 0 0 3px rgb(5 163 155 / 14%);
	}

	.kind-icon {
		display: inline-grid;
		width: 32px;
		height: 32px;
		place-items: center;
		border-radius: 9px;
		background: var(--surface);
		color: var(--aqua-deep);
		margin-bottom: 2px;
	}

	.kind-icon svg {
		width: 17px;
		height: 17px;
		fill: none;
		stroke: currentColor;
		stroke-width: 1.9;
		stroke-linecap: round;
		stroke-linejoin: round;
	}

	.kind-card strong {
		font-family: var(--font-display);
		font-size: var(--text-sm);
		font-weight: 800;
		line-height: 1.25;
	}

	.kind-card span:last-child {
		color: var(--ink-60);
		font-size: 0.76rem;
		line-height: 1.4;
	}

	.code-input {
		font-family: var(--font-display);
		font-size: 1.4rem;
		font-weight: 800;
		letter-spacing: 0.22em;
	}

	.submit-btn {
		width: 100%;
	}

	.error {
		margin: 0;
		padding: 10px 12px;
		border: 1px solid rgb(184 55 43 / 30%);
		border-radius: var(--radius-md);
		background: #fef3f2;
		color: var(--status-dispute);
		font-size: var(--text-sm);
		font-weight: 600;
	}

	.text-button {
		justify-self: start;
		padding: 0;
		border: 0;
		color: var(--aqua-deep);
		background: none;
		font: inherit;
		font-size: var(--text-sm);
		font-weight: 600;
		text-decoration: underline;
		text-underline-offset: 3px;
		cursor: pointer;
		transition: color var(--dur-fast) var(--ease);
	}

	.text-button:hover {
		color: var(--aqua-press);
	}
</style>
