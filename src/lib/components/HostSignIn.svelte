<script lang="ts">
	/**
	 * Host sign-in by email one-time code (decision 2026-12-06).
	 *
	 * Two steps on one card: email, then the 6-digit code from the email. No
	 * passwords to forget or reuse. The display name is only used the first time,
	 * to create the host profile; donors never see a host's email.
	 */
	import Field from '#lib/components/Field.svelte';
	import { sendHostCode, verifyHostCode } from '#lib/data/index.ts';

	let {
		onsignedin,
		eyebrow = 'Hosts',
		title = 'Sign in to review reports',
		level = 'h1'
	}: {
		onsignedin: () => void;
		eyebrow?: string;
		title?: string;
		/** h2 when the page around it already has its own h1. */
		level?: 'h1' | 'h2';
	} = $props();

	let step = $state<'email' | 'code'>('email');
	let email = $state('');
	let code = $state('');
	let displayName = $state('');
	let error = $state('');
	let busy = $state(false);

	async function requestCode(event: Event) {
		event.preventDefault();
		if (busy) return;
		if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
			error = 'Enter the email address you use for this campaign.';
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
		error = await verifyHostCode(email, code, displayName);
		busy = false;
		if (!error) onsignedin();
	}
</script>

<section class="card sign-in" aria-labelledby="sign-in-heading">
	<p class="eyebrow">{eyebrow}</p>
	<svelte:element this={level} id="sign-in-heading" class="title">{title}</svelte:element>

	{#if step === 'email'}
		<p>We'll email you a 6-digit code. No password needed.</p>
		<form onsubmit={requestCode}>
			<Field label="Email">
				<input type="email" bind:value={email} autocomplete="email" inputmode="email" required />
			</Field>
			{#if error}<p class="error" role="alert">{error}</p>{/if}
			<button type="submit" class="primary" disabled={busy}>
				{busy ? 'Sending…' : 'Email me a code'}
			</button>
		</form>
	{:else}
		<p>We sent a code to <strong>{email}</strong>. It expires in a few minutes.</p>
		<form onsubmit={confirmCode}>
			<Field label="6-digit code">
				<input
					type="text"
					bind:value={code}
					inputmode="numeric"
					autocomplete="one-time-code"
					maxlength="6"
					required
				/>
			</Field>
			<Field
				label="Your name or organisation (first sign-in only)"
				hint="Shown to ChipIn reviewers. Donors see the host name on your campaign page."
			>
				<input type="text" bind:value={displayName} maxlength="80" autocomplete="name" />
			</Field>
			{#if error}<p class="error" role="alert">{error}</p>{/if}
			<button type="submit" class="primary" disabled={busy}>
				{busy ? 'Checking…' : 'Sign in'}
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
				Use a different email or resend
			</button>
		</form>
	{/if}
</section>

<style>
	.sign-in {
		display: grid;
		max-width: 460px;
		gap: var(--space-3);
		margin-inline: auto;
		padding: var(--space-6);
		border: 1px solid var(--line);
		border-radius: var(--radius-lg);
		background: var(--surface);
	}

	.sign-in .title {
		margin: 0;
		font-size: var(--text-2xl);
	}

	.sign-in p {
		margin: 0;
	}

	form {
		display: grid;
		gap: var(--space-4);
	}

	.eyebrow {
		color: var(--aqua-deep);
		font-family: var(--font-display);
		font-weight: 700;
	}

	.error {
		color: var(--status-dispute);
	}

	.text-button {
		justify-self: start;
		padding: 0;
		border: 0;
		color: var(--aqua-deep);
		background: none;
		font: inherit;
		text-decoration: underline;
		text-underline-offset: 3px;
		cursor: pointer;
		transition: color var(--dur-fast) var(--ease);
	}

	.text-button:hover {
		color: var(--aqua-press);
	}
</style>
