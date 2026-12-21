<script lang="ts">
	import ConsentNote from '#lib/components/ConsentNote.svelte';
	import { browser } from '$app/env';
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import BankTransferPortal from '#lib/components/BankTransferPortal.svelte';
	import CelebrationBurst from '#lib/components/CelebrationBurst.svelte';
	import DonorBadgeButton from '#lib/components/DonorBadgeButton.svelte';
	import DateSentField from '#lib/components/DateSentField.svelte';
	import Field from '#lib/components/Field.svelte';
	import ReceiptScanner from '#lib/components/ReceiptScanner.svelte';
	import ShareButtons from '#lib/components/ShareButtons.svelte';
	import BankMark from '#lib/components/BankMark.svelte';
	import { isDateInRange, localIsoDay } from '#lib/calendar.ts';
	import { firstNameOf } from '#lib/celebration.ts';
	import { getBank, resolveRail, settlementWindow } from '#lib/prototype/banks.ts';
	import { accountTail, formatGoal, type ReceivingAccount } from '#lib/prototype/campaigns.ts';
	import { screenshotContributed, type ExtractedReceipt } from '#lib/prototype/receipt.ts';
	import { dollarsToCents, formatBsd, type ReportSource } from '#lib/prototype/reports.ts';
	import {
		dataMode,
		loadContribution,
		newStatusToken,
		showDonorName,
		attributeGiftToTeamPage,
		loadTeamPage,
		submitDonorReport,
		type CampaignView
	} from '#lib/data/index.ts';

	const live = dataMode === 'live';

	/** ?team=<slug>: this gift is coming through a supporter's team page. */
	const teamSlug = $derived(page.url.searchParams.get('team') ?? '');
	let teamName = $state('');
	$effect(() => {
		const wanted = teamSlug;
		teamName = '';
		if (!live || !wanted) return;
		loadTeamPage(wanted)
			.then((t) => {
				if (wanted === teamSlug && t && !t.hidden) teamName = t.displayName;
			})
			.catch(() => undefined);
	});

	type Step = 'pledge' | 'transfer' | 'report' | 'done';

	const STEPS: Array<{ id: Exclude<Step, 'done'>; label: string }> = [
		{ id: 'pledge', label: 'Amount' },
		{ id: 'transfer', label: 'Transfer' },
		{ id: 'report', label: 'Confirm' }
	];

	let campaign = $state<CampaignView | null>(null);
	let accounts = $state<ReceivingAccount[]>([]);
	let loaded = $state(false);
	let loadError = $state('');
	let step = $state<Step>('pledge');
	const suggestedAmounts = [25, 50, 100, 250];

	let pledgeInput = $state('50');
	let reportInput = $state('50');
	/**
	 * Today on the donor's own calendar. toISOString() is UTC, so from 7pm in
	 * Nassau it said "tomorrow", and the date field then refused its own default.
	 */
	let transferDate = $state(new Date().toLocaleDateString('en-CA'));
	let bankReference = $state('');
	let contact = $state('');
	let error = $state('');
	let pledgeCents = $state(5000);
	let submittedCents = $state(0);
	let celebrationBurst = $state(0);
	let submittedId = $state('');
	let statusHref = $state('');
	let selectedSuggestion = $state<number | 'custom'>(50);
	let donorName = $state('');
	/** The donor's choice to show their name with their gift on the campaign page. */
	let showName = $state(false);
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
		const next: Record<string, string> = {};

		if (read.amountCents) {
			reportInput = (read.amountCents.value / 100).toFixed(2);
			next.reportInput = reportInput;
		}
		if (read.transferDate) {
			transferDate = read.transferDate.value;
			next.transferDate = transferDate;
		}
		if (read.reference) {
			bankReference = read.reference.value;
			next.bankReference = bankReference;
		}
		// Decide provenance BEFORE adopting the bank, so "did the image tell us this?"
		// is answered against what the donor had already chosen.
		const contributed = screenshotContributed(read, Boolean(senderBankId));

		if (read.bankId && !senderBankId) {
			senderBankId = read.bankId.value;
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

	/** Where the bar would be if this pledge arrived. Shown, never assumed. */
	const pledgePreviewCents = $derived(dollarsToCents(pledgeInput) ?? 0);

	const nowPercent = $derived(
		campaign?.goalCents ? Math.min(100, (campaign.attestedCents / campaign.goalCents) * 100) : 0
	);

	const afterPercent = $derived(
		campaign?.goalCents
			? Math.min(100, ((campaign.attestedCents + pledgePreviewCents) / campaign.goalCents) * 100)
			: 0
	);

	const donorFirstName = $derived(firstNameOf(donorName));
	const doneGiftCents = $derived(submittedCents || dollarsToCents(reportInput) || pledgeCents);

	const doneAfterPercent = $derived(
		campaign?.goalCents
			? Math.min(100, ((campaign.attestedCents + doneGiftCents) / campaign.goalCents) * 100)
			: 0
	);

	const doneAddedPercent = $derived(Math.max(0, doneAfterPercent - nowPercent));
	const stepNumber = $derived(step === 'pledge' ? 1 : step === 'transfer' ? 2 : 3);

	/** Back goes one step back, and from the first step to the campaign. */
	function back(event: MouseEvent) {
		if (step === 'transfer') {
			event.preventDefault();
			step = 'pledge';
		} else if (step === 'report') {
			event.preventDefault();
			step = 'transfer';
		}
		error = '';
	}

	function jumpBack(target: Exclude<Step, 'done'>) {
		error = '';
		step = target;
		if (browser) window.scrollTo({ top: 0, behavior: 'smooth' });
	}

	const statusUrl = $derived(
		statusHref && browser ? new URL(statusHref, window.location.origin).href : ''
	);
	let copied = $state(false);

	async function copyStatus() {
		if (!statusUrl) return;
		try {
			await navigator.clipboard.writeText(statusUrl);
			copied = true;
			setTimeout(() => (copied = false), 2000);
		} catch {
			copied = false;
		}
	}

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
		window.scrollTo({ top: 0 });
	}

	function goReport() {
		error = '';
		step = 'report';
		window.scrollTo({ top: 0 });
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
		const todayLocal = localIsoDay(0);
		if (!isDateInRange(transferDate, '', todayLocal)) {
			error = 'The transfer date cannot be in the future. Choose the date you sent it.';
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
			if (live && showName && donorName.trim()) {
				// Best effort: the gift is reported either way.
				void showDonorName(result.statusToken, true);
			}
			if (live && teamSlug && teamName) {
				// Best effort: the gift is reported either way.
				void attributeGiftToTeamPage(result.statusToken, teamSlug);
			}
			submittedCents = cents;
			submittedId = result.statusToken.slice(0, 8);
			statusHref = resolve('/c/[slug]/status/[token]', {
				slug: campaign.slug,
				token: result.statusToken
			});
			celebrationBurst += 1;
			step = 'done';
			window.scrollTo({ top: 0 });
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
		content="Send directly from your Bahamian bank to the host and let them know on ChipIn — 0% platform fees."
	/>
	<meta name="robots" content="noindex" />
</svelte:head>

{#if !live}
	<div class="prototype-banner">
		<strong>Product prototype</strong>
		<span>Interactive walkthrough — no real bank transfer is made here.</span>
	</div>
{/if}

<!--
	A focused flow, like a checkout: no site menu or footer to wander into, a
	clean campaign header + numbered stepper, and one clear action at the bottom.
-->
<div class="flow-bg">
	<div class="flow">
		{#if !loaded}
			<div class="loading-card" role="status">
				<p>Loading fundraiser…</p>
			</div>
		{:else if loadError}
			<section class="state-card">
				<h2>Could not load this campaign</h2>
				<p>{loadError}</p>
			</section>
		{:else if !campaign}
			<section class="state-card">
				<h2>Campaign not found</h2>
				{#if live}
					<p>Check the link you were sent, or browse live Bahamian fundraisers.</p>

					<a class="primary" href={resolve('discover')}>Browse fundraisers</a>
				{:else}
					<p>Start a campaign in this browser, then chip in from that page.</p>

					<a class="primary" href={resolve('start')}>Start a ChipIn</a>
				{/if}
			</section>
		{:else if live && campaign.status !== 'active'}
			<section class="state-card">
				<h2>{campaign.title}</h2>
				<p>
					This campaign is not taking contributions right now. Do not send money to any account you
					were given for it until the page says it is open again.
				</p>
				<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- campaignHref comes from resolve() -->
				<a class="secondary" href={campaignHref}>Back to campaign</a>
			</section>
		{:else}
			{#if step !== 'done'}
				<header class="flow-top">
					<div class="flow-bar">
						<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- campaignHref comes from resolve() -->

						<a class="back-btn" href={campaignHref} onclick={back}>
							<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"></path></svg>

							<span class="visually-hidden">
								{step === 'pledge' ? 'Back to the campaign' : 'Back a step'}
							</span>
						</a>

						<div class="campaign-pill">
							{#if campaign.coverImage}
								<img src={campaign.coverImage} alt="" width="36" height="36" />
							{/if}
							<div class="campaign-pill-text">
								<p class="campaign-name">{campaign.title}</p>
								<p class="campaign-sub">0% fee · Direct to {campaign.hostName}</p>
							</div>
						</div>
					</div>

					<ol class="stepper" aria-label="Contribution progress">
						{#each STEPS as item, i (item.id)}
							{@const idx = i + 1}
							{@const isDone = idx < stepNumber}
							{@const isCurrent = idx === stepNumber}
							<li
								class:done={isDone}
								class:current={isCurrent}
								aria-current={isCurrent ? 'step' : undefined}
							>
								{#if isDone}
									<button
										type="button"
										class="step-btn"
										aria-label="Go back to step {idx}: {item.label}"
										onclick={() => jumpBack(item.id)}
									>
										<span class="step-dot" aria-hidden="true">
											<svg viewBox="0 0 16 16"><path d="m3.5 8.5 3 3 6-6.5"></path></svg>
										</span>
										<span class="step-label">{item.label}</span>
									</button>
								{:else}
									<div class="step-node">
										<span class="step-dot tabular" aria-hidden="true">{idx}</span>
										<span class="step-label">{item.label}</span>
									</div>
								{/if}
							</li>
						{/each}
					</ol>
				</header>

				{#if teamName}
					<p class="through">
						<span class="coin" aria-hidden="true"></span>
						Chipping in through <strong>{teamName}</strong>’s page. Every dollar goes to {campaign.hostName}.
					</p>
				{/if}
			{/if}

			{#if step === 'pledge'}
				<form class="step-card" onsubmit={goTransfer}>
					<div class="step-head">
						<p class="eyebrow">Step 1 · Choose amount</p>
						<h1>How much would you like to chip in?</h1>
					</div>

					<label class="amount-box">
						<span class="visually-hidden">Amount in Bahamian dollars</span>
						<span class="currency" aria-hidden="true">$</span>
						<input
							type="text"
							inputmode="decimal"
							bind:value={pledgeInput}
							oninput={() => (selectedSuggestion = 'custom')}
							onfocus={pickCustom}
							required
							autocomplete="off"
						/>
						<span class="code" aria-hidden="true">BSD</span>
					</label>

					<div class="amount-grid" role="group" aria-label="Suggested amounts">
						{#each suggestedAmounts as amount (amount)}
							<button
								type="button"
								class="amount-chip tabular"
								class:selected={selectedSuggestion === amount}
								aria-pressed={selectedSuggestion === amount}
								onclick={() => pickAmount(amount)}
							>
								${amount}
							</button>
						{/each}
					</div>

					{#if pledgePreviewCents > 0 && campaign.goalCents > 0}
						<div class="impact-box" aria-live="polite">
							<div class="mini-bar" aria-hidden="true">
								<span class="now" style:width="{nowPercent}%"></span>
								<span class="add" style:width="{Math.max(0, afterPercent - nowPercent)}%"></span>
							</div>
							<p>
								<strong>
									{formatBsd(pledgePreviewCents)} brings them to {Math.round(afterPercent)}%
								</strong>
								of their goal.
							</p>
						</div>
					{/if}

					{#if error}
						<p class="error" role="alert">{error}</p>
					{/if}

					<div class="action-bar">
						<button type="submit" class="primary">
							Continue{pledgePreviewCents > 0 ? ` with ${formatBsd(pledgePreviewCents)}` : ''}
						</button>
						<p class="fine">0% platform fee · No card needed · Send straight from your bank.</p>
					</div>
				</form>
			{:else if step === 'transfer'}
				<section class="step-stack">
					<div class="step-intro">
						<p class="eyebrow">Step 2 · Direct bank transfer</p>
						<h1>Send {formatBsd(pledgeCents)} from your bank</h1>
						<p class="sub">
							Copy these details into your Bahamian banking app. Every dollar goes straight to {campaign.hostName}.
						</p>
					</div>

					{#if selectedAccount}
						{#if accounts.length > 1}
							<div class="surface-box account-picker">
								<h2>Pick the bank that works for you</h2>
								<p>
									{campaign.hostName} can receive at {accounts.length} places. Sending inside your own
									bank usually arrives the same day.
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
													<em class="account-discriminator">
														{account.accountName} · ••{accountTail(account)}
													</em>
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
									<strong>Faster same-bank option:</strong> You bank with {suggestedBank?.shortName ??
										sameBankSuggestion.bankId}, and so does {campaign.hostName} — transfers inside the
									same bank usually arrive the same day.
								</p>

								<button type="button" onclick={() => (accountIndex = sameBankIndex)}>
									Switch to their {suggestedBank?.shortName ?? sameBankSuggestion.bankId} account
								</button>
							</div>
						{/if}

						<BankTransferPortal
							receiving={selectedAccount}
							hostName={campaign.hostName}
							amountCents={pledgeCents}
							bind:senderBankId
						/>

						<p class="warning">
							<svg viewBox="0 0 24 24" aria-hidden="true">
								<path d="M12 3 2.5 20h19L12 3Z"></path>
								<path d="M12 10v4M12 17v.5"></path>
							</svg>
							<span>
								Only send to these details. ChipIn will never ask you to send money anywhere else.
							</span>
						</p>

						<ul class="tips">
							<li>Take a screenshot of your confirmation — it fills in the next step for you.</li>
							{#if window_}
								<li>{window_.donorGuidance}</li>
							{/if}
						</ul>
					{:else}
						<div class="surface-box">
							<h2>This host has not added transfer details yet</h2>
							<p>
								If you already sent this host money some other way, you can still record it. Without
								receiving details on the campaign, the host will not be able to match your report to
								an account — they will have to recognise it themselves.
							</p>
						</div>
					{/if}

					<div class="action-bar">
						<button type="button" class="primary" onclick={goReport}>
							{accounts.length > 0
								? 'I’ve sent the transfer →'
								: 'Record a transfer I already sent'}
						</button>
					</div>
				</section>
			{:else if step === 'report'}
				<section class="step-stack">
					<div class="step-intro">
						<p class="eyebrow">Step 3 · Confirm your transfer</p>
						<h1>Tell the host you sent it</h1>
						<p class="sub">
							They check their bank statement, confirm it arrived, and your gift joins the total.
						</p>
					</div>

					<ReceiptScanner
						onextract={applyExtraction}
						onfile={(file) => (screenshot = file)}
						{live}
					/>

					<form class="surface-box report-form" id="report-form" onsubmit={submitReport}>
						{#if reportSource === 'screenshot'}
							<p class="prefill-note" role="status">
								Some fields were filled in from your screenshot. Double-check each one — ChipIn read
								them from an image and has not confirmed anything with a bank.
							</p>
						{/if}

						<Field label="Amount sent (BSD)">
							<input type="text" inputmode="decimal" bind:value={reportInput} required />
						</Field>
						<DateSentField bind:value={transferDate} />
						<Field
							label="Reference number your bank showed you (optional)"
							hint="Helps the host match your transfer on their statement."
						>
							<input type="text" bind:value={bankReference} placeholder="If your bank showed one" />
						</Field>
						<Field
							label="Your name (optional)"
							hint="The host sees this. Leave it blank to stay anonymous."
						>
							<input type="text" bind:value={donorName} maxlength="80" autocomplete="name" />
						</Field>
						{#if live && donorName.trim()}
							<label class="check">
								<input type="checkbox" bind:checked={showName} />
								<span>
									Show my name with my gift on the campaign page once the host confirms it.
									<em>Otherwise it shows as “A neighbour”.</em>
								</span>
							</label>
						{/if}
						<Field
							label="Email or mobile for updates (optional)"
							hint="So the host can notify you when it’s confirmed, or ask a question."
						>
							<input type="text" bind:value={contact} placeholder="you@example.com" />
						</Field>
						{#if error}
							<p class="error" role="alert">{error}</p>
						{/if}
					</form>

					<div class="action-bar">
						<button type="submit" form="report-form" class="primary" disabled={submitting}>
							{submitting ? 'Sending…' : 'Send to the host'}
						</button>
						<p class="fine">Only the host sees your screenshot and transfer reference.</p>
						<ConsentNote lead="By sending this you agree to ChipIn’s" />
					</div>
				</section>
			{:else}
				<CelebrationBurst active={step === 'done'} burst={celebrationBurst} variant="donate" />
				<section class="done-card">
					<button
						type="button"
						class="done-coin"
						aria-label="Replay celebration confetti"
						onclick={() => (celebrationBurst += 1)}
					>
						<span class="sparkle s1" aria-hidden="true">✦</span>
						<span class="sparkle s2" aria-hidden="true">✦</span>
						<span class="sparkle s3" aria-hidden="true">✧</span>
						<svg viewBox="0 0 24 24" aria-hidden="true">
							<path
								d="M12 20.4s-6.8-4.4-8.8-8.1C1.8 9.6 3.2 6.2 6.4 5.7c2-.3 3.8.7 4.8 2.2 1-1.5 2.8-2.5 4.8-2.2 3.2.5 4.6 3.9 3.2 6.6-2 3.7-8.8 8.1-8.8 8.1Z"
							></path>
						</svg>
					</button>
					<p class="done-eyebrow">Gift reported · 0% platform fee</p>
					<h1>
						{#if donorFirstName}
							Thank you, {donorFirstName}! You just made a difference
						{:else}
							Thank you! You just made a real difference
						{/if}
					</h1>
					<p class="done-sub">
						{campaign.hostName} has been notified about your {formatBsd(doneGiftCents)}. Every
						dollar goes straight to them, and the total updates as soon as they confirm it.
					</p>

					<div class="impact-card" aria-label="Your gift impact">
						<div class="impact-head">
							<strong class="impact-amount tabular">+{formatBsd(doneGiftCents)}</strong>
							<span class="impact-badge">100% direct</span>
						</div>
						{#if campaign.goalCents > 0}
							<div class="impact-bar" aria-hidden="true">
								{#if nowPercent > 0}
									<span class="impact-now" style={`width: ${nowPercent}%`}></span>
								{/if}
								{#if doneAddedPercent > 0}
									<span
										class="impact-added"
										class:from-zero={nowPercent === 0}
										style={`left: ${nowPercent}%; width: ${doneAddedPercent}%`}
									></span>
								{/if}
							</div>
							<p class="impact-note">
								{#if doneAfterPercent >= 100}
									Once confirmed, your gift pushes <strong>{campaign.title}</strong> past its
									{formatGoal(campaign.goalCents)} goal!
								{:else}
									Once confirmed, your gift brings this campaign to
									<strong class="tabular">{Math.round(doneAfterPercent)}%</strong> of its
									{formatGoal(campaign.goalCents)} goal.
								{/if}
							</p>
						{/if}

						<button type="button" class="replay-btn" onclick={() => (celebrationBurst += 1)}
							>✦ Celebrate again</button
						>
					</div>

					{#if screenshotError}
						<p class="error" role="alert">
							{screenshotError} Your report still went through. You can add the screenshot from your status
							link.
						</p>
					{/if}

					<ol class="timeline">
						<li class="ok"><span><strong>You sent it</strong> and told the host</span></li>
						<li class="next">
							<span>
								<strong>The host checks</strong> their account{window_ && senderBank
									? ` (${window_.label.toLowerCase()})`
									: ''}
							</span>
						</li>
						<li><span>Your gift joins the campaign total</span></li>
					</ol>

					<div class="status-card">
						<h2>Save your private status link</h2>
						{#if live}
							<p>
								It’s the only way to check on your gift or reply to the host, and ChipIn can’t show
								it again. Keep it private.
							</p>
							{#if statusUrl}
								<div class="link-row">
									<code>{statusUrl}</code>
									<button type="button" onclick={copyStatus}>{copied ? 'Copied' : 'Copy'}</button>
								</div>
							{/if}
						{:else}
							<p>
								In live mode this is emailed or texted; in this prototype it stays in your browser.
								Report <code>{submittedId}</code>.
							</p>
						{/if}
						{#if statusHref}
							<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- statusHref comes from resolve() -->
							<a class="status-open" href={statusHref}>Open your status page →</a>
						{/if}
					</div>

					<div class="share-done">
						<p class="share-prompt">One share on WhatsApp often inspires another neighbour.</p>
						<ShareButtons
							url={teamName ? resolve('/t/[slug]', { slug: teamSlug }) : campaignHref}
							message={teamName
								? `I just chipped in to ${campaign.title} through ${teamName}'s page. Join me`
								: `I just chipped in to ${campaign.title}. Join me`}
							emphasis
						/>
						<DonorBadgeButton
							fileName={`chipin-${campaign.slug}-badge.png`}
							input={() => ({
								title: campaign!.title,
								hostName: campaign!.hostName,
								coverImage: campaign!.coverImage,
								link: browser
									? new URL(
											teamName ? resolve('/t/[slug]', { slug: teamSlug }) : campaignHref,
											window.location.origin
										).toString()
									: campaignHref
							})}
						/>
						<div class="done-links">
							<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- campaignHref comes from resolve() -->
							<a class="text-link" href={campaignHref}>Back to the campaign</a>
							{#if !live}
								<a class="text-link" href={resolve('/c/[slug]/host', { slug: campaign.slug })}>
									Open host view (prototype)
								</a>
							{/if}
						</div>
					</div>
				</section>
			{/if}
		{/if}
	</div>
</div>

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

	.flow-bg {
		min-height: 100dvh;
		background:
			radial-gradient(ellipse 75% 45% at 50% -10%, rgb(5 163 155 / 9%), transparent 70%),
			var(--paper);
		padding: clamp(16px, 3vw, 28px) var(--space-4) clamp(36px, 6vw, 64px);
	}

	.flow {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-5);
		max-width: 600px;
		margin-inline: auto;
	}

	/* ---- Header & Numbered Stepper ---- */
	.flow-top {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-3);
		padding: var(--space-4);
		border: 1px solid var(--line);
		border-radius: var(--radius-lg);
		background: var(--surface);
		box-shadow: var(--shadow-sm);
	}

	.flow-bar {
		display: flex;
		min-width: 0;
		align-items: center;
		gap: var(--space-3);
	}

	.back-btn {
		display: grid;
		width: 44px;
		height: 44px;
		flex: none;
		place-items: center;
		border: 1px solid var(--border);
		border-radius: 50%;
		background: var(--paper);
		color: var(--ink);
		text-decoration: none;
		transition:
			background-color var(--dur-fast) var(--ease),
			border-color var(--dur-fast) var(--ease);
	}

	.back-btn:hover {
		border-color: var(--aqua-deep);
		background: var(--aqua-tint);
		color: var(--aqua-deep);
	}

	.back-btn svg {
		width: 20px;
		height: 20px;
		fill: none;
		stroke: currentColor;
		stroke-linecap: round;
		stroke-linejoin: round;
		stroke-width: 2.2;
	}

	.campaign-pill {
		display: flex;
		align-items: center;
		gap: 10px;
		min-width: 0;
		flex: 1;
	}

	.campaign-pill img {
		width: 38px;
		height: 38px;
		flex: none;
		border-radius: var(--radius-sm);
		object-fit: cover;
	}

	.campaign-pill-text {
		min-width: 0;
	}

	.campaign-name {
		margin: 0;
		color: var(--ink);
		font-weight: 700;
		font-size: var(--text-sm);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.campaign-sub {
		margin: 1px 0 0;
		color: var(--aqua-deep);
		font-size: 11px;
		font-weight: 700;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.stepper {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 6px;
		margin: 0;
		padding: var(--space-3) 0 0;
		border-top: 1px solid var(--line);
		list-style: none;
	}

	.stepper li {
		min-width: 0;
	}

	.step-node,
	.step-btn {
		position: relative;
		display: flex;
		width: 100%;
		align-items: center;
		justify-content: center;
		gap: 8px;
		padding: 6px 10px;
		border: 1px solid transparent;
		border-radius: var(--radius-full);
		background: transparent;
		color: var(--ink-60);
		font-family: var(--font-body);
		font-size: var(--text-xs);
		font-weight: 600;
	}

	.step-btn {
		cursor: pointer;
	}

	.step-btn:hover {
		background: var(--paper);
		color: var(--ink);
	}

	.stepper li.current .step-node {
		border-color: rgb(5 163 155 / 35%);
		background: var(--aqua-tint);
		color: var(--ink);
		font-weight: 700;
	}

	.stepper li.done .step-btn {
		color: var(--ink);
	}

	.step-dot {
		display: grid;
		width: 22px;
		height: 22px;
		flex: none;
		place-items: center;
		border-radius: 50%;
		background: var(--paper-2);
		color: var(--ink-60);
		font-size: 11px;
		font-weight: 800;
	}

	.stepper li.current .step-dot {
		background: var(--aqua-deep);
		color: white;
	}

	.stepper li.done .step-dot {
		background: var(--aqua);
		color: white;
	}

	.step-dot svg {
		width: 13px;
		height: 13px;
		fill: none;
		stroke: currentColor;
		stroke-linecap: round;
		stroke-linejoin: round;
		stroke-width: 2.6;
	}

	.through {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		margin: 0;
		padding: var(--space-3) var(--space-4);
		border-radius: var(--radius-md);
		background: var(--gold-tint);
		color: var(--ink);
		font-size: var(--text-sm);
	}

	.through .coin {
		width: 10px;
		height: 10px;
		flex: none;
		border-radius: 50%;
		background: var(--gold);
	}

	/* ---- Cards & Typography ---- */
	.step-card,
	.surface-box,
	.state-card,
	.loading-card,
	.done-card {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-5);
		padding: clamp(20px, 4vw, 34px);
		border: 1px solid var(--line);
		border-radius: var(--radius-lg);
		background: var(--surface);
		box-shadow: var(--shadow-md);
	}

	.step-stack {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-4);
	}

	.step-intro {
		padding-inline: 4px;
	}

	.eyebrow {
		margin: 0 0 var(--space-1);
		color: var(--aqua-deep);
		font-size: var(--text-xs);
		font-weight: 800;
		letter-spacing: 0.08em;
		text-transform: uppercase;
	}

	h1 {
		margin: 0;
		font-size: clamp(1.55rem, 3.6vw, 2.05rem);
		line-height: 1.12;
	}

	.sub {
		margin: var(--space-2) 0 0;
		color: var(--ink-60);
		font-size: var(--text-sm);
		line-height: 1.55;
	}

	/* ---- Step 1: Pledge Amount ---- */
	.amount-box {
		display: flex;
		min-width: 0;
		align-items: center;
		gap: var(--space-2);
		padding: var(--space-3) clamp(14px, 3vw, 20px);
		border: 2px solid var(--border-strong);
		border-radius: var(--radius-lg);
		background: var(--paper);
		transition:
			border-color var(--dur-fast) var(--ease),
			box-shadow var(--dur-fast) var(--ease);
	}

	.amount-box:focus-within {
		border-color: var(--aqua-deep);
		box-shadow: 0 0 0 4px var(--aqua-tint);
		background: var(--surface);
	}

	.currency {
		color: var(--ink-60);
		font-family: var(--font-display);
		font-size: clamp(1.8rem, 5vw, 2.3rem);
		font-weight: 800;
	}

	.amount-box input {
		width: 100%;
		min-width: 0;
		border: 0;
		border-radius: 0;
		padding: 0;
		background: transparent;
		box-shadow: none;
		color: var(--ink);
		font-family: var(--font-display);
		font-size: clamp(2.1rem, 6vw, 2.75rem);
		font-weight: 800;
		font-variant-numeric: tabular-nums;
	}

	.amount-box input:hover,
	.amount-box input:focus {
		border: 0;
		box-shadow: none;
		outline: none;
	}

	.code {
		padding: 4px 10px;
		border-radius: var(--radius-full);
		background: var(--paper-2);
		color: var(--ink-60);
		font-size: var(--text-xs);
		font-weight: 800;
	}

	.amount-grid {
		display: grid;
		grid-template-columns: repeat(4, minmax(0, 1fr));
		gap: var(--space-2);
	}

	.amount-chip {
		min-height: 48px;
		border: 1.5px solid var(--border);
		border-radius: var(--radius-full);
		background: var(--paper);
		color: var(--ink);
		font-family: var(--font-display);
		font-size: var(--text-base);
		font-weight: 800;
		cursor: pointer;
		transition:
			background-color var(--dur-fast) var(--ease),
			border-color var(--dur-fast) var(--ease);
	}

	.amount-chip:hover {
		border-color: var(--aqua-deep);
		background: var(--aqua-tint);
	}

	.amount-chip.selected {
		border-color: var(--ink);
		background: var(--ink);
		color: var(--paper);
	}

	.impact-box {
		display: grid;
		gap: 8px;
		padding: var(--space-4);
		border: 1px solid rgb(5 163 155 / 25%);
		border-radius: var(--radius-md);
		background: var(--aqua-tint);
	}

	.mini-bar {
		display: flex;
		height: 10px;
		border-radius: var(--radius-full);
		background: rgb(255 255 255 / 80%);
		overflow: hidden;
	}

	.mini-bar .now {
		background: var(--aqua);
	}

	.mini-bar .add {
		background: var(--gold);
	}

	.impact-box p {
		margin: 0;
		color: var(--ink-60);
		font-size: var(--text-sm);
	}

	.impact-box strong {
		color: var(--ink);
	}

	/* ---- Step 2: Account Picker & Same Bank Tip ---- */
	.account-picker h2 {
		margin: 0;
		font-size: var(--text-lg);
	}

	.account-picker p {
		margin: calc(-1 * var(--space-3)) 0 0;
		color: var(--ink-60);
		font-size: var(--text-sm);
	}

	.account-options {
		display: grid;
		gap: var(--space-2);
	}

	.account-option {
		display: flex;
		width: 100%;
		min-height: 58px;
		align-items: center;
		gap: var(--space-3);
		padding: var(--space-3) var(--space-4);
		border: 1.5px solid var(--border);
		border-radius: var(--radius-md);
		background: var(--paper);
		color: var(--ink);
		text-align: left;
		cursor: pointer;
	}

	.account-option.selected {
		border-color: var(--aqua-deep);
		background: var(--aqua-tint);
	}

	.account-option-text {
		display: grid;
		gap: 2px;
		font-size: var(--text-sm);
	}

	.account-option-text em {
		font-style: normal;
		font-size: var(--text-xs);
		color: var(--aqua-deep);
		font-weight: 700;
	}

	.account-discriminator {
		color: var(--ink-60) !important;
		font-weight: 600 !important;
	}

	.same-bank-tip {
		display: grid;
		gap: var(--space-3);
		padding: var(--space-4);
		border: 1px solid rgb(5 163 155 / 35%);
		border-radius: var(--radius-lg);
		background: var(--aqua-tint);
		font-size: var(--text-sm);
	}

	.same-bank-tip p {
		margin: 0;
		color: var(--ink);
		line-height: 1.5;
	}

	.same-bank-tip button {
		min-height: 44px;
		padding: 0 18px;
		border: 0;
		border-radius: var(--radius-full);
		background: var(--aqua-deep);
		color: white;
		font-family: var(--font-body);
		font-size: var(--text-xs);
		font-weight: 700;
		justify-self: start;
		cursor: pointer;
	}

	.warning {
		display: flex;
		align-items: flex-start;
		gap: 10px;
		margin: 0;
		padding: var(--space-3) var(--space-4);
		border-left: 3px solid var(--gold);
		border-radius: 0 var(--radius-md) var(--radius-md) 0;
		background: var(--gold-tint);
		color: #3d3522;
		font-size: var(--text-xs);
		font-weight: 600;
		line-height: 1.5;
	}

	.warning svg {
		width: 18px;
		height: 18px;
		flex: none;
		margin-top: 1px;
		fill: none;
		stroke: #9c6a00;
		stroke-linecap: round;
		stroke-linejoin: round;
		stroke-width: 2;
	}

	.tips {
		display: grid;
		gap: 6px;
		margin: 0;
		padding-left: 1.3em;
		color: var(--ink-60);
		font-size: var(--text-xs);
		line-height: 1.5;
	}

	/* ---- Step 3: Report Form ---- */
	.report-form {
		gap: var(--space-4);
	}

	.prefill-note {
		margin: 0;
		padding: var(--space-3) var(--space-4);
		border-radius: var(--radius-md);
		background: var(--aqua-tint);
		color: var(--ink);
		font-size: var(--text-xs);
		line-height: 1.5;
	}

	.check {
		display: flex;
		align-items: start;
		gap: var(--space-3);
		padding: var(--space-3) var(--space-4);
		border: 1px solid var(--line);
		border-radius: var(--radius-md);
		background: var(--paper);
		font-size: var(--text-sm);
		line-height: 1.45;
		cursor: pointer;
	}

	.check input {
		width: 20px;
		height: 20px;
		flex: none;
		margin-top: 2px;
		accent-color: var(--aqua-deep);
	}

	.check em {
		display: block;
		color: var(--ink-60);
		font-style: normal;
		font-size: var(--text-xs);
	}

	/* ---- Step 4: Done ---- */
	.done-card {
		position: relative;
		overflow: hidden;
		justify-items: center;
		text-align: center;
		background:
			radial-gradient(circle at 50% -10%, rgb(245 183 0 / 16%), transparent 46%),
			radial-gradient(circle at 88% 8%, rgb(0 171 201 / 12%), transparent 40%), var(--surface);
	}

	.done-coin {
		position: relative;
		display: grid;
		width: 78px;
		height: 78px;
		place-items: center;
		border: 4px solid var(--gold-tint);
		border-radius: 50%;
		background: linear-gradient(135deg, var(--aqua-deep), #0092a8);
		color: white;
		box-shadow:
			0 0 0 6px rgb(0 171 201 / 12%),
			0 12px 24px rgb(3 109 103 / 24%);
		cursor: pointer;
		animation: coin-pop 520ms cubic-bezier(0.22, 1.35, 0.36, 1) both;
		transition: transform var(--dur-fast) var(--ease);
	}

	.done-coin:hover {
		transform: scale(1.06);
	}

	.done-coin:active {
		transform: scale(0.95);
	}

	.done-coin svg {
		width: 34px;
		height: 34px;
		fill: currentColor;
		stroke: none;
	}

	.sparkle {
		position: absolute;
		color: var(--gold);
		font-size: 16px;
		line-height: 1;
		pointer-events: none;
		animation: sparkle-float 2.4s ease-in-out infinite;
	}

	.sparkle.s1 {
		top: -10px;
		right: -12px;
	}

	.sparkle.s2 {
		bottom: -6px;
		left: -14px;
		color: var(--aqua);
		font-size: 14px;
		animation-delay: 0.6s;
	}

	.sparkle.s3 {
		top: 6px;
		left: -18px;
		font-size: 12px;
		animation-delay: 1.1s;
	}

	.done-eyebrow {
		margin: calc(-1 * var(--space-2)) 0 calc(-1 * var(--space-3));
		padding: 4px 12px;
		border-radius: var(--radius-full);
		background: var(--aqua-tint);
		color: var(--aqua-deep);
		font-size: var(--text-xs);
		font-weight: 800;
		letter-spacing: 0.06em;
		text-transform: uppercase;
	}

	.done-sub {
		margin: calc(-1 * var(--space-2)) 0 0;
		max-width: 44ch;
		color: var(--ink-60);
		font-size: var(--text-sm);
		line-height: 1.55;
	}

	.impact-card {
		display: grid;
		width: 100%;
		gap: var(--space-3);
		padding: var(--space-4);
		border: 1px solid rgb(0 171 201 / 28%);
		border-radius: var(--radius-md);
		background: linear-gradient(180deg, #f3fbfa, var(--surface));
		text-align: left;
	}

	.impact-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 10px;
	}

	.impact-amount {
		color: var(--aqua-deep);
		font-family: var(--font-display);
		font-size: clamp(1.35rem, 3vw, 1.7rem);
		font-weight: 900;
		letter-spacing: -0.02em;
	}

	.impact-badge {
		padding: 4px 10px;
		border-radius: var(--radius-full);
		background: var(--gold-tint);
		color: #6b4700;
		font-size: 11px;
		font-weight: 800;
		letter-spacing: 0.04em;
		text-transform: uppercase;
	}

	.impact-bar {
		position: relative;
		height: 12px;
		overflow: hidden;
		border-radius: var(--radius-full);
		background: var(--paper-2);
	}

	.impact-now {
		position: absolute;
		top: 0;
		bottom: 0;
		left: 0;
		background: var(--aqua-deep);
		border-radius: var(--radius-full) 0 0 var(--radius-full);
	}

	.impact-added {
		position: absolute;
		top: 0;
		bottom: 0;
		min-width: 10px;
		background: linear-gradient(90deg, var(--gold), #ffd454);
		border-radius: 0 var(--radius-full) var(--radius-full) 0;
		transform-origin: left center;
		animation: bar-grow 720ms cubic-bezier(0.2, 0.85, 0.3, 1) 180ms both;
	}

	.impact-added.from-zero {
		border-radius: var(--radius-full);
	}

	.impact-note {
		margin: 0;
		color: var(--ink-60);
		font-size: var(--text-xs);
		line-height: 1.5;
	}

	.impact-note strong {
		color: var(--ink);
	}

	.replay-btn {
		justify-self: center;
		display: inline-flex;
		min-height: 36px;
		align-items: center;
		justify-content: center;
		gap: 6px;
		padding: 0 14px;
		border: 1px dashed var(--border-strong);
		border-radius: var(--radius-full);
		background: var(--surface);
		color: var(--aqua-deep);
		font-size: var(--text-xs);
		font-weight: 800;
		cursor: pointer;
		transition:
			background-color var(--dur-fast) var(--ease),
			border-color var(--dur-fast) var(--ease);
	}

	.replay-btn:hover {
		border-color: var(--aqua-deep);
		background: var(--aqua-tint);
	}

	@keyframes coin-pop {
		from {
			opacity: 0;
			transform: scale(0.55) rotate(-10deg);
		}
		to {
			opacity: 1;
			transform: scale(1) rotate(0deg);
		}
	}

	@keyframes sparkle-float {
		0%,
		100% {
			transform: translateY(0) scale(1);
			opacity: 0.9;
		}
		50% {
			transform: translateY(-4px) scale(1.18);
			opacity: 1;
		}
	}

	@keyframes bar-grow {
		from {
			transform: scaleX(0);
		}
		to {
			transform: scaleX(1);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.done-coin,
		.sparkle,
		.impact-added {
			animation: none;
		}
	}

	.timeline {
		display: grid;
		width: 100%;
		gap: var(--space-3);
		margin: 0;
		padding: var(--space-4);
		border: 1px solid var(--line);
		border-radius: var(--radius-md);
		background: var(--paper);
		list-style: none;
		text-align: left;
		font-size: var(--text-sm);
	}

	.timeline li {
		display: flex;
		align-items: center;
		gap: 10px;
		color: var(--ink-60);
	}

	.timeline li::before {
		content: '';
		width: 10px;
		height: 10px;
		flex: none;
		border-radius: 50%;
		background: var(--border-strong);
	}

	.timeline li.ok {
		color: var(--ink);
	}

	.timeline li.ok::before {
		background: var(--aqua-deep);
	}

	.timeline li.next::before {
		background: var(--gold);
	}

	.status-card {
		display: grid;
		width: 100%;
		gap: var(--space-3);
		padding: var(--space-4);
		border: 1px solid rgb(242 176 30 / 40%);
		border-radius: var(--radius-md);
		background: var(--gold-tint);
		text-align: left;
	}

	.status-card h2 {
		margin: 0;
		font-size: var(--text-base);
	}

	.status-card p {
		margin: 0;
		color: #3d3522;
		font-size: var(--text-xs);
		line-height: 1.5;
	}

	.link-row {
		display: flex;
		align-items: center;
		gap: 8px;
		padding: 6px 6px 6px 12px;
		border-radius: var(--radius-md);
		background: var(--surface);
		border: 1px solid var(--line);
	}

	.link-row code {
		flex: 1;
		min-width: 0;
		font-size: var(--text-xs);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.link-row button {
		min-height: 36px;
		padding: 0 14px;
		border: 0;
		border-radius: var(--radius-full);
		background: var(--ink);
		color: var(--paper);
		font-size: var(--text-xs);
		font-weight: 700;
		cursor: pointer;
	}

	.status-open {
		color: var(--aqua-deep);
		font-size: var(--text-xs);
		font-weight: 800;
		text-decoration: none;
	}

	.status-open:hover {
		text-decoration: underline;
	}

	.share-done {
		display: grid;
		width: 100%;
		gap: var(--space-3);
		padding-top: var(--space-3);
		border-top: 1px solid var(--line);
	}

	.share-prompt {
		margin: 0;
		color: var(--ink);
		font-size: var(--text-sm);
		font-weight: 700;
	}

	.done-links {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: var(--space-4);
		padding-top: var(--space-2);
	}

	.text-link {
		color: var(--aqua-deep);
		font-size: var(--text-sm);
		font-weight: 700;
		text-decoration: none;
	}

	.text-link:hover {
		text-decoration: underline;
	}

	/* ---- Actions & Errors ---- */
	.action-bar {
		display: grid;
		gap: var(--space-2);
		padding-top: var(--space-2);
	}

	.primary,
	.secondary {
		display: inline-flex;
		width: 100%;
		min-height: 52px;
		align-items: center;
		justify-content: center;
		padding: 10px 22px;
		border: 1.5px solid transparent;
		border-radius: var(--radius-full);
		font-family: var(--font-body);
		font-size: var(--text-base);
		font-weight: 800;
		text-decoration: none;
		cursor: pointer;
		transition: background-color var(--dur-fast) var(--ease);
	}

	.primary {
		background: var(--aqua-deep);
		color: white;
	}

	.primary:hover:not(:disabled) {
		background: var(--aqua-press);
	}

	.primary:disabled {
		opacity: 0.65;
		cursor: not-allowed;
	}

	.secondary {
		border-color: var(--border-strong);
		background: var(--paper);
		color: var(--ink);
	}

	.fine {
		margin: 0;
		color: var(--ink-60);
		font-size: var(--text-xs);
		text-align: center;
	}

	.error {
		margin: 0;
		padding: var(--space-3) var(--space-4);
		border-radius: var(--radius-md);
		background: #fbeae7;
		color: var(--status-disputed);
		font-size: var(--text-sm);
		font-weight: 600;
	}

	.visually-hidden {
		position: absolute;
		width: 1px;
		height: 1px;
		padding: 0;
		margin: -1px;
		overflow: hidden;
		clip-path: inset(50%);
		border: 0;
		white-space: nowrap;
	}

	/* ---- Thumb-friendly mobile polish for amount pills & cards ---- */
	@media (max-width: 560px) {
		.step-card {
			padding: 20px 18px;
		}

		.amount-grid {
			grid-template-columns: repeat(2, minmax(0, 1fr));
			gap: 10px;
		}

		.amount-chip {
			min-height: 54px;
			font-size: var(--text-lg);
		}

		.amount-box input {
			font-size: 2.1rem;
		}

		.action-bar .primary {
			min-height: 52px;
			font-size: var(--text-md);
		}
	}
</style>
