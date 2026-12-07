<script lang="ts">
	/**
	 * The host's way to the Verified host badge: a photo of a government ID and
	 * a selfie holding it, reviewed by ChipIn.
	 *
	 * Verification is optional. Unverified hosts keep every feature; the badge
	 * only shows donors that ChipIn checked who the host is, and lists their
	 * campaigns first. The photos go to a private bucket nobody else can read
	 * and are deleted as soon as ChipIn decides.
	 */
	import Field from '$lib/components/Field.svelte';
	import StatusChip from '$lib/components/StatusChip.svelte';
	import VerifiedBadge from '$lib/components/VerifiedBadge.svelte';
	import {
		ID_TYPES,
		checkPhoto,
		loadVerification,
		submitVerification,
		type HostVerification,
		type IdType
	} from '$lib/data';

	let status = $state<HostVerification | null>(null);
	let loaded = $state(false);
	let formOpen = $state(false);
	let idType = $state<IdType>('passport');
	let idPhoto = $state<File | null>(null);
	let selfie = $state<File | null>(null);
	let sending = $state(false);
	let error = $state('');

	async function refresh() {
		status = await loadVerification();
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
		error = checkPhoto(idPhoto, 'photo of your ID') || checkPhoto(selfie, 'selfie');
		if (error || !idPhoto || !selfie) return;
		sending = true;
		error = await submitVerification(idType, idPhoto, selfie);
		sending = false;
		if (error) return;
		formOpen = false;
		idPhoto = null;
		selfie = null;
		await refresh();
	}

	const date = (iso: string | null) =>
		iso ? new Date(iso).toLocaleDateString('en-BS', { day: 'numeric', month: 'long' }) : '';
</script>

{#if loaded && status}
	<section class="card verify" aria-labelledby="verify-title">
		<div class="head">
			<h2 id="verify-title">Verified host badge</h2>
			{#if status.state === 'approved'}
				<VerifiedBadge size="sm" />
			{:else if status.state === 'pending'}
				<StatusChip label="With ChipIn for review" tone="pending" />
			{:else if status.state === 'rejected'}
				<StatusChip label="Not verified yet" tone="disputed" />
			{/if}
		</div>

		{#if status.state === 'approved'}
			<p>
				You were verified on {date(status.verifiedAt)}. The badge shows on all your campaigns, and
				they are listed first on ChipIn.
			</p>
		{:else if status.state === 'pending'}
			<p>
				ChipIn has your photos{status.submittedAt ? ` from ${date(status.submittedAt)}` : ''} and will
				email you when it has decided, usually within a day. Your campaigns work as normal in the meantime.
			</p>
		{:else}
			{#if status.state === 'rejected'}
				<p class="note-box">
					<strong>ChipIn could not verify your ID yet.</strong>
					{status.note ? ` ${status.note}` : ''} You can try again with clearer photos.
				</p>
			{:else}
				<p>
					Show donors that ChipIn has checked who you are. Verified hosts get a badge on their
					campaigns and are listed first. It is optional: you can keep fundraising without it.
				</p>
			{/if}

			{#if !formOpen}
				<button type="button" class="primary" onclick={() => (formOpen = true)}>
					{status.state === 'rejected' ? 'Try again' : 'Get verified'}
				</button>
			{:else}
				<form class="form" onsubmit={submit} novalidate>
					<Field label="Which ID are you using?">
						<select bind:value={idType}>
							{#each ID_TYPES as t (t.value)}
								<option value={t.value}>{t.label}</option>
							{/each}
						</select>
					</Field>

					<Field
						label="Photo of your ID"
						hint="The page with your photo and name. All four corners in view, no glare."
					>
						<input
							type="file"
							accept="image/jpeg,image/png,image/webp"
							capture="environment"
							onchange={(e) => (idPhoto = pick(e))}
						/>
					</Field>

					<Field
						label="A selfie holding your ID"
						hint="Your face and the ID both clear in the same photo."
					>
						<input
							type="file"
							accept="image/jpeg,image/png,image/webp"
							capture="user"
							onchange={(e) => (selfie = pick(e))}
						/>
					</Field>

					<p class="privacy">
						<svg viewBox="0 0 16 16" aria-hidden="true"
							><rect x="3" y="7" width="10" height="7" rx="1.5" /><path
								d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2"
							/></svg
						>
						Only ChipIn reviewers can see these photos, and they are deleted as soon as we decide. The
						badge confirms who you are, not how the money is used.
					</p>

					{#if error}
						<p class="error" role="alert">{error}</p>
					{/if}

					<div class="actions">
						<button type="button" class="ghost" onclick={() => (formOpen = false)}>Cancel</button>
						<button type="submit" class="primary" disabled={sending}>
							{sending ? 'Uploading…' : 'Send for review'}
						</button>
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
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3);
	}

	h2 {
		margin: 0;
		font-size: var(--text-lg);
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
