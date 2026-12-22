<script lang="ts">
	import { untrack } from 'svelte';
	import BankMark from '#lib/components/BankMark.svelte';
	import Field from '#lib/components/Field.svelte';
	import HostSignIn from '#lib/components/HostSignIn.svelte';
	import StatusChip from '#lib/components/StatusChip.svelte';
	import { getBank, isOverdue, resolveRail, settlementWindow } from '#lib/prototype/banks.ts';
	import {
		activeAllocations,
		formatBsd,
		formatDay,
		ledger,
		matchedCents,
		matchingMethodLabel,
		overMatchedCents,
		unmatchedCents,
		type Allocation,
		type HostAction,
		type MatchingMethod,
		type PrototypeReport
	} from '#lib/prototype/reports.ts';

	import { whatsappHref } from '#lib/share.ts';

	let {
		report,
		statusHref,
		recipientBankId = 'other',
		campaignTitle = '',
		campaignUrl = '',
		donorName = '',
		live = false,
		onattest
	}: {
		report: PrototypeReport;
		/** Donor status link. Empty in live mode: hosts never hold donor tokens. */
		statusHref: string;
		recipientBankId?: string;
		campaignTitle?: string;
		campaignUrl?: string;
		donorName?: string;
		/** Live backend: "not found" can only be reopened by a ChipIn reviewer. */
		live?: boolean;
		/**
		 * Resolves to an error message when the command was refused, or '' on success.
		 * `key` is the idempotency key; it repeats when the host retries the same command.
		 */
		onattest: (action: HostAction, key: string) => string | Promise<string>;
	} = $props();

	let justConfirmed = $state(false);
	let editingThankYou = $state(false);
	let customThankYou = $state('');
	let thankYouCopied = $state(false);

	/** True while a command is with the server; blocks a second tap from doubling it. */
	let busy = $state(false);
	let notFoundReason = $state('');
	let needsReauth = $state(false);

	/**
	 * The key of a command that has not yet succeeded. If "Mark received" saved but
	 * the answer never came back, the host's retry must reuse this key so the
	 * database recognises it instead of recording the money a second time. A
	 * different command (another amount, another entry) gets a fresh key.
	 */
	let pending: { signature: string; key: string } | null = null;

	async function send(action: HostAction): Promise<string> {
		if (busy) return '';
		const signature = JSON.stringify(action);
		if (!pending || pending.signature !== signature) {
			pending = { signature, key: crypto.randomUUID() };
		}
		busy = true;
		try {
			const error = await onattest(action, pending.key);
			if (!error) pending = null;
			return error;
		} catch {
			return 'Could not reach ChipIn. Check your connection and try again.';
		} finally {
			busy = false;
		}
	}

	const matched = $derived(matchedCents(report));
	const unmatched = $derived(unmatchedCents(report));
	const overMatched = $derived(overMatchedCents(report));
	const rows = $derived(ledger(report));
	const active = $derived(activeAllocations(report));

	/**
	 * Defaults to whatever the host has not accounted for yet, so recording the
	 * second half of a split deposit is one tap rather than mental arithmetic. On a
	 * fresh report that is the whole reported amount already.
	 *
	 * Blank once nothing is outstanding. Re-offering the full figure there would put
	 * a duplicate of the entire transfer one tap away, and every tap of it inflates
	 * the public total — the one number this ledger exists to keep honest.
	 *
	 * Derived, not `$state`: it has to resettle after each command (record $120 of
	 * $200 and the field should offer the remaining $80). Typing does not touch the
	 * report, so nothing overwrites the host mid-entry.
	 */
	let amountInput = $derived(unmatched > 0 ? (unmatched / 100).toFixed(2) : '');
	/**
	 * Only the initial value is wanted: this is the host's editable choice from here
	 * on, and each row is keyed to one report, so re-deriving it would overwrite what
	 * they picked.
	 */
	let method = $state<MatchingMethod>(
		untrack(() => (report.bankReference ? 'bank_reference' : 'amount_date'))
	);
	let questionInput = $state('');
	let error = $state('');
	let selectedMode = $state<'confirm' | 'clarify' | 'not_found'>('confirm');

	/** Which ledger row has its correction/void form open, if any. */
	let editing = $state<{ allocationId: string; mode: 'correct' | 'void' } | null>(null);
	let editAmount = $state('');
	let editReason = $state('');
	/**
	 * Scoped to the row being corrected, seeded from that row. Reusing the form's
	 * dropdown would relabel an old entry with whatever method the host last picked
	 * for a different one — a correction should not silently rewrite how the original
	 * was matched, though the host can say so if re-checking is what changed it.
	 */
	let editMethod = $state<MatchingMethod>('manual_audit');
	let editError = $state('');

	const tone = $derived(
		report.status === 'marked_received'
			? 'received'
			: report.status === 'marked_not_found' || report.status === 'confirmation_voided'
				? 'disputed'
				: report.status === 'clarification_requested' || report.status === 'partially_matched'
					? 'paused'
					: 'pending'
	);

	const statusLabel = $derived(
		report.status === 'marked_received'
			? 'Marked received by host'
			: report.status === 'partially_matched'
				? 'Partly matched'
				: report.status === 'marked_not_found'
					? 'Not found'
					: report.status === 'confirmation_voided'
						? 'Confirmation withdrawn'
						: report.status === 'clarification_requested'
							? 'Clarification requested'
							: 'Reported — waiting on host'
	);

	const senderBank = $derived(report.senderBankId ? getBank(report.senderBankId) : null);
	/**
	 * Which of the host's accounts the donor targeted — tells the host which
	 * statement to reconcile against when they receive at more than one place.
	 * Display uses only what the REPORT states; the `recipientBankId` prop falls
	 * back to the host's first account for legacy reports, which is fine for
	 * settlement-window guidance but must not be shown as a donor claim.
	 */
	const statedRecipient = $derived(report.recipientBankId ? getBank(report.recipientBankId) : null);
	const fallbackRecipient = $derived(getBank(recipientBankId));
	/** Whichever bank we can name for the meta line's mark. */
	const metaBank = $derived(senderBank ?? statedRecipient);
	const statementBankName = $derived(
		statedRecipient?.shortName ?? fallbackRecipient?.shortName ?? 'bank'
	);
	const rail = $derived(
		report.senderBankId ? resolveRail(report.senderBankId, recipientBankId) : null
	);
	const window_ = $derived(rail ? settlementWindow(rail) : null);

	/**
	 * Whether the expected settlement window has passed. Until it has, "not found"
	 * usually means "not arrived yet" rather than "did not happen" — which is the
	 * single most common way a host wrongly rejects a real transfer.
	 */
	const stillSettling = $derived.by(() => {
		if (!rail || !report.transferDate) return false;
		const sent = new Date(`${report.transferDate}T00:00:00`);
		if (Number.isNaN(sent.getTime())) return false;
		return !isOverdue(rail, sent, new Date());
	});

	/** "Not found" and open questions only make sense while nothing is counted. */
	const canDeclare = $derived(matched === 0);
	const activeMode = $derived(canDeclare ? selectedMode : 'confirm');

	function setMode(next: 'confirm' | 'clarify' | 'not_found') {
		selectedMode = next;
		error = '';
	}

	function parse(value: string): number | null {
		const cleaned = value.replace(/[^0-9.]/g, '');
		const num = Number(cleaned);
		if (!cleaned || !Number.isFinite(num) || num <= 0) return null;
		return Math.round(num * 100);
	}

	async function recordMatch() {
		const cents = parse(amountInput);
		if (cents === null) {
			error = 'Enter the amount that actually reached your account.';
			return;
		}
		error = await send({ kind: 'record', amountCents: cents, method });
		if (!error) justConfirmed = true;
	}

	const defaultThankYou = $derived.by(() => {
		const greeting = donorName.trim()
			? `Thank you so much, ${donorName.trim()},`
			: 'Thank you so much';
		const titlePart = campaignTitle.trim() ? ` toward "${campaignTitle.trim()}"` : '';
		const amountPart = matched > 0 ? ` for chipping in ${formatBsd(matched)}` : ' for chipping in';
		const linkPart = campaignUrl.trim()
			? ` You can follow our progress here: ${campaignUrl.trim()}`
			: '';
		return `${greeting}${amountPart}${titlePart}! I just confirmed your transfer on ChipIn and updated the campaign total.${linkPart}`;
	});

	const thankYouText = $derived(
		editingThankYou && customThankYou.trim() ? customThankYou.trim() : defaultThankYou
	);

	const donorEmail = $derived.by(() => {
		const raw = (report.contact ?? '').trim();
		return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(raw) ? raw : '';
	});

	const emailThankYouHref = $derived.by(() => {
		const subject = campaignTitle.trim()
			? `Thank you for supporting ${campaignTitle.trim()}!`
			: 'Thank you for chipping in!';
		const to = donorEmail ? encodeURIComponent(donorEmail) : '';
		return `mailto:${to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(thankYouText)}`;
	});

	async function copyThankYou() {
		try {
			await navigator.clipboard.writeText(thankYouText);
			thankYouCopied = true;
			setTimeout(() => (thankYouCopied = false), 2000);
		} catch {
			thankYouCopied = false;
		}
	}

	async function notFound() {
		const reason = notFoundReason.trim();
		if (reason.length < 5) {
			error = 'Say what you checked. The donor will see this.';
			return;
		}
		error = await send({ kind: 'not_found', reason });
		if (!error) selectedMode = 'confirm';
	}

	async function askClarification() {
		if (!questionInput.trim()) {
			error = 'Write a short question for the donor.';
			return;
		}
		error = await send({ kind: 'clarify', question: questionInput.trim() });
		if (!error) {
			questionInput = '';
			selectedMode = 'confirm';
		}
	}

	function openEdit(row: Allocation, mode: 'correct' | 'void') {
		editing = { allocationId: row.id, mode };
		editAmount = (row.amountCents / 100).toFixed(2);
		editMethod = row.method;
		editReason = '';
		editError = '';
	}

	function closeEdit() {
		editing = null;
		editError = '';
	}

	async function submitEdit() {
		if (!editing) return;
		const reason = editReason.trim();
		if (!reason) {
			editError = 'Say why the record is changing. The donor sees this.';
			return;
		}
		if (editing.mode === 'void') {
			editError = await send({ kind: 'void', allocationId: editing.allocationId, reason });
			if (editError.toLowerCase().includes('sign in again')) needsReauth = true;
		} else {
			const cents = parse(editAmount);
			if (cents === null) {
				editError = 'Enter the corrected amount.';
				return;
			}
			editError = await send({
				kind: 'correct',
				allocationId: editing.allocationId,
				amountCents: cents,
				reason,
				method: editMethod
			});
		}
		if (!editError) closeEdit();
	}
</script>

{#snippet methodOptions()}
	<option value="bank_reference">Bank reference</option>
	<option value="amount_date">Amount and date</option>
	<option value="manual_audit">Checked my statement by hand</option>
{/snippet}

{#if needsReauth}
	<HostSignIn
		level="h2"
		title="Sign in again to withdraw an amount"
		onsignedin={() => {
			needsReauth = false;
		}}
	/>
{/if}

<article class="row">
	<header class="row-head">
		<div class="head-main">
			<div class="amount-line">
				<p class="amount">{formatBsd(report.reportedCents)}</p>
				<span class="amount-tag">reported</span>
			</div>
			<div class="meta-strip">
				<span class="meta-item">
					<span class="meta-label">Date</span>
					<strong>{formatDay(report.transferDate)}</strong>
				</span>
				{#if report.bankReference}
					<span class="meta-item ref">
						<span class="meta-label">Ref</span>
						<code>{report.bankReference}</code>
					</span>
				{/if}
				{#if metaBank}
					<span class="meta-item bank">
						<BankMark bank={metaBank} size="sm" />
						<span>
							{#if senderBank && statedRecipient}
								{senderBank.shortName} → your {statedRecipient.shortName} account{#if report.recipientTail}
									&nbsp;··{report.recipientTail}{/if}
							{:else if senderBank}
								Sent from {senderBank.name}
							{:else if statedRecipient}
								To your {statedRecipient.shortName} account{#if report.recipientTail}
									&nbsp;··{report.recipientTail}{/if}
							{/if}
						</span>
					</span>
				{/if}
			</div>
		</div>
		<div class="head-status">
			<StatusChip label={statusLabel} {tone} />
		</div>
	</header>

	{#if report.source === 'screenshot'}
		<p class="callout provenance">
			<strong>Donor-entered, pre-filled from a screenshot.</strong>
			ChipIn read these figures from an image on the donor's device. It did not contact any bank and has
			not verified this transfer. Check your own statement before marking anything received.
			{#if report.editedFields.length > 0}
				The donor edited {report.editedFields.length} of the pre-filled
				{report.editedFields.length === 1 ? 'field' : 'fields'} before submitting.
			{/if}
		</p>
	{/if}

	{#if stillSettling && window_ && report.status === 'submitted'}
		<p class="callout settling" role="status">
			<strong>{window_.label}.</strong>
			{window_.hostGuidance}
		</p>
	{/if}

	{#if matched > 0}
		<p class="callout tally" class:partial={unmatched > 0}>
			<strong>{formatBsd(matched)}</strong> of {formatBsd(report.reportedCents)} recorded received.
			{#if unmatched > 0}
				{formatBsd(unmatched)} of what the donor reported is still unaccounted for. Only the
				{formatBsd(matched)} counts toward public progress.
			{:else if overMatched > 0}
				That is {formatBsd(overMatched)} more than the donor reported — worth checking before you leave
				it.
			{:else}
				This transfer is fully accounted for.
			{/if}
		</p>
	{/if}

	{#if rows.length > 0}
		<section class="ledger" aria-label="Amounts recorded against this report">
			<h3>Recorded amounts</h3>
			<ul>
				{#each rows as row (row.id)}
					<li class:voided={row.status === 'voided'}>
						<div class="ledger-head">
							<p class="ledger-amount">
								{formatBsd(row.amountCents)}
								{#if row.status === 'voided'}<span class="tag">withdrawn</span>{/if}
							</p>
							<p class="ledger-meta">
								{matchingMethodLabel(row.method)} · {formatDay(row.createdAt)}
							</p>
						</div>
						{#if row.correctionOf}
							<p class="ledger-note">Replaces an earlier entry.</p>
						{/if}
						{#if row.note}
							<p class="ledger-note">{row.note}</p>
						{/if}
						{#if row.status === 'voided' && row.voidReason}
							<p class="ledger-note">Withdrawn: {row.voidReason}</p>
						{:else if row.status === 'active'}
							{#if editing?.allocationId === row.id}
								<div class="edit">
									{#if editing.mode === 'correct'}
										<div class="edit-grid">
											<Field label="Corrected amount (BSD)">
												<input type="text" inputmode="decimal" bind:value={editAmount} />
											</Field>
											<Field label="How did you match it?">
												<select bind:value={editMethod}>
													{@render methodOptions()}
												</select>
											</Field>
										</div>
									{/if}
									<Field label="Reason (shown to the donor)">
										<input
											type="text"
											bind:value={editReason}
											placeholder={editing.mode === 'void'
												? 'Why is this amount no longer counted?'
												: 'Why is the amount changing?'}
										/>
									</Field>
									{#if editError}
										<p class="error" role="alert">{editError}</p>
									{/if}
									<div class="edit-actions">
										<button type="button" class="btn-primary" disabled={busy} onclick={submitEdit}>
											{editing.mode === 'void' ? 'Withdraw amount' : 'Save correction'}
										</button>
										<button type="button" class="btn-secondary" onclick={closeEdit}>Cancel</button>
									</div>
								</div>
							{:else}
								<div class="ledger-actions">
									<button type="button" class="linkish" onclick={() => openEdit(row, 'correct')}>
										Correct amount
									</button>
									<button
										type="button"
										class="linkish danger"
										onclick={() => openEdit(row, 'void')}
									>
										Withdraw
									</button>
								</div>
							{/if}
						{/if}
					</li>
				{/each}
			</ul>
			<p class="ledger-foot">
				Entries are never edited or deleted. A correction withdraws one amount and adds another, so
				the donor can still see what they were told.
			</p>
		</section>
	{/if}

	{#if !editing}
		<section class="workbench" aria-label="Verify transfer">
			{#if canDeclare}
				<div class="mode-bar" role="group" aria-label="Verification action">
					<button
						type="button"
						class="mode-btn"
						class:active={activeMode === 'confirm'}
						aria-pressed={activeMode === 'confirm'}
						onclick={() => setMode('confirm')}
					>
						Confirm received
					</button>
					<button
						type="button"
						class="mode-btn"
						class:active={activeMode === 'clarify'}
						aria-pressed={activeMode === 'clarify'}
						onclick={() => setMode('clarify')}
					>
						Ask donor
					</button>
					<button
						type="button"
						class="mode-btn danger"
						class:active={activeMode === 'not_found'}
						aria-pressed={activeMode === 'not_found'}
						onclick={() => setMode('not_found')}
					>
						Not found
					</button>
				</div>
			{/if}

			{#if activeMode === 'confirm'}
				<div class="confirm-row">
					<Field
						label={matched > 0 ? 'Record another amount (BSD)' : 'Actual amount received (BSD)'}
					>
						<input type="text" inputmode="decimal" placeholder="0.00" bind:value={amountInput} />
					</Field>
					<Field label="How did you match it?">
						<select bind:value={method}>
							{@render methodOptions()}
						</select>
					</Field>
					<button
						type="button"
						class="btn-primary action-btn"
						disabled={busy}
						onclick={recordMatch}
					>
						{matched > 0 ? 'Add to record' : 'Mark received'}
					</button>
				</div>
				<p class="hint">
					Record what actually arrived. Less than the donor reported is fine — the rest stays
					visibly unmatched instead of quietly counting.
				</p>
			{:else if activeMode === 'clarify'}
				<div class="inline-row">
					<Field label="Question for the donor">
						<input
							type="text"
							bind:value={questionInput}
							placeholder="e.g. Could you check the transfer date or bank reference?"
						/>
					</Field>
					<button
						type="button"
						class="btn-secondary action-btn"
						disabled={busy}
						onclick={askClarification}
					>
						Send question
					</button>
				</div>
				<p class="hint">
					The donor can reply using their status link so you can confirm the transfer.
				</p>
			{:else}
				<div class="inline-row">
					<Field label="What did you check? (shown to the donor)">
						<input
							type="text"
							bind:value={notFoundReason}
							placeholder={`Checked ${statementBankName} statement for this date and amount`}
						/>
					</Field>
					<button type="button" class="btn-danger action-btn" disabled={busy} onclick={notFound}>
						Mark not found
					</button>
				</div>
				<p class="hint">
					Only mark not found after checking your statement. The donor will see this note.
				</p>
			{/if}

			{#if error}
				<p class="error" role="alert">{error}</p>
			{/if}
		</section>

		{#if report.status === 'clarification_requested'}
			<p class="callout result">
				Waiting on donor reply.
				{#if statusHref}
					<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- resolved by the parent route -->
					<a href={statusHref}>Open donor status link</a>
				{/if}
			</p>
		{/if}
		{#if report.clarificationReply && report.status === 'submitted'}
			<p class="callout result"><strong>Donor replied:</strong> {report.clarificationReply}</p>
		{/if}
		{#if report.status === 'marked_not_found'}
			<p class="callout result">
				{#if live}
					You marked this not found. If the money turns up, ask ChipIn to reopen the report so you
					can record it.
				{:else}
					You marked this not found. Recording an amount above replaces that if it turns up.
				{/if}
			</p>
		{/if}
		{#if report.status === 'confirmation_voided'}
			<p class="callout result">
				Every amount recorded here has been withdrawn, so this report counts for nothing right now.
				ChipIn changed its own record only — it cannot reverse a bank transfer.
			</p>
		{/if}
	{/if}

	{#if matched > 0 && (report.status === 'marked_received' || report.status === 'partially_matched')}
		<section class="thank-you" class:fresh={justConfirmed} aria-label="Thank the donor">
			<div class="ty-head">
				<span class="ty-icon" aria-hidden="true">
					<svg
						viewBox="0 0 24 24"
						fill="none"
						stroke="currentColor"
						stroke-width="2"
						stroke-linecap="round"
						stroke-linejoin="round"
					>
						<path
							d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"
						/>
					</svg>
				</span>
				<div class="ty-title-wrap">
					<p class="ty-title">
						{justConfirmed ? 'Transfer confirmed! Send a quick thank-you' : 'Thank this supporter'}
					</p>
					<p class="ty-sub">
						A personal note lets {donorName.trim() || 'your supporter'} know their gift landed safely
						and often inspires another share.
					</p>
				</div>
				<button
					type="button"
					class="ty-edit-toggle"
					onclick={() => {
						if (!editingThankYou) customThankYou = defaultThankYou;
						editingThankYou = !editingThankYou;
					}}
				>
					{editingThankYou ? 'Use default' : 'Customise'}
				</button>
			</div>

			{#if editingThankYou}
				<textarea
					class="ty-textarea"
					rows="3"
					bind:value={customThankYou}
					aria-label="Custom thank-you message"></textarea>
			{:else}
				<p class="ty-preview">“{thankYouText}”</p>
			{/if}

			<div class="ty-actions">
				<!-- eslint-disable svelte/no-navigation-without-resolve -- external WhatsApp & mailto links -->
				<a
					class="ty-btn wa"
					href={whatsappHref(thankYouText, '')}
					target="_blank"
					rel="noopener noreferrer"
				>
					Send on WhatsApp
				</a>
				<a class="ty-btn" href={emailThankYouHref}>
					{donorEmail ? 'Email donor' : 'Send via Email'}
				</a>
				<!-- eslint-enable svelte/no-navigation-without-resolve -->
				<button type="button" class="ty-btn" class:copied={thankYouCopied} onclick={copyThankYou}>
					{thankYouCopied ? 'Copied!' : 'Copy note'}
				</button>
			</div>
		</section>
	{/if}

	<details class="history">
		<summary>Show report history</summary>
		<ul>
			<li>Reported {formatBsd(report.reportedCents)} · {formatDay(report.createdAt)}</li>
			<li>Status: {report.status} · updated {report.updatedAt.slice(0, 10)}</li>
			{#if report.clarificationQuestion}
				<li>Question: {report.clarificationQuestion}</li>
			{/if}
			{#if report.clarificationReply}
				<li>Donor reply: {report.clarificationReply}</li>
			{/if}
			{#if report.contact}
				<li>Donor contact: {report.contact}</li>
			{/if}
			<li>
				{active.length} active
				{active.length === 1 ? 'entry' : 'entries'} totalling {formatBsd(matched)}
			</li>
			{#if statusHref}
				<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- resolved by the parent route -->
				<li><a href={statusHref}>Donor status link</a></li>
			{/if}
		</ul>
	</details>
</article>

<style>
	.row {
		padding: var(--space-5);
		border: 1px solid var(--line);
		border-radius: var(--radius-lg);
		background: var(--surface);
		box-shadow: 0 2px 10px -4px rgb(10 31 35 / 0.06);
	}

	.row-head {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-start;
		justify-content: space-between;
		gap: var(--space-3);
	}

	.head-main {
		display: grid;
		gap: var(--space-2);
		min-width: 0;
	}

	.head-status {
		flex-shrink: 0;
	}

	.amount-line {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: var(--space-2);
	}

	.amount {
		margin: 0;
		font-family: var(--font-display);
		font-size: clamp(1.3rem, 2.2vw, 1.55rem);
		font-weight: 800;
		font-variant-numeric: tabular-nums;
		letter-spacing: -0.02em;
		color: var(--ink);
	}

	.amount-tag {
		font-size: var(--text-xs);
		font-weight: 700;
		letter-spacing: 0.06em;
		text-transform: uppercase;
		color: var(--ink-60);
	}

	.meta-strip {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2) var(--space-4);
		color: var(--ink-60);
		font-size: var(--text-sm);
	}

	.meta-item {
		display: inline-flex;
		align-items: center;
		gap: var(--space-2);
	}

	.meta-label {
		font-size: var(--text-xs);
		font-weight: 600;
		color: var(--ink-60);
	}

	.meta-item strong {
		font-weight: 600;
		color: var(--ink);
	}

	.meta-item.ref code {
		padding: 0.1rem 0.45rem;
		border: 1px solid var(--line);
		border-radius: var(--radius-sm);
		background: var(--paper);
		font-size: var(--text-xs);
		font-weight: 600;
		color: var(--ink);
	}

	.meta-item.bank {
		color: var(--ink);
		font-weight: 500;
	}

	.callout {
		margin: var(--space-4) 0 0;
		padding: var(--space-3) var(--space-4);
		border: 1px solid var(--line);
		border-radius: var(--radius-md);
		color: var(--ink-60);
		font-size: var(--text-sm);
		line-height: 1.5;
	}

	.provenance {
		border-color: rgb(180 120 20 / 0.25);
		background: var(--gold-tint);
		color: var(--ink);
	}

	.settling {
		background: var(--paper);
	}

	.tally {
		border-color: rgb(14 118 110 / 0.22);
		background: #e4f1e9;
		color: var(--ink);
	}

	.tally.partial {
		border-color: rgb(180 120 20 / 0.25);
		background: var(--gold-tint);
	}

	.tally strong {
		font-family: var(--font-display);
	}

	.result {
		background: var(--paper);
		color: var(--ink);
	}

	.result a {
		margin-left: var(--space-2);
		color: var(--aqua-deep);
		font-weight: 600;
	}

	.ledger {
		margin-top: var(--space-5);
		padding-top: var(--space-4);
		border-top: 1px solid var(--line);
	}

	.ledger h3 {
		margin: 0 0 var(--space-3);
		color: var(--ink-60);
		font-size: var(--text-xs);
		font-weight: 700;
		letter-spacing: 0.08em;
		text-transform: uppercase;
	}

	.ledger ul {
		display: grid;
		gap: var(--space-3);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.ledger li {
		padding: var(--space-3) var(--space-4);
		border: 1px solid var(--line);
		border-left: 3px solid var(--aqua-deep);
		border-radius: var(--radius-md);
		background: var(--paper);
	}

	.ledger li.voided {
		border-left-color: var(--ink-60);
		opacity: 0.72;
	}

	.ledger-head {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		justify-content: space-between;
		gap: var(--space-2);
	}

	.ledger-amount {
		margin: 0;
		font-family: var(--font-display);
		font-variant-numeric: tabular-nums;
		font-weight: 700;
	}

	.voided .ledger-amount {
		text-decoration: line-through;
	}

	.tag {
		margin-left: var(--space-2);
		padding: 0.1rem var(--space-2);
		border-radius: var(--radius-full);
		background: var(--line);
		font-family: var(--font-body);
		font-size: var(--text-xs);
		font-weight: 700;
		letter-spacing: 0.04em;
		text-decoration: none;
		text-transform: uppercase;
	}

	.ledger-meta,
	.ledger-note,
	.ledger-foot {
		margin: var(--space-1) 0 0;
		color: var(--ink-60);
		font-size: var(--text-xs);
	}

	.ledger-foot {
		margin-top: var(--space-3);
	}

	.ledger-actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-4);
		margin-top: var(--space-2);
	}

	.edit {
		display: grid;
		gap: var(--space-3);
		margin-top: var(--space-3);
		padding-top: var(--space-3);
		border-top: 1px solid var(--line);
	}

	.edit-grid {
		display: grid;
		grid-template-columns: minmax(150px, 0.85fr) minmax(200px, 1.15fr);
		gap: var(--space-3);
		align-items: start;
	}

	.edit-actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}

	/* Verification workbench */
	.workbench {
		display: grid;
		gap: var(--space-4);
		margin-top: var(--space-4);
		padding: var(--space-4);
		border: 1px solid var(--line);
		border-radius: var(--radius-md);
		background: var(--paper);
	}

	.mode-bar {
		display: inline-flex;
		flex-wrap: wrap;
		gap: 0.25rem;
		width: fit-content;
		max-width: 100%;
		padding: 0.25rem;
		border: 1px solid var(--line);
		border-radius: var(--radius-full);
		background: var(--surface);
	}

	.mode-btn {
		min-height: 36px;
		padding: 0.35rem 0.9rem;
		border: 0;
		border-radius: var(--radius-full);
		background: transparent;
		color: var(--ink-60);
		font-size: var(--text-sm);
		font-weight: 600;
		cursor: pointer;
		transition:
			background-color 140ms ease,
			color 140ms ease;
	}

	.mode-btn:hover {
		color: var(--ink);
	}

	.mode-btn.active {
		background: var(--ink);
		color: var(--surface);
	}

	.mode-btn.danger.active {
		background: var(--status-dispute);
		color: var(--surface);
	}

	.confirm-row {
		display: grid;
		grid-template-columns: minmax(160px, 0.85fr) minmax(200px, 1.25fr) auto;
		gap: var(--space-3);
		align-items: end;
	}

	.inline-row {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		gap: var(--space-3);
		align-items: end;
	}

	.workbench :global(.field input),
	.workbench :global(.field select) {
		height: 48px;
		background: var(--surface);
	}

	.btn-primary,
	.btn-secondary,
	.btn-danger {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		min-height: 48px;
		padding: 0 var(--space-5);
		border-radius: var(--radius-md);
		font-size: var(--text-sm);
		font-weight: 700;
		white-space: nowrap;
		cursor: pointer;
		transition:
			background-color 140ms ease,
			border-color 140ms ease,
			color 140ms ease,
			opacity 140ms ease;
	}

	.btn-primary {
		border: 1px solid transparent;
		background: var(--aqua-deep);
		color: #fff;
	}

	.btn-primary:hover:not(:disabled) {
		background: #065f5b;
	}

	.btn-secondary {
		border: 1px solid var(--line);
		background: var(--surface);
		color: var(--ink);
	}

	.btn-secondary:hover:not(:disabled) {
		border-color: var(--ink-60);
	}

	.btn-danger {
		border: 1px solid rgb(185 28 28 / 0.35);
		background: var(--surface);
		color: var(--status-dispute);
	}

	.btn-danger:hover:not(:disabled) {
		border-color: var(--status-dispute);
		background: rgb(185 28 28 / 0.06);
	}

	.btn-primary:disabled,
	.btn-secondary:disabled,
	.btn-danger:disabled {
		opacity: 0.55;
		cursor: not-allowed;
	}

	.hint {
		margin: 0;
		color: var(--ink-60);
		font-size: var(--text-xs);
		line-height: 1.5;
	}

	.linkish {
		min-height: 36px;
		padding: 0;
		border: 0;
		color: var(--aqua-deep);
		background: transparent;
		font-size: var(--text-sm);
		font-weight: 600;
		text-decoration: underline;
		text-underline-offset: 0.2em;
		cursor: pointer;
	}

	.linkish.danger {
		color: var(--status-dispute);
	}

	.error {
		margin: 0;
		color: var(--status-dispute);
		font-size: var(--text-sm);
		font-weight: 600;
	}

	.history {
		margin-top: var(--space-4);
		padding-top: var(--space-3);
		border-top: 1px solid var(--line);
		font-size: var(--text-sm);
	}

	.history summary {
		display: inline-flex;
		align-items: center;
		min-height: 36px;
		color: var(--ink-60);
		font-size: var(--text-xs);
		font-weight: 700;
		letter-spacing: 0.04em;
		text-transform: uppercase;
		cursor: pointer;
	}

	.history summary:hover {
		color: var(--aqua-deep);
	}

	.history ul {
		display: grid;
		gap: var(--space-1);
		margin: var(--space-2) 0 0;
		padding-left: var(--space-5);
		color: var(--ink-60);
		font-size: var(--text-xs);
	}

	@media (max-width: 720px) {
		.row {
			padding: var(--space-4);
		}

		.mode-bar {
			display: flex;
			flex-wrap: nowrap;
			width: 100%;
		}

		.mode-btn {
			flex: 1 1 auto;
			padding: 0.35rem 0.45rem;
			font-size: var(--text-xs);
			white-space: nowrap;
		}

		.confirm-row,
		.inline-row,
		.edit-grid {
			grid-template-columns: 1fr;
			align-items: stretch;
		}

		.action-btn {
			width: 100%;
		}
	}

	.thank-you {
		display: grid;
		gap: var(--space-3);
		margin-top: var(--space-4);
		padding: var(--space-4);
		border: 1px solid #cce7e3;
		border-radius: var(--radius-md);
		background: linear-gradient(135deg, #f0fbf9 0%, #fdf8ec 100%);
	}

	.thank-you.fresh {
		border-color: var(--aqua);
		box-shadow: 0 0 0 3px rgb(5 163 155 / 0.12);
	}

	.ty-head {
		display: flex;
		align-items: flex-start;
		gap: var(--space-3);
	}

	.ty-icon {
		display: grid;
		place-items: center;
		flex: none;
		width: 34px;
		height: 34px;
		border-radius: var(--radius-full);
		background: var(--aqua-deep);
		color: white;
	}

	.ty-icon svg {
		width: 17px;
		height: 17px;
	}

	.ty-title-wrap {
		display: grid;
		gap: 2px;
		flex: 1 1 auto;
		min-width: 0;
	}

	.ty-title {
		margin: 0;
		color: var(--ink);
		font-size: var(--text-sm);
		font-weight: 800;
	}

	.ty-sub {
		margin: 0;
		color: var(--ink-60);
		font-size: var(--text-xs);
		line-height: 1.45;
	}

	.ty-edit-toggle {
		flex: none;
		padding: 4px 10px;
		border: 1px solid var(--border);
		border-radius: var(--radius-full);
		background: var(--surface);
		color: var(--aqua-deep);
		font-size: var(--text-xs);
		font-weight: 700;
		cursor: pointer;
	}

	.ty-edit-toggle:hover {
		border-color: var(--aqua);
		background: var(--aqua-tint);
	}

	.ty-preview {
		margin: 0;
		padding: var(--space-3);
		border-radius: var(--radius-sm);
		background: rgb(255 253 250 / 0.85);
		border: 1px solid var(--line);
		color: var(--ink);
		font-size: var(--text-xs);
		line-height: 1.5;
		font-style: italic;
	}

	.ty-textarea {
		width: 100%;
		padding: var(--space-3);
		border: 1px solid var(--border-strong);
		border-radius: var(--radius-sm);
		background: var(--surface);
		color: var(--ink);
		font-family: var(--font-body);
		font-size: var(--text-xs);
		line-height: 1.5;
		resize: vertical;
	}

	.ty-actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}

	.ty-btn {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		min-height: 36px;
		padding: 0 14px;
		border: 1px solid var(--border-strong);
		border-radius: var(--radius-full);
		background: var(--surface);
		color: var(--ink);
		font-family: var(--font-body);
		font-size: var(--text-xs);
		font-weight: 700;
		text-decoration: none;
		cursor: pointer;
		transition:
			background-color var(--dur-fast) var(--ease),
			border-color var(--dur-fast) var(--ease),
			color var(--dur-fast) var(--ease);
	}

	.ty-btn:hover {
		border-color: var(--aqua-deep);
		background: var(--aqua-tint);
		color: var(--aqua-deep);
	}

	.ty-btn.wa {
		border-color: #16804a;
		background: #16804a;
		color: white;
	}

	.ty-btn.wa:hover {
		border-color: #11663a;
		background: #11663a;
		color: white;
	}

	.ty-btn.copied {
		border-color: var(--aqua-deep);
		background: var(--aqua-deep);
		color: white;
	}
</style>
