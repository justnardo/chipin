<script lang="ts">
	import { browser } from '$app/environment';
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import BankTransferPortal from '$lib/components/BankTransferPortal.svelte';
	import DateSentField from '$lib/components/DateSentField.svelte';
	import Field from '$lib/components/Field.svelte';
	import SiteFooter from '$lib/components/SiteFooter.svelte';
	import SiteHeader from '$lib/components/SiteHeader.svelte';
	import ReceiptScanner from '$lib/components/ReceiptScanner.svelte';
	import StatusChip from '$lib/components/StatusChip.svelte';
	import BankMark from '$lib/components/BankMark.svelte';
	import { getBank, resolveRail, settlementWindow } from '$lib/prototype/banks';
	import { accountTail, type ReceivingAccount } from '$lib/prototype/campaigns';
	import { screenshotContributed, type ExtractedReceipt } from '$lib/prototype/receipt';
	import { dollarsToCents, formatBsd, type ReportSource } from '$lib/prototype/reports';
	import {
		dataMode,
		loadContribution,
		newStatusToken,
		submitDonorReport,
		type CampaignView
	} from '$lib/data';

	const live = dataMode === 'live';

	type Step = 'pledge' | 'transfer' | 'report' | 'done';

	let campaign = $state<CampaignView | null>(null);
	let accounts = $state<ReceivingAccount[]>([]);
	let loaded = $state(false);
	let loadError = $state('');
	let step = $state<Step>('pledge');
	const suggestedAmounts = [25, 50, 100, 200];

	let pledgeInput = $state('50');
	let reportInput = $state('50');
	let transferDate = $state(new Date().toISOString().slice(0, 10));
	let bankReference = $state('');
	let contact = $state('');
	let error = $state('');
	let pledgeCents = $state(5000);
	let submittedId = $state('');
	let statusHref = $state('');
	let selectedSuggestion = $state<number | 'custom'>(50);
	let donorName = $state('');
	/** Raw scanner output, kept so the host's checks compare against the unedited reading. */
	let receipt = $state<ExtractedReceipt | null>(null);
	/** The screenshot itself. Sent to the host only in live mode. */
	let screenshot = $state<File | null>(null);
	let screenshotError = $state('');
	let submitting = $state(false);
	/**
	 * Made once per visit. A retried "Submit" sends the same pair, so if the first
	 * attempt saved but its answer was lost, the donor gets the same report and the
	 * same status link back instead of a refusal and no link.
	 */
	const submitKey = crypto.randomUUID();
	const statusToken = newStatusToken();
	let senderBankId = $state('');
	let reportSource = $state<ReportSource>('manual');
	/** Values the screenshot supplied, so we can tell what the donor then changed. */
	let prefilled = $state<Record<string, string>>({});

	/** Which of the host's accounts the donor is sending to. */
	let accountIndex = $state(0);

	const selectedAccount = $derived(accounts[accountIndex] ?? accounts[0] ?? null);

	const senderBank = $derived(senderBankId ? getBank(senderBankId) : null);
	const rail = $derived(
		selectedAccount && senderBankId ? resolveRail(senderBankId, selectedAccount.bankId) : null
	);
	const window_ = $derived(rail ? settlementWindow(rail) : null);

	/**
	 * The host account at the donor's own bank, when it exists and is not the one
	 * currently selected. Same-bank transfers usually land the same day, so once
	 * the donor tells us where they bank we can point at the faster option — a
	 * suggestion only, never an auto-switch, because the donor may have reasons
	 * (transfer limits, which of their accounts has funds) we cannot see.
	 */
	const sameBankIndex = $derived(
		senderBankId && senderBankId !== 'other'
			? accounts.findIndex((a) => a.bankId === senderBankId)
			: -1
	);
	const sameBankSuggestion = $derived(
		// Compare BANKS, not list positions. findIndex returns the first account
		// at the donor's bank, so a host with chequing + savings there made this
		// fire while the donor was already on a same-bank account — promising a
		// speed-up that resolveRail returns 'internal' for either way, next to a
		// row already badged "Same bank as you".
		sameBankIndex >= 0 && selectedAccount?.bankId !== senderBankId ? accounts[sameBankIndex] : null
	);

	/** Fields the donor edited after the scanner filled them in. */
	const editedFields = $derived(
		Object.entries(prefilled)
			.filter(([key, value]) => {
				if (key === 'reportInput') return reportInput.trim() !== value;
				if (key === 'transferDate') return transferDate !== value;
				if (key === 'bankReference') return bankReference.trim() !== value;
				return false;
			})
			.map(([key]) => key)
	);

	function applyExtraction(read: ExtractedReceipt) {
		const receipt = read;
		const next: Record<string, string> = {};

		if (receipt.amountCents) {
			reportInput = (receipt.amountCents.value / 100).toFixed(2);
			next.reportInput = reportInput;
		}
		if (receipt.transferDate) {
			transferDate = receipt.transferDate.value;
			next.transferDate = transferDate;
		}
		if (receipt.reference) {
			bankReference = receipt.reference.value;
			next.bankReference = bankReference;
		}
		// Decide provenance BEFORE adopting the bank, so "did the image tell us this?"
		// is answered against what the donor had already chosen.
		const contributed = screenshotContributed(receipt, Boolean(senderBankId));

		if (receipt.bankId && !senderBankId) {
			senderBankId = receipt.bankId.value;
		}

		prefilled = next;
		if (contributed) reportSource = 'screenshot';
		setReceipt(read);
	}

	const slug = $derived(page.params.slug ?? '');
	const campaignHref = $derived(
		campaign ? resolve('/c/[slug]', { slug: campaign.slug }) : resolve('/')
	);

	function setReceipt(read: ExtractedReceipt) {
		receipt = read;
	}

	$effect(() => {
		if (!browser) return;
		const wanted = slug;
		loaded = false;
		loadError = '';
		loadContribution(wanted)
			.then((result) => {
				if (wanted !== slug) return;
				campaign = result?.campaign ?? null;
				accounts = result?.accounts ?? [];
			})
			.catch(() => {
				loadError = 'Could not load this campaign. Check your connection and reload.';
			})
			.finally(() => {
				loaded = true;
			});
	});

	function pickAmount(amount: number) {
		selectedSuggestion = amount;
		pledgeInput = String(amount);
		error = '';
	}

	function pickCustom() {
		selectedSuggestion = 'custom';
	}

	function goTransfer(event: Event) {
		event.preventDefault();
		const cents = dollarsToCents(pledgeInput);
		if (cents === null) {
			error = 'Enter a pledge amount greater than zero.';
			return;
		}
		error = '';
		pledgeCents = cents;
		reportInput = (cents / 100).toFixed(2);
		step = 'transfer';
	}

	function goReport() {
		error = '';
		step = 'report';
	}

	async function submitReport(event: Event) {
		event.preventDefault();
		if (!campaign || submitting) return;
		const cents = dollarsToCents(reportInput);
		if (cents === null) {
			error = 'Enter the amount you sent.';
			return;
		}
		if (!transferDate) {
			error = 'Choose the date you sent the transfer.';
			return;
		}
		error = '';
		submitting = true;
		try {
			const result = await submitDonorReport({
				campaign,
				account: selectedAccount,
				pledgeCents,
				reportedCents: cents,
				transferDate,
				senderBankId,
				bankReference: bankReference.trim(),
				contact: contact.trim(),
				donorName: donorName.trim(),
				source: reportSource,
				receipt: reportSource === 'screenshot' ? receipt : null,
				editedFields,
				submitKey,
				statusToken,
				screenshot: live ? screenshot : null
			});
			screenshotError = result.screenshotError ?? '';
			submittedId = result.statusToken.slice(0, 8);
			statusHref = resolve('/c/[slug]/status/[token]', {
				slug: campaign.slug,
				token: result.statusToken
			});
			step = 'done';
		} catch (err) {
			error =
				err instanceof Error && err.name === 'ChipInError'
					? err.message
					: 'Your report did not send. Check your connection and try again.';
		} finally {
			submitting = false;
		}
	}
</script>

<svelte:head>
	<title>Chip in | {campaign?.title ?? 'Campaign'}</title>
	<meta
		name="description"
		content="Report a transfer you sent to a ChipIn campaign. No money moves through ChipIn."
	/>
	<meta name="robots" content="noindex" />
</svelte:head>

{#if !live}
	<div class="prototype-banner">
		<strong>Product prototype</strong>
		<span>Fictional flow only. No money can be sent through ChipIn.</span>
	</div>
{/if}

<SiteHeader links={[{ label: 'Back to campaign', href: campaignHref }]} showStartAction={false} />

<main class="shell">
	{#if !loaded}
		<p class="lede" role="status">Loading campaign…</p>
	{:else if loadError}
		<section class="card">
			<h2>Could not load this campaign</h2>
			<p>{loadError}</p>
		</section>
	{:else if !campaign}
		<section class="card">
			<h2>Campaign not found</h2>
			{#if live}
				<p>Check the link you were sent, or browse live campaigns.</p>
				<a class="primary" href={resolve('/discover')}>Browse campaigns</a>
			{:else}
				<p>Start a campaign in this browser, then chip in from that page.</p>
				<a class="primary" href={resolve('/start')}>Start a campaign</a>
			{/if}
		</section>
	{:else if live && campaign.status !== 'active'}
		<section class="card">
			<h2>{campaign.title}</h2>
			<p>
				This campaign is not taking contributions right now. Do not send money to any account you
				were given for it until the page says it is open again.
			</p>
			<a class="ghost" href={campaignHref}>Back to campaign</a>
		</section>
	{:else}
		<p class="eyebrow">Chip in</p>
		<h1>{campaign.title}</h1>
		<p class="lede">
			Hosted by {campaign.hostName}. You send money outside ChipIn. ChipIn only records what you
			report and what the host marks received.
		</p>

		<ol class="steps" aria-label="Contribution steps">
			<li class:current={step === 'pledge'} class:done={step !== 'pledge'}>1. Pledge</li>
			<li class:current={step === 'transfer'} class:done={step === 'report' || step === 'done'}>
				2. Transfer
			</li>
			<li class:current={step === 'report'} class:done={step === 'done'}>3. Report</li>
			<li class:current={step === 'done'}>4. Done</li>
		</ol>

		{#if step === 'pledge'}
			<form class="card" onsubmit={goTransfer}>
				<h2>Choose an amount</h2>
				<p>
					Same familiar first step as other fundraisers — then you send it with your own bank.
					ChipIn does not charge your card.
				</p>
				<div class="amount-grid" role="group" aria-label="Suggested amounts">
					{#each suggestedAmounts as amount (amount)}
						<button
							type="button"
							class="amount-chip"
							class:selected={selectedSuggestion === amount}
							onclick={() => pickAmount(amount)}
						>
							${amount}
						</button>
					{/each}
					<button
						type="button"
						class="amount-chip"
						class:selected={selectedSuggestion === 'custom'}
						onclick={pickCustom}
					>
						Other
					</button>
				</div>
				<Field label="Amount (BSD)">
					<input
						type="text"
						inputmode="decimal"
						bind:value={pledgeInput}
						oninput={() => (selectedSuggestion = 'custom')}
						required
					/>
				</Field>
				{#if error}
					<p class="error" role="alert">{error}</p>
				{/if}
				<button type="submit" class="primary">Continue to transfer steps</button>
			</form>
		{:else if step === 'transfer'}
			<section class="stack">
				<div class="card">
					<StatusChip label="Send outside ChipIn" tone="pending" />
					<h2>Transfer {formatBsd(pledgeCents)} with your bank</h2>
					<p>
						Copy the details below into your own banking app or wallet. ChipIn does not collect,
						hold, or move this money — you are sending it directly to the host.
					</p>
				</div>

				{#if selectedAccount}
					{#if accounts.length > 1}
						<div class="card account-picker">
							<h2>Pick the bank that works for you</h2>
							<p>
								{campaign.hostName} can receive at {accounts.length} places. Sending inside your own bank
								usually arrives the same day.
							</p>
							<div class="account-options" role="group" aria-label="Host's receiving accounts">
								{#each accounts as account, index (index)}
									{@const bank = getBank(account.bankId)}
									<button
										type="button"
										class="account-option"
										class:selected={index === accountIndex}
										aria-pressed={index === accountIndex}
										onclick={() => (accountIndex = index)}
									>
										{#if bank}
											<BankMark {bank} size="sm" />
										{/if}
										<span class="account-option-text">
											<strong>{bank?.shortName ?? 'Unrecognised channel'}</strong>
											{#if accounts.filter((a) => a.bankId === account.bankId).length > 1}
												<!-- Two accounts at one institution are a real case (chequing +
												     savings). Without the tail they were two identical buttons
												     wired to different account numbers. -->
												<em class="account-discriminator"
													>{account.accountName} · ••{accountTail(account)}</em
												>
											{/if}
											{#if senderBankId && account.bankId === senderBankId}
												<em>Same bank as you — usually same day</em>
											{/if}
										</span>
									</button>
								{/each}
							</div>
						</div>
					{/if}

					{#if sameBankSuggestion}
						{@const suggestedBank = getBank(sameBankSuggestion.bankId)}
						<div class="same-bank-tip" role="status">
							<p>
								You bank with {suggestedBank?.shortName ?? sameBankSuggestion.bankId}, and so does
								{campaign.hostName} — sending there usually arrives the same day instead of taking days.
							</p>
							<button type="button" onclick={() => (accountIndex = sameBankIndex)}>
								Use their {suggestedBank?.shortName ?? sameBankSuggestion.bankId} account
							</button>
						</div>
					{/if}

					<BankTransferPortal
						receiving={selectedAccount}
						hostName={campaign.hostName}
						amountCents={pledgeCents}
						bind:senderBankId
					/>
				{:else}
					<div class="card">
						<h2>This host has not added transfer details yet</h2>
						<p>
							Ask the host to add their receiving details to the campaign, then come back. You can
							still record a transfer you have already sent.
						</p>
					</div>
				{/if}

				<div class="card">
					<h2>{accounts.length > 0 ? 'When you have sent it' : 'Already sent it another way?'}</h2>
					{#if accounts.length > 0}
						<ul>
							<li>Save the confirmation screen — you can upload it on the next step.</li>
							<li>Save any bank-generated reference you see after sending.</li>
							{#if window_}
								<li>{window_.donorGuidance}</li>
							{/if}
						</ul>
					{:else}
						<!--
							With no receiving details on the campaign there is nothing here for
							the donor to have paid, so the standard CTA read as an invitation to
							report a transfer they could not have made. The path stays open —
							people do send money after arranging it privately — but it is named
							for what it is, and the host is told the report cannot be matched.
						-->
						<p>
							If you already sent this host money some other way, you can still record it. Without
							receiving details on the campaign, the host will not be able to match your report to
							an account — they will have to recognise it themselves.
						</p>
					{/if}
					<button type="button" class="primary" onclick={goReport}>
						{accounts.length > 0
							? 'I have sent it — report now'
							: 'Record a transfer I already sent'}
					</button>
				</div>
			</section>
		{:else if step === 'report'}
			<section class="stack">
				<ReceiptScanner onextract={applyExtraction} onfile={(file) => (screenshot = file)} {live} />

				<form class="card" onsubmit={submitReport}>
					<h2>Report what you sent</h2>
					<p>The host will compare this with their own bank statement.</p>

					{#if reportSource === 'screenshot'}
						<p class="prefill-note" role="status">
							Some fields were filled in from your screenshot. Check each one — ChipIn read them
							from an image and has not confirmed anything with a bank.
						</p>
					{/if}

					<Field label="Amount sent (BSD)">
						<input type="text" inputmode="decimal" bind:value={reportInput} required />
					</Field>
					<DateSentField bind:value={transferDate} />
					<Field
						label="Reference number your bank showed you (optional)"
						hint="Helps the host find your transfer on their statement."
					>
						<input type="text" bind:value={bankReference} placeholder="If your bank showed one" />
					</Field>
					<Field
						label="Your name (optional)"
						hint="Only the host sees this. Leave it blank to stay anonymous."
					>
						<input type="text" bind:value={donorName} maxlength="80" autocomplete="name" />
					</Field>
					<Field
						label="Contact for follow-up (optional)"
						hint="Only the host sees this, and only if they need to ask you something."
					>
						<input type="text" bind:value={contact} placeholder="Email or mobile" />
					</Field>
					{#if error}
						<p class="error" role="alert">{error}</p>
					{/if}
					<button type="submit" class="primary" disabled={submitting}>
						{submitting ? 'Sending…' : 'Submit report'}
					</button>
				</form>
			</section>
		{:else}
			<section class="card done">
				<StatusChip label="Reported — waiting on host" tone="pending" />
				<h2>You're all set — the host can see your report</h2>
				<p>
					Report <code>{submittedId}</code> for {formatBsd(
						dollarsToCents(reportInput) ?? pledgeCents
					)}. Public progress only moves when the host marks what arrived.
				</p>
				{#if screenshotError}
					<p class="error" role="alert">
						{screenshotError} Your report still went through. You can add the screenshot from your status
						link.
					</p>
				{/if}
				{#if window_ && senderBank}
					<p class="status-note">
						<strong>{window_.label}.</strong>
						{window_.donorGuidance} The host will not see it on their statement before then, so give them
						that time before following up.
					</p>
				{/if}
				{#if live}
					<p class="status-note">
						<strong>Save your private status link now.</strong> It is the only way to see what the host
						found or answer their questions, and ChipIn cannot show it to you again. Bookmark it or send
						it to yourself on WhatsApp.
					</p>
				{:else}
					<p class="status-note">
						Keep your private status link. In a live product this would be emailed or texted; here
						it stays in this browser on this device.
					</p>
				{/if}
				<div class="done-actions">
					{#if statusHref}
						<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- statusHref comes from resolve() -->
						<a class="primary" href={statusHref}>Open your status link</a>
					{/if}
					{#if !live}
						<a class="ghost" href={resolve('/c/[slug]/host', { slug: campaign.slug })}>
							Open host view (prototype)
						</a>
					{/if}
					<a class="ghost" href={campaignHref}>Back to campaign</a>
				</div>
			</section>
		{/if}
	{/if}
</main>

<SiteFooter />

<style>
	.prototype-banner {
		display: flex;
		flex-wrap: wrap;
		min-height: 40px;
		align-items: center;
		justify-content: center;
		gap: var(--space-2);
		padding: var(--space-2) var(--space-4);
		background: var(--gold-tint);
		font-size: var(--text-sm);
		text-align: center;
	}

	.prototype-banner strong {
		font-family: var(--font-display);
	}

	/* .shell supplies the gutters; the cap keeps the transfer steps at a
	   single readable column. */
	main {
		max-width: 720px;
		margin-inline: auto;
		padding-block: var(--space-7) var(--space-9);
	}

	h1 {
		margin: 0 0 var(--space-4);
	}

	.lede {
		max-width: 54ch;
		margin: 0 0 var(--space-6);
		color: var(--ink-60);
		font-size: var(--text-lg);
	}

	/*
	 * A rail, not four filled boxes. The boxes gave no sense of sequence, wrapped
	 * to a 2x2 grid on phones (two rows of chrome before the actual task), and
	 * set their labels in --ink-40 on --paper-2 at 2.44:1, which is unreadable.
	 */
	.steps {
		display: flex;
		padding: 0;
		margin: 0 0 var(--space-6);
		list-style: none;
		font-size: var(--text-xs);
		font-weight: 600;
		counter-reset: step;
	}

	.steps li {
		position: relative;
		display: flex;
		flex: 1;
		min-width: 0;
		flex-direction: column;
		align-items: center;
		gap: var(--space-2);
		padding-top: 26px;
		color: var(--ink-60);
		text-align: center;
	}

	/* The dot */
	.steps li::before {
		position: absolute;
		z-index: 1;
		top: 0;
		width: 18px;
		height: 18px;
		border: 2px solid var(--border);
		border-radius: var(--radius-full);
		background: var(--surface);
		content: '';
	}

	/* The connecting rule, drawn from each step back toward the previous one */
	.steps li + li::after {
		position: absolute;
		top: 8px;
		right: 50%;
		left: -50%;
		height: 2px;
		background: var(--border);
		content: '';
	}

	.steps li.current {
		color: var(--ink);
		font-weight: 700;
	}

	.steps li.current::before {
		border-color: var(--gold);
		background: var(--gold);
		box-shadow: 0 0 0 3px var(--paper);
	}

	.steps li.done::before {
		border-color: var(--aqua-deep);
		background: var(--aqua-deep);
	}

	/* Only segments behind a completed step fill in. Colouring the one after the
	   current step would claim progress the donor has not made yet. */
	.steps li.done + li::after {
		background: var(--aqua-deep);
	}

	.stack {
		display: grid;
		gap: var(--space-5);
	}

	.account-options {
		display: grid;
		gap: var(--space-2);
		margin-top: var(--space-4);
	}

	.account-option {
		display: flex;
		align-items: center;
		gap: var(--space-3);
		min-height: 56px;
		padding: var(--space-3);
		border: 1px solid var(--line);
		border-radius: var(--radius-sm);
		background: var(--paper);
		color: var(--ink);
		font-size: var(--text-sm);
		text-align: left;
		cursor: pointer;
	}

	.account-option.selected {
		border-color: var(--ink);
		box-shadow: inset 0 0 0 1px var(--ink);
	}

	.account-discriminator {
		display: block;
		color: var(--ink-60);
		font-size: var(--text-xs);
		font-style: normal;
		font-weight: 400;
	}

	.account-option-text {
		display: grid;
		gap: 2px;
	}

	.account-option-text em {
		color: var(--aqua-deep);
		font-size: var(--text-xs);
		font-style: normal;
		font-weight: 700;
	}

	.same-bank-tip {
		display: grid;
		gap: var(--space-3);
		padding: var(--space-4);
		border-radius: var(--radius-md);
		background: var(--gold-tint);
	}

	.same-bank-tip p {
		margin: 0;
		font-size: var(--text-sm);
	}

	.same-bank-tip button {
		min-height: 44px;
		justify-self: start;
		padding: 0 var(--space-4);
		border: 1px solid var(--ink);
		border-radius: var(--radius-sm);
		background: var(--paper);
		color: var(--ink);
		font-size: var(--text-sm);
		font-weight: 700;
		cursor: pointer;
	}

	.prefill-note {
		margin: 0 0 var(--space-4);
		padding: var(--space-3);
		border-radius: var(--radius-sm);
		background: var(--gold-tint);
		color: var(--ink-60);
		font-size: var(--text-sm);
	}

	/* Both cards here are forms, so the card spaces its own fields. */
	form.card {
		display: grid;
		gap: var(--space-4);
		align-content: start;
	}

	.card h2 {
		margin: var(--space-4) 0 var(--space-3);
		font-size: var(--text-xl);
	}

	.card > p,
	.card li {
		color: var(--ink-60);
	}

	.card ul {
		padding-left: var(--space-5);
		margin: 0 0 var(--space-5);
	}

	.amount-grid {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: var(--space-3);
		margin: var(--space-5) 0;
	}

	.amount-chip {
		min-height: 52px;
		border: 1px solid var(--line);
		border-radius: var(--radius-md);
		color: var(--ink);
		background: var(--paper);
		font-family: var(--font-display);
		font-size: var(--text-lg);
		font-weight: 700;
		cursor: pointer;
	}

	.amount-chip.selected {
		border-color: var(--aqua-deep);
		color: var(--aqua-deep);
		background: var(--aqua-tint);
		box-shadow: inset 0 0 0 1px var(--aqua-deep);
	}

	.error {
		margin: 0 0 var(--space-4);
		color: var(--status-dispute);
		font-size: var(--text-sm);
		font-weight: 600;
	}

	.done-actions {
		display: grid;
		gap: var(--space-3);
		margin-top: var(--space-5);
	}

	.status-note {
		margin: var(--space-4) 0 0;
		color: var(--ink-60);
		font-size: var(--text-sm);
	}

	.done code {
		font-family: var(--font-mono);
	}

	@media (max-width: 520px) {
		/* The rail stays one row at every width — it never wraps now, so the old
		   2x2 fallback would only reintroduce the two-rows-of-chrome problem. */
		.steps li {
			font-size: 11px;
		}
	}
</style>
