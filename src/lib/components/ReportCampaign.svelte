<script lang="ts">
	/**
	 * "Report this campaign". Anyone can report, signed in or not.
	 *
	 * The database limits each person to one open report per campaign and five a
	 * day, and pauses a campaign once three different people report it within a
	 * week, so this form never has to be the gate. It only has to be easy to find
	 * and quick to use.
	 */
	import Field from '#lib/components/Field.svelte';
	import { REPORT_REASONS, reportCampaign, type ReportReason } from '#lib/data/index.ts';

	let { slug }: { slug: string } = $props();

	let dialog = $state<HTMLDialogElement | null>(null);
	let reason = $state<ReportReason | ''>('');
	let details = $state('');
	let contact = $state('');
	let sending = $state(false);
	let error = $state('');
	let sent = $state<'no' | 'new' | 'again'>('no');

	function openForm() {
		error = '';
		dialog?.showModal();
	}

	function close() {
		dialog?.close();
		if (sent !== 'no') {
			reason = '';
			details = '';
			contact = '';
		}
	}

	async function submit(event: SubmitEvent) {
		event.preventDefault();
		if (sending) return;
		if (!reason) {
			error = 'Choose what is wrong with this campaign.';
			return;
		}
		if (reason === 'other' && details.trim().length < 10) {
			error = 'Tell us a little more about what is wrong.';
			return;
		}
		sending = true;
		error = '';
		const result = await reportCampaign({ slug, reason, details, contact });
		sending = false;
		if (result.error) {
			error = result.error;
			return;
		}
		sent = result.duplicate ? 'again' : 'new';
	}
</script>

<button type="button" class="report-link" onclick={openForm}>
	<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 14V2.5h8l-1.6 3 1.6 3h-8" /></svg>
	Report this campaign
</button>

<dialog bind:this={dialog} aria-labelledby="report-title">
	{#if sent !== 'no'}
		<div class="body">
			<h2 id="report-title">Thank you</h2>
			<p>
				{sent === 'again'
					? 'You have already reported this campaign. ChipIn has your report and is looking into it.'
					: 'ChipIn has your report and will look into it. If several people report a campaign, it is paused straight away while we check.'}
			</p>
			<p class="small">
				If you sent money and think you were misled, contact your bank as soon as you can. ChipIn
				never holds donations, so it cannot reverse a transfer.
			</p>
			<div class="actions">
				<button type="button" class="primary" onclick={close}>Done</button>
			</div>
		</div>
	{:else}
		<form class="body" onsubmit={submit} novalidate>
			<h2 id="report-title">Report this campaign</h2>
			<p class="small">Tell ChipIn what is wrong. The host is not told who reported.</p>

			<fieldset>
				<legend>What is wrong?</legend>
				{#each REPORT_REASONS as r (r.value)}
					<label class="choice">
						<input type="radio" name="reason" value={r.value} bind:group={reason} />
						<span>{r.label}</span>
					</label>
				{/each}
			</fieldset>

			<Field
				label={reason === 'other' ? 'What is wrong?' : 'Anything else we should know (optional)'}
			>
				<textarea rows="3" maxlength="1000" bind:value={details}></textarea>
			</Field>

			<Field
				label="Your email or phone (optional)"
				hint="Only if you are happy for ChipIn to follow up."
			>
				<input type="text" maxlength="120" autocomplete="email" bind:value={contact} />
			</Field>

			{#if error}
				<p class="error" role="alert">{error}</p>
			{/if}

			<div class="actions">
				<button type="button" class="ghost" onclick={close}>Cancel</button>
				<button type="submit" class="primary" disabled={sending}>
					{sending ? 'Sending…' : 'Send report'}
				</button>
			</div>
		</form>
	{/if}
</dialog>

<style>
	.report-link {
		display: inline-flex;
		min-height: var(--control-md);
		align-items: center;
		gap: var(--space-2);
		padding: 0;
		border: 0;
		background: none;
		color: var(--ink-60);
		font: inherit;
		font-size: var(--text-sm);
		text-decoration: underline;
		text-underline-offset: 3px;
		cursor: pointer;
	}

	.report-link:hover {
		color: var(--status-dispute);
	}

	.report-link:focus-visible {
		border-radius: var(--radius-sm);
		outline: none;
		box-shadow: var(--ring);
	}

	.report-link svg {
		width: 16px;
		height: 16px;
		fill: none;
		stroke: currentcolor;
		stroke-linejoin: round;
		stroke-width: 1.5;
	}

	dialog {
		width: min(520px, calc(100vw - 32px));
		max-height: calc(100dvh - 32px);
		padding: 0;
		border: 1px solid var(--border);
		border-radius: var(--radius-lg);
		background: var(--surface);
		box-shadow: var(--shadow-lg);
		color: var(--ink);
	}

	dialog::backdrop {
		background: rgb(12 27 26 / 45%);
	}

	.body {
		display: grid;
		gap: var(--space-4);
		padding: var(--space-5);
	}

	h2 {
		margin: 0;
		font-size: var(--text-xl);
	}

	p {
		margin: 0;
	}

	.small {
		color: var(--ink-60);
		font-size: var(--text-sm);
	}

	fieldset {
		display: grid;
		gap: var(--space-1);
		margin: 0;
		padding: 0;
		border: 0;
	}

	legend {
		margin-bottom: var(--space-2);
		font-weight: 700;
	}

	.choice {
		display: flex;
		min-height: var(--control-md);
		align-items: center;
		gap: var(--space-3);
		padding: 0 var(--space-3);
		border: 1px solid var(--line);
		border-radius: var(--radius-md);
		cursor: pointer;
	}

	.choice:hover {
		border-color: var(--aqua);
		background: var(--aqua-tint);
	}

	.choice:has(input:checked) {
		border-color: var(--aqua-deep);
		background: var(--aqua-tint);
	}

	.choice input {
		width: 18px;
		height: 18px;
		margin: 0;
		accent-color: var(--aqua-deep);
	}

	textarea {
		resize: vertical;
	}

	.error {
		color: var(--status-dispute);
	}

	.actions {
		display: flex;
		flex-wrap: wrap;
		justify-content: end;
		gap: var(--space-3);
	}
</style>
