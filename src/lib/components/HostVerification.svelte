<script lang="ts">
	import ConsentNote from './ConsentNote.svelte';
	/**
	 * The host's way to earn the Verified host or Verified organisation badge:
	 * - Individual host: photo of a government ID + selfie holding it.
	 * - Organisation (church, NPO, school, community group): organisation name +
	 *   official registration/letterhead document + authorised officer's ID & selfie.
	 *
	 * Reviewers also check whether the verified legal/organisation name matches
	 * the host's receiving bank account name. All uploaded documents sit in a
	 * locked private bucket and are deleted as soon as ChipIn decides.
	 */
	import { resolve } from '$app/paths';
	import Field from '#lib/components/Field.svelte';
	import StatusChip from '#lib/components/StatusChip.svelte';
	import VerifiedBadge from '#lib/components/VerifiedBadge.svelte';
	import {
		ID_TYPES,
		checkPhoto,
		loadVerification,
		submitVerification,
		type HostVerification,
		type IdType,
		type VerificationKind
	} from '#lib/data/index.ts';

	let status = $state<HostVerification | null>(null);
	let loaded = $state(false);
	let formOpen = $state(false);
	let kind = $state<VerificationKind>('person');
	let orgName = $state('');
	let idType = $state<IdType>('passport');
	let idPhoto = $state<File | null>(null);
	let selfie = $state<File | null>(null);
	let orgDoc = $state<File | null>(null);
	let sending = $state(false);
	let error = $state('');

	async function refresh() {
		status = await loadVerification();
		if (status?.kind) kind = status.kind;
		loaded = true;
	}

	$effect(() => {
		void refresh();
	});

	function pick(event: Event): File | null {
		const input = event.currentTarget as HTMLInputElement;
		return input.files?.[0] ?? null;
	}

	async function submit(event: SubmitEvent) {
		event.preventDefault();
		if (sending) return;
		if (kind === 'organisation' && orgName.trim().length < 2) {
			error = 'Enter your registered church, charity, school, or organisation name.';
			return;
		}

		error =
			checkPhoto(idPhoto, 'photo of your ID') ||
			checkPhoto(selfie, 'selfie') ||
			(kind === 'organisation' ? checkPhoto(orgDoc, 'organisation document') : '');

		if (error || !idPhoto || !selfie || (kind === 'organisation' && !orgDoc)) return;

		sending = true;
		error = await submitVerification(idType, idPhoto, selfie, {
			kind,
			orgName: kind === 'organisation' ? orgName.trim() : '',
			orgDoc: kind === 'organisation' ? orgDoc : null
		});
		sending = false;
		if (error) return;
		formOpen = false;
		idPhoto = null;
		selfie = null;
		orgDoc = null;
		await refresh();
	}

	const date = (iso: string | null) =>
		iso ? new Date(iso).toLocaleDateString('en-BS', { day: 'numeric', month: 'long' }) : '';
</script>

{#if loaded && status}
	<section class="card verify" aria-labelledby="verify-title">
		<div class="head">
			<div>
				<h2 id="verify-title">
					{status.kind === 'organisation' ? 'Verified organisation badge' : 'Verified host badge'}
				</h2>
				<a class="guide-link" href={resolve('trust')}>How verification works →</a>
			</div>
			{#if status.state === 'approved'}
				<VerifiedBadge size="sm" kind={status.kind} bankMatched={status.bankNameMatched} />
			{:else if status.state === 'pending'}
				<StatusChip label="With ChipIn for review" tone="pending" />
			{:else if status.state === 'rejected'}
				<StatusChip label="Not verified yet" tone="disputed" />
			{/if}
		</div>

		{#if status.state === 'approved'}
			<p>
				You were verified on {date(status.verifiedAt)}. Your badge shows on all your campaigns, and
				they are listed first on ChipIn.{status.bankNameMatched
					? ' Your receiving bank account name is also matched to your verified details.'
					: ''}
			</p>
		{:else if status.state === 'pending'}
			<p>
				ChipIn has your verification documents{status.submittedAt
					? ` from ${date(status.submittedAt)}`
					: ''} and will email you when a reviewer has decided, usually within a day. Your campaigns work
				as normal in the meantime.
			</p>
		{:else}
			{#if status.state === 'rejected'}
				<p class="note-box">
					<strong>ChipIn could not verify your details yet.</strong>
					{status.note ? ` ${status.note}` : ''} You can try again with clearer photos.
				</p>
			{:else}
				<p>
					Show donors that ChipIn checked who you are — and matched your receiving bank account name
					to your verified identity or organisation. Verified hosts get a badge on every campaign
					and are listed first. It is optional: you can keep fundraising without it.
				</p>
			{/if}

			{#if !formOpen}
				<button type="button" class="primary" onclick={() => (formOpen = true)}>
					{status.state === 'rejected' ? 'Try again' : 'Get verified'}
				</button>
			{:else}
				<form class="form" onsubmit={submit} novalidate>
					<fieldset class="tier-fieldset">
						<legend>Who is hosting these campaigns?</legend>
						<div class="tier-pair" role="group" aria-label="Verification type">
							<button
								type="button"
								class="tier-btn"
								class:active={kind === 'person'}
								aria-pressed={kind === 'person'}
								onclick={() => (kind = 'person')}
							>
								<strong>Individual host</strong>
								<span>Verified host · Government ID + selfie</span>
							</button>
							<button
								type="button"
								class="tier-btn"
								class:active={kind === 'organisation'}
								aria-pressed={kind === 'organisation'}
								onclick={() => (kind = 'organisation')}
							>
								<strong>Church, charity, or school</strong>
								<span>Verified organisation · Org proof + officer ID</span>
							</button>
						</div>
					</fieldset>

					{#if kind === 'organisation'}
						<Field
							label="Registered organisation name"
							hint="Use the exact church, NPO, school, or community group name on your bank account."
						>
							<input
								type="text"
								maxlength="140"
								placeholder="e.g. Rainbow Community Centre"
								bind:value={orgName}
								required
							/>
						</Field>

						<Field
							label="Organisation proof document"
							hint="Photo of your Bahamas NPO certificate, church/school letterhead, or official authorisation letter."
						>
							<input
								type="file"
								accept="image/jpeg,image/png,image/webp"
								onchange={(e) => (orgDoc = pick(e))}
							/>
						</Field>
					{/if}

					<Field
						label={kind === 'organisation'
							? 'Which government ID is the authorised officer using?'
							: 'Which ID are you using?'}
					>
						<select bind:value={idType}>
							{#each ID_TYPES as t (t.value)}
								<option value={t.value}>{t.label}</option>
							{/each}
						</select>
					</Field>

					<Field
						label={kind === 'organisation' ? 'Photo of officer’s ID' : 'Photo of your ID'}
						hint="The page with photo and legal name. All four corners in view, no glare."
					>
						<input
							type="file"
							accept="image/jpeg,image/png,image/webp"
							capture="environment"
							onchange={(e) => (idPhoto = pick(e))}
						/>
					</Field>

					<Field
						label={kind === 'organisation'
							? 'Selfie of officer holding the ID'
							: 'A selfie holding your ID'}
						hint="Face and ID both clear in the same photo."
					>
						<input
							type="file"
							accept="image/jpeg,image/png,image/webp"
							capture="user"
							onchange={(e) => (selfie = pick(e))}
						/>
					</Field>

					<p class="privacy">
						<svg viewBox="0 0 16 16" aria-hidden="true">
							<rect x="3" y="7" width="10" height="7" rx="1.5"></rect><path
								d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2"
							></path>
						</svg>

						Only ChipIn reviewers can see these photos, and they are deleted immediately after we
						decide. We also check if your receiving bank account name matches your verified
						identity. The badge confirms who you are, not how funds are used.
					</p>

					{#if error}
						<p class="error" role="alert">{error}</p>
					{/if}

					<ConsentNote
						lead="Your ID and selfie are deleted as soon as we have reviewed them. By sending them you agree to ChipIn’s"
					/>

					<div class="actions">
						<button type="button" class="ghost" onclick={() => (formOpen = false)}>Cancel</button>

						<button type="submit" class="primary" disabled={sending}
							>{sending ? 'Uploading…' : 'Send for review'}</button
						>
					</div>
				</form>
			{/if}
		{/if}
	</section>
{/if}

<style>
	.verify {
		display: grid;
		gap: var(--space-4);
	}

	.head {
		display: flex;
		flex-wrap: wrap;
		align-items: start;
		justify-content: space-between;
		gap: var(--space-3);
	}

	h2 {
		margin: 0;
		font-size: var(--text-lg);
	}

	.guide-link {
		display: inline-block;
		margin-top: 2px;
		color: var(--aqua-deep);
		font-size: var(--text-xs);
		font-weight: 700;
		text-decoration: none;
	}

	.guide-link:hover {
		text-decoration: underline;
	}

	p {
		margin: 0;
	}

	.verify > button {
		justify-self: start;
	}

	.note-box {
		padding: var(--space-3) var(--space-4);
		border-left: 3px solid var(--status-dispute);
		border-radius: var(--radius-sm);
		background: var(--dispute-tint);
	}

	.form {
		display: grid;
		gap: var(--space-4);
	}

	.tier-fieldset {
		display: grid;
		gap: var(--space-2);
		margin: 0;
		padding: 0;
		border: 0;
	}

	.tier-fieldset legend {
		padding: 0;
		font-size: var(--text-sm);
		font-weight: 600;
	}

	.tier-pair {
		display: grid;
		gap: 10px;
	}

	@media (min-width: 560px) {
		.tier-pair {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}

	.tier-btn {
		display: grid;
		gap: 3px;
		padding: 12px 14px;
		border: 1.5px solid var(--border);
		border-radius: var(--radius-md);
		background: var(--paper);
		color: var(--ink);
		text-align: left;
		cursor: pointer;
		transition:
			border-color var(--dur-fast) var(--ease),
			background-color var(--dur-fast) var(--ease);
	}

	.tier-btn strong {
		font-size: var(--text-sm);
	}

	.tier-btn span {
		color: var(--ink-60);
		font-size: var(--text-xs);
	}

	.tier-btn:hover {
		border-color: var(--aqua-deep);
	}

	.tier-btn.active {
		border-color: var(--aqua-deep);
		background: var(--aqua-tint);
	}

	input[type='file'] {
		padding: var(--space-2) 0;
	}

	.privacy {
		display: flex;
		align-items: start;
		gap: var(--space-2);
		color: var(--ink-60);
		font-size: var(--text-sm);
	}

	.privacy svg {
		width: 18px;
		height: 18px;
		flex: none;
		margin-top: 1px;
		fill: none;
		stroke: var(--aqua-deep);
		stroke-linecap: round;
		stroke-width: 1.5;
	}

	.error {
		color: var(--status-dispute);
	}

	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-3);
	}
</style>
