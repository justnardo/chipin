<script lang="ts">
	import { browser } from '$app/environment';
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import BankTransferPortal from '$lib/components/BankTransferPortal.svelte';
	import DateSentField from '$lib/components/DateSentField.svelte';
	import Field from '$lib/components/Field.svelte';
	import ReceiptScanner from '$lib/components/ReceiptScanner.svelte';
	import ShareButtons from '$lib/components/ShareButtons.svelte';
	import BankMark from '$lib/components/BankMark.svelte';
	import { getBank, resolveRail, settlementWindow } from '$lib/prototype/banks';
	import { accountTail, type ReceivingAccount } from '$lib/prototype/campaigns';
	import { screenshotContributed, type ExtractedReceipt } from '$lib/prototype/receipt';
	import { dollarsToCents, formatBsd, type ReportSource } from '$lib/prototype/reports';
	import {
		dataMode,
		loadContribution,
		newStatusToken,
		showDonorName,
		attributeGiftToTeamPage,
		loadTeamPage,
		submitDonorReport,
		type CampaignView
	} from '$lib/data';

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
			submittedId = result.statusToken.slice(0, 8);
			statusHref = resolve('/c/[slug]/status/[token]', {
				slug: campaign.slug,
				token: result.statusToken
			});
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

<!--
	A focused flow, like a checkout: no site menu or footer to wander into, a
	back arrow, where you are, and one action at the bottom of the screen.
-->
<div class="flow">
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
		{#if step !== 'done'}
			<header class="flow-head">
				<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- campaignHref comes from resolve() -->
				<a class="back" href={campaignHref} onclick={back}>
					<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
					<span class="visually-hidden"
						>{step === 'pledge' ? 'Back to the campaign' : 'Back a step'}</span
					>
				</a>
				<div class="where">
					<p class="step-label">Step {stepNumber} of 3</p>
					<p class="campaign-name">{campaign.title}</p>
				</div>
			</header>
			<div class="segments" role="img" aria-label="Step {stepNumber} of 3">
				{#each [1, 2, 3] as n (n)}
					<span class:on={n <= stepNumber}></span>
				{/each}
			</div>
			{#if teamName}
				<p class="through">
					<span class="coin" aria-hidden="true"></span>
					Chipping in through <strong>{teamName}</strong>’s page. It all goes to {campaign.hostName}.
				</p>
			{/if}
		{/if}

		{#if step === 'pledge'}
			<form class="step" onsubmit={goTransfer}>
				<h1>How much would you like to chip in?</h1>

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
							class="amount-chip"
							class:selected={selectedSuggestion === amount}
							aria-pressed={selectedSuggestion === amount}
							onclick={() => pickAmount(amount)}
						>
							${amount}
						</button>
					{/each}
				</div>

				{#if pledgePreviewCents > 0 && campaign.goalCents > 0}
					<div class="preview" aria-live="polite">
						<div class="mini-bar" aria-hidden="true">
							<span class="now" style:width="{nowPercent}%"></span>
							<span class="add" style:width="{Math.max(0, afterPercent - nowPercent)}%"></span>
						</div>
						<p>
							<strong
								>{formatBsd(pledgePreviewCents)} brings them to {Math.round(afterPercent)}%</strong
							>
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
					<p class="fine">No card needed. You’ll send it from your own bank.</p>
				</div>
			</form>
		{:else if step === 'transfer'}
			<section class="step">
				<h1>Send {formatBsd(pledgeCents)} from your bank</h1>
				<p class="sub">
					Copy these details into your banking app. The money goes straight to {campaign.hostName}.
				</p>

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

					<p class="warning">
						<svg viewBox="0 0 24 24" aria-hidden="true"
							><path d="M12 3 2.5 20h19L12 3Z" /><path d="M12 10v4M12 17v.5" /></svg
						>
						Only send to these details. ChipIn will never ask you to send money anywhere else.
					</p>

					<ul class="tips">
						<li>Take a screenshot of the confirmation. It fills in the next step for you.</li>
						{#if window_}
							<li>{window_.donorGuidance}</li>
						{/if}
					</ul>
				{:else}
					<div class="card">
						<h2>This host has not added transfer details yet</h2>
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
					</div>
				{/if}

				<div class="action-bar">
					<button type="button" class="primary" onclick={goReport}>
						{accounts.length > 0 ? 'I’ve sent it' : 'Record a transfer I already sent'}
					</button>
				</div>
			</section>
		{:else if step === 'report'}
			<section class="step">
				<h1>Tell the host you sent it</h1>
				<p class="sub">They check their account, confirm it, and your gift joins the total.</p>

				<ReceiptScanner onextract={applyExtraction} onfile={(file) => (screenshot = file)} {live} />

				<form class="card report-form" id="report-form" onsubmit={submitReport}>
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
						hint="The host sees this. Leave it blank to stay anonymous."
					>
						<input type="text" bind:value={donorName} maxlength="80" autocomplete="name" />
					</Field>
					{#if live && donorName.trim()}
						<label class="check">
							<input type="checkbox" bind:checked={showName} />
							<span
								>Show my name with my gift on the campaign page, once the host confirms it.
								<em>Otherwise it shows as “A neighbour”.</em></span
							>
						</label>
					{/if}
					<Field
						label="Email or mobile for updates (optional)"
						hint="So the host can tell you when it’s confirmed, or ask you something."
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
					<p class="fine">Only the host sees your screenshot.</p>
				</div>
			</section>
		{:else}
			<section class="done">
				<span class="done-coin" aria-hidden="true">
					<svg viewBox="0 0 24 24"><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>
				</span>
				<h1>Thank you for chipping in</h1>
				<p class="sub">
					{campaign.hostName} has been told about your {formatBsd(
						dollarsToCents(reportInput) ?? pledgeCents
					)}. The total moves when they confirm it.
				</p>

				{#if screenshotError}
					<p class="error" role="alert">
						{screenshotError} Your report still went through. You can add the screenshot from your status
						link.
					</p>
				{/if}

				<ol class="timeline">
					<li class="ok"><span><strong>You sent it</strong> and told the host</span></li>
					<li class="next">
						<span
							><strong>The host checks</strong> their account{window_ && senderBank
								? ` (${window_.label.toLowerCase()})`
								: ''}</span
						>
					</li>
					<li><span>Your gift joins the campaign total</span></li>
				</ol>

				<div class="status-card">
					<h2>Save your private status link</h2>
					{#if live}
						<p>
							It’s the only way to check on your gift or answer the host, and ChipIn can’t show it
							again. Don’t share it.
						</p>
						{#if statusUrl}
							<div class="link-row">
								<code>{statusUrl}</code>
								<button type="button" onclick={copyStatus}>{copied ? 'Copied' : 'Copy'}</button>
							</div>
						{/if}
					{:else}
						<p>
							In a live product this would be emailed or texted; here it stays in this browser on
							this device. Report <code>{submittedId}</code>.
						</p>
					{/if}
					{#if statusHref}
						<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- statusHref comes from resolve() -->
						<a class="status-open" href={statusHref}>Open your status page</a>
					{/if}
				</div>

				<div class="action-bar">
					<p class="fine strong">One share can bring in more than one gift.</p>
					<!-- Through a team page, the share brings friends back to that page. -->
					<ShareButtons
						url={teamName ? resolve('/t/[slug]', { slug: teamSlug }) : campaignHref}
						message={teamName
							? `I just chipped in to ${campaign.title} through ${teamName}'s page. Join me`
							: `I just chipped in to ${campaign.title}. Join me`}
						emphasis
					/>
					<a class="text-link" href={campaignHref}>Back to the campaign</a>
					{#if !live}
						<a class="text-link" href={resolve('/c/[slug]/host', { slug: campaign.slug })}
							>Open host view (prototype)</a
						>
					{/if}
				</div>
			</section>
		{/if}
	{/if}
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

	/* One phone-width column, centred on larger screens. */
	.flow {
		display: flex;
		min-height: 100dvh;
		max-width: 560px;
		flex-direction: column;
		margin-inline: auto;
		padding: var(--space-3) var(--space-4) 0;
	}

	.lede {
		color: var(--ink-60);
	}

	.flow-head {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		margin-left: calc(-1 * var(--space-2));
	}

	.back {
		display: grid;
		width: var(--control-md);
		height: var(--control-md);
		flex: none;
		place-items: center;
		border-radius: var(--radius-md);
		transition: background-color var(--dur-fast) var(--ease);
	}

	.back:hover {
		background: var(--paper-2);
	}

	.back svg {
		width: 22px;
		height: 22px;
		fill: none;
		stroke: var(--ink);
		stroke-linecap: round;
		stroke-linejoin: round;
		stroke-width: 2;
	}

	.where {
		min-width: 0;
	}

	.step-label {
		margin: 0;
		color: var(--aqua-deep);
		font-size: var(--text-xs);
		font-weight: 700;
		letter-spacing: 0.06em;
		text-transform: uppercase;
	}

	.campaign-name {
		overflow: hidden;
		margin: 0;
		color: var(--ink-60);
		font-size: var(--text-sm);
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.segments {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 6px;
		margin-top: var(--space-2);
	}

	.segments span {
		height: 5px;
		border-radius: var(--radius-full);
		background: var(--line);
		transition: background-color var(--dur-slow) var(--ease);
	}

	.segments span.on {
		background: var(--gold);
	}

	.through {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		margin: var(--space-3) 0 0;
		padding: var(--space-2) var(--space-3);
		border-radius: var(--radius-md);
		background: var(--gold-tint);
		font-size: var(--text-sm);
	}

	.through .coin {
		width: 16px;
		height: 16px;
		flex: none;
		border-radius: 50%;
		background: radial-gradient(circle at 35% 30%, #ffd66b, var(--gold) 60%, var(--gold-deep));
	}

	.step {
		display: flex;
		flex: 1;
		flex-direction: column;
		gap: var(--space-4);
		padding-top: var(--space-5);
	}

	h1 {
		margin: 0;
		font-size: clamp(1.6rem, 6.5vw, 2rem);
		line-height: 1.1;
		letter-spacing: -0.02em;
	}

	.sub {
		margin: calc(-1 * var(--space-2)) 0 0;
		color: var(--ink-60);
	}

	/* The amount, big, like a payment app. */
	.amount-box {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		padding: var(--space-3) 18px;
		border: 2px solid var(--aqua-deep);
		border-radius: 18px;
		background: var(--surface);
		cursor: text;
		transition: box-shadow var(--dur-fast) var(--ease);
	}

	.amount-box:focus-within {
		box-shadow: 0 0 0 4px var(--aqua-tint);
	}

	.currency {
		color: var(--ink-60);
		font-family: var(--font-display);
		font-size: 1.75rem;
		font-weight: 700;
	}

	.amount-box input {
		width: 100%;
		min-width: 0;
		min-height: 0;
		flex: 1;
		padding: 0;
		border: 0;
		background: transparent;
		font-family: var(--font-display);
		font-size: 3rem;
		font-weight: 700;
		line-height: 1.1;
		font-variant-numeric: tabular-nums;
	}

	.amount-box input:focus {
		border: 0;
		box-shadow: none;
	}

	.code {
		color: var(--ink-60);
		font-size: var(--text-sm);
		font-weight: 700;
	}

	.amount-grid {
		display: grid;
		grid-template-columns: repeat(4, minmax(0, 1fr));
		gap: var(--space-2);
	}

	.amount-chip {
		min-height: var(--control-lg);
		border: 1.5px solid var(--line);
		border-radius: 14px;
		color: var(--ink);
		background: var(--surface);
		font-family: var(--font-display);
		font-size: var(--text-md);
		font-weight: 700;
		cursor: pointer;
		transition:
			border-color var(--dur-fast) var(--ease),
			background-color var(--dur-fast) var(--ease);
	}

	.amount-chip:hover {
		border-color: var(--aqua-deep);
	}

	.amount-chip.selected {
		border-color: var(--aqua-deep);
		color: var(--aqua-deep);
		background: var(--aqua-tint);
	}

	.preview {
		display: flex;
		align-items: center;
		gap: 14px;
		padding: 14px var(--space-4);
		border-radius: var(--radius-md);
		background: var(--gold-tint);
	}

	.mini-bar {
		display: flex;
		width: 42%;
		height: 10px;
		flex: none;
		overflow: hidden;
		border-radius: var(--radius-full);
		background: var(--surface);
	}

	.mini-bar .now {
		background: var(--aqua-deep);
	}

	.mini-bar .add {
		background: var(--gold);
		transition: width var(--dur-base) var(--ease);
	}

	.preview p {
		margin: 0;
		color: #4a3a12;
		font-size: var(--text-sm);
		line-height: 1.4;
	}

	.preview strong {
		color: var(--ink);
	}

	/*
	 * The one action, pinned to the bottom of the phone screen so it is always a
	 * thumb away, fading the content out behind it rather than cutting it off.
	 */
	.action-bar {
		position: sticky;
		bottom: 0;
		display: grid;
		gap: var(--space-2);
		margin: auto calc(-1 * var(--space-4)) 0;
		padding: var(--space-5) var(--space-4) calc(var(--space-5) + env(safe-area-inset-bottom));
		background: linear-gradient(rgb(251 247 238 / 0%), var(--paper) 28%);
	}

	.action-bar .primary {
		width: 100%;
		min-height: 54px;
		border-radius: 14px;
		font-size: var(--text-md);
	}

	.fine {
		margin: 0;
		color: var(--ink-60);
		font-size: var(--text-sm);
		text-align: center;
	}

	.fine.strong {
		color: var(--ink);
		font-weight: 700;
	}

	.text-link {
		display: grid;
		min-height: var(--control-md);
		place-items: center;
		color: var(--aqua-deep);
		font-weight: 700;
	}

	.text-link:hover {
		color: var(--ink);
		text-decoration-color: var(--gold);
	}

	.warning {
		display: flex;
		gap: 10px;
		margin: 0;
		color: var(--ink-60);
		font-size: var(--text-sm);
	}

	.warning svg {
		width: 18px;
		height: 18px;
		flex: none;
		margin-top: 1px;
		fill: none;
		stroke: var(--gold-deep);
		stroke-linecap: round;
		stroke-linejoin: round;
		stroke-width: 2;
	}

	.tips {
		margin: 0;
		padding-left: var(--space-5);
		color: var(--ink-60);
		font-size: var(--text-sm);
	}

	.card {
		padding: var(--space-5);
		border-radius: var(--radius-lg);
	}

	.card h2 {
		margin: 0 0 var(--space-2);
		font-size: var(--text-lg);
	}

	.card > p {
		color: var(--ink-60);
	}

	.check {
		display: flex;
		align-items: flex-start;
		gap: var(--space-3);
		font-size: var(--text-sm);
		cursor: pointer;
	}

	.check input {
		width: 20px;
		height: 20px;
		flex: none;
		margin-top: 1px;
		accent-color: var(--aqua-deep);
	}

	.check em {
		display: block;
		color: var(--ink-60);
		font-style: normal;
	}

	.report-form {
		display: grid;
		gap: var(--space-4);
		align-content: start;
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
		border: 1.5px solid var(--line);
		border-radius: var(--radius-md);
		background: var(--surface);
		color: var(--ink);
		font-size: var(--text-sm);
		text-align: left;
		cursor: pointer;
		transition:
			border-color var(--dur-fast) var(--ease),
			background-color var(--dur-fast) var(--ease);
	}

	.account-option:hover {
		border-color: var(--aqua-deep);
	}

	.account-option.selected {
		border-color: var(--aqua-deep);
		background: var(--aqua-tint);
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
		background: var(--received-tint);
	}

	.same-bank-tip p {
		margin: 0;
		color: var(--status-received);
		font-size: var(--text-sm);
		font-weight: 600;
	}

	.same-bank-tip button {
		min-height: 44px;
		justify-self: start;
		padding: 0 var(--space-4);
		border: 1.5px solid var(--status-received);
		border-radius: var(--radius-md);
		background: var(--surface);
		color: var(--status-received);
		font-size: var(--text-sm);
		font-weight: 700;
		cursor: pointer;
		transition: background-color var(--dur-fast) var(--ease);
	}

	.same-bank-tip button:hover {
		background: var(--aqua-tint);
	}

	.prefill-note {
		margin: 0;
		padding: var(--space-3);
		border-radius: var(--radius-md);
		background: var(--gold-tint);
		color: var(--ink-60);
		font-size: var(--text-sm);
	}

	.error {
		margin: 0;
		color: var(--status-dispute);
		font-size: var(--text-sm);
		font-weight: 600;
	}

	/* Done */
	.done .action-bar {
		position: static;
		background: none;
	}

	.done {
		display: flex;
		flex: 1;
		flex-direction: column;
		gap: var(--space-4);
		padding-top: var(--space-6);
		text-align: center;
	}

	.done-coin {
		display: grid;
		width: 88px;
		height: 88px;
		place-items: center;
		align-self: center;
		border-radius: 50%;
		background: radial-gradient(circle at 35% 30%, #ffd66b, var(--gold) 60%, var(--gold-deep));
		box-shadow:
			inset 0 0 0 6px rgb(122 78 0 / 14%),
			0 6px 0 var(--gold-deep);
		animation: pop 480ms var(--ease);
	}

	@keyframes pop {
		from {
			transform: scale(0.6);
			opacity: 0;
		}
	}

	.done-coin svg {
		width: 40px;
		height: 40px;
		fill: none;
		stroke: var(--ink);
		stroke-linecap: round;
		stroke-linejoin: round;
		stroke-width: 2.4;
	}

	.timeline {
		display: grid;
		gap: var(--space-3);
		margin: var(--space-2) 0 0;
		padding: var(--space-4);
		border: 1px solid var(--line);
		border-radius: 18px;
		background: var(--surface);
		list-style: none;
		text-align: left;
	}

	.timeline li {
		display: flex;
		align-items: center;
		gap: var(--space-3);
		color: var(--ink-60);
	}

	.timeline li::before {
		width: 24px;
		height: 24px;
		flex: none;
		border: 2px solid var(--line);
		border-radius: 50%;
		content: '';
	}

	.timeline li.ok::before {
		border-color: var(--aqua);
		background: var(--aqua)
			url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath d='m6 12.5 4 4L18 8' fill='none' stroke='white' stroke-width='3' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E")
			center / 16px no-repeat;
	}

	.timeline li.next::before {
		border-color: var(--gold);
	}

	.timeline strong {
		color: var(--ink);
	}

	.status-card {
		display: grid;
		gap: var(--space-2);
		padding: var(--space-4);
		border-radius: 18px;
		background: var(--gold-tint);
		text-align: left;
	}

	.status-card h2 {
		margin: 0;
		font-family: var(--font-body);
		font-size: var(--text-base);
		font-weight: 800;
		letter-spacing: 0;
	}

	.status-card p {
		margin: 0;
		color: #4a3a12;
		font-size: var(--text-sm);
	}

	.link-row {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		padding: 6px 6px 6px var(--space-3);
		border-radius: var(--radius-md);
		background: var(--surface);
	}

	.link-row code {
		overflow: hidden;
		flex: 1;
		font-family: var(--font-mono);
		font-size: var(--text-sm);
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.link-row button {
		min-height: var(--control-sm);
		padding: 0 var(--space-3);
		border: 0;
		border-radius: var(--radius-sm);
		color: var(--aqua-deep);
		background: var(--aqua-tint);
		font-weight: 700;
		cursor: pointer;
		transition:
			background-color var(--dur-fast) var(--ease),
			color var(--dur-fast) var(--ease);
	}

	.link-row button:hover {
		color: white;
		background: var(--aqua-deep);
	}

	.status-open {
		justify-self: start;
		font-size: var(--text-sm);
		font-weight: 700;
	}

	.done code {
		font-family: var(--font-mono);
	}
</style>
