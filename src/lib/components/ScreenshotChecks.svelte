<script lang="ts">
	/**
	 * The host's view of a donor's payment screenshot and the server's checks.
	 *
	 * Each check is ✓ (consistent), ⚠ (look closer) or – (could not tell). There
	 * is deliberately no overall verdict and no "verified": a clean set of checks
	 * means the paperwork lines up, not that money arrived. The host's own bank
	 * statement is the only confirmation, and this panel says so every time.
	 *
	 * The image loads only when the host asks for it, through a 60-second signed
	 * link, so screenshots are never sitting in the page or the browser cache.
	 */
	import { screenshotLink, type ReportCheck, type ReportView } from '#lib/data/index.ts';
	import { readReceiptFromBlob } from '#lib/ocr.ts';
	import type { ExtractedReceipt } from '#lib/prototype/receipt.ts';

	let { report }: { report: ReportView } = $props();

	const checks = $derived(report.checks ?? []);
	const proof = $derived(
		(report.proofs ?? []).filter((p) => p.uploadedAt && !p.purgedAt && p.processed).at(-1) ?? null
	);
	const purged = $derived((report.proofs ?? []).some((p) => p.purgedAt));
	const warnings = $derived(checks.filter((c) => c.result === 'warn').length);

	let imageUrl = $state<string | null>(null);
	let loading = $state(false);
	let loadError = $state('');
	let hostRead = $state<ExtractedReceipt | null>(null);
	let hostReadError = $state('');

	const hostAmount = $derived(hostRead?.amountCents?.value ?? null);
	const hostAmountMismatch = $derived(hostAmount !== null && hostAmount !== report.reportedCents);

	async function show() {
		if (!proof || loading) return;
		loading = true;
		loadError = '';
		hostRead = null;
		hostReadError = '';
		imageUrl = await screenshotLink(proof.storagePath);
		loading = false;
		if (!imageUrl) {
			loadError = 'Could not open the screenshot. Try again.';
			return;
		}
		try {
			const blob = await fetch(imageUrl).then((r) => r.blob());
			hostRead = await readReceiptFromBlob(blob);
		} catch {
			hostReadError = 'This phone could not re-read the screenshot. Look at the image yourself.';
		}
	}

	function hide() {
		imageUrl = null;
	}

	function icon(c: ReportCheck): string {
		return c.result === 'pass' ? '✓' : c.result === 'warn' ? '⚠' : '–';
	}

	function srLabel(c: ReportCheck): string {
		return c.result === 'pass'
			? 'Consistent'
			: c.result === 'warn'
				? 'Look closer'
				: 'Could not tell';
	}
</script>

{#if checks.length > 0}
	<section class="checks" aria-label="Screenshot checks">
		<header>
			<h3>Screenshot checks</h3>
			<p class="summary" class:warn={warnings > 0}>
				{#if warnings > 0}
					{warnings}
					{warnings === 1 ? 'thing' : 'things'} to look at
				{:else}
					Paperwork lines up
				{/if}
			</p>
		</header>

		<ul>
			{#each checks as check (check.key)}
				<li class={check.result}>
					<span class="icon" aria-hidden="true">{icon(check)}</span>
					<span class="sr-only">{srLabel(check)}:</span>
					<span class="text">
						<strong>{check.label}</strong>
						<span>{check.detail}</span>
					</span>
				</li>
			{/each}
		</ul>

		<p class="caveat">
			These checks compare what the donor sent. They do not prove money arrived. Check your bank
			statement before marking anything received.
		</p>

		{#if proof}
			{#if imageUrl}
				<figure>
					<img src={imageUrl} alt="Payment screenshot uploaded by the donor" />
					<figcaption>
						<button type="button" class="ghost" onclick={hide}>Hide screenshot</button>
					</figcaption>
				</figure>
				{#if hostRead}
					<p class={['reread', { warn: hostAmountMismatch }]}>
						Read again on this phone:
						{#if hostAmount !== null}
							amount {hostAmount === report.reportedCents ? 'matches' : 'does not match'} what the donor
							reported.
						{:else}
							no amount could be read. Check the image and your bank statement.
						{/if}
						This re-read does not prove money arrived.
					</p>
				{:else if hostReadError}
					<p class="muted">{hostReadError}</p>
				{/if}
			{:else}
				<button type="button" class="ghost" disabled={loading} onclick={show}>
					{loading ? 'Opening…' : 'View screenshot'}
				</button>
			{/if}
			{#if loadError}<p class="error" role="alert">{loadError}</p>{/if}
		{:else if purged}
			<p class="muted">Screenshot deleted on schedule, 30 days after your decision.</p>
		{/if}
	</section>
{/if}

<style>
	.checks {
		display: grid;
		gap: var(--space-3);
		margin-bottom: var(--space-4);
		padding: var(--space-4);
		border: 1px solid var(--line);
		border-radius: var(--radius-md);
		background: var(--paper);
	}

	header {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		justify-content: space-between;
		gap: var(--space-2);
	}

	h3 {
		margin: 0;
		font-size: var(--text-md);
	}

	.summary {
		margin: 0;
		color: var(--status-received);
		font-size: var(--text-sm);
		font-weight: 700;
	}

	.summary.warn {
		color: var(--status-pending);
	}

	ul {
		display: grid;
		gap: var(--space-2);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	li {
		display: grid;
		grid-template-columns: 24px 1fr;
		gap: var(--space-2);
		align-items: start;
		font-size: var(--text-sm);
	}

	.icon {
		display: grid;
		width: 22px;
		height: 22px;
		place-items: center;
		border-radius: 50%;
		font-size: var(--text-xs);
		font-weight: 700;
	}

	li.pass .icon {
		color: white;
		background: var(--status-received);
	}

	li.warn .icon {
		color: var(--ink);
		background: var(--gold);
	}

	li.unknown .icon {
		color: var(--ink-60);
		background: var(--paper-2);
	}

	.text {
		display: grid;
		gap: 2px;
	}

	.text span {
		color: var(--ink-60);
	}

	.caveat {
		margin: 0;
		padding: var(--space-2) var(--space-3);
		border-left: 3px solid var(--gold);
		background: var(--gold-tint);
		font-size: var(--text-sm);
	}

	figure {
		display: grid;
		gap: var(--space-2);
		margin: 0;
	}

	img {
		max-width: 100%;
		max-height: 520px;
		justify-self: start;
		border: 1px solid var(--line);
		border-radius: var(--radius-md);
		object-fit: contain;
	}

	.muted {
		margin: 0;
		color: var(--ink-60);
		font-size: var(--text-sm);
	}

	.error {
		margin: 0;
		color: var(--status-dispute);
	}

	.reread {
		margin: 0;
		font-size: var(--text-sm);
	}

	.reread.warn {
		color: var(--status-pending);
		font-weight: 600;
	}

	.sr-only {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip: rect(0 0 0 0);
		white-space: nowrap;
	}
</style>
