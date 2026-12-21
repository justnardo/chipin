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
		(report.proofs ?? []).filter((p) => p.uploadedAt && !p.purgedAt).at(-1) ?? null
	);
	const purged = $derived((report.proofs ?? []).some((p) => p.purgedAt));
	const warnings = $derived(checks.filter((c) => c.result === 'warn').length);
	const hasContent = $derived(checks.length > 0 || proof !== null || purged);

	let imageUrl = $state<string | null>(null);
	let loading = $state(false);
	let loadError = $state('');
	let hostRead = $state<ExtractedReceipt | null>(null);
	let hostReadError = $state('');
	let zoomOpen = $state(false);
	let zoomDialog = $state<HTMLDialogElement | null>(null);

	const hostAmount = $derived(hostRead?.amountCents?.value ?? null);
	const hostAmountMismatch = $derived(hostAmount !== null && hostAmount !== report.reportedCents);

	$effect(() => {
		const el = zoomDialog;
		if (!el) return;
		if (zoomOpen && imageUrl) {
			if (!el.open) el.showModal();
		} else if (el.open) {
			el.close();
		}
	});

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
		zoomOpen = false;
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

{#if hasContent}
	<section class="checks" aria-label="Donor screenshot and checks">
		<header>
			<h3>{checks.length > 0 ? 'Screenshot checks' : 'Donor receipt screenshot'}</h3>
			{#if checks.length > 0}
				<p class="summary" class:warn={warnings > 0}>
					{#if warnings > 0}
						{warnings}
						{warnings === 1 ? 'thing' : 'things'} to look at
					{:else}
						Paperwork lines up
					{/if}
				</p>
			{:else if proof}
				<p class="summary">Uploaded by donor</p>
			{/if}
		</header>

		{#if checks.length > 0}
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
		{/if}

		<p class="caveat">
			A screenshot helps you match the amount, date, and reference — it does not prove money
			arrived. Always check your own bank statement before marking a transfer received.
		</p>

		{#if proof}
			{#if imageUrl}
				<figure>
					<button
						type="button"
						class="zoom-trigger"
						onclick={() => (zoomOpen = true)}
						aria-label="Open full-size payment screenshot"
					>
						<img src={imageUrl} alt="Payment screenshot uploaded by the donor" />
					</button>
					<figcaption>
						<button type="button" class="ghost" onclick={() => (zoomOpen = true)}>
							View full size
						</button>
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
					{loading ? 'Opening…' : 'View donor screenshot'}
				</button>
			{/if}
			{#if loadError}<p class="error" role="alert">{loadError}</p>{/if}
		{:else if purged}
			<p class="muted">Screenshot deleted on schedule, 30 days after your decision.</p>
		{/if}
	</section>
{/if}

<dialog
	bind:this={zoomDialog}
	class="zoom-dialog"
	aria-label="Full-size donor payment screenshot"
	onclick={(e) => {
		if (e.target === zoomDialog) zoomOpen = false;
	}}
	oncancel={() => (zoomOpen = false)}
>
	{#if imageUrl}
		<div class="zoom-sheet">
			<div class="zoom-top">
				<strong>Donor payment screenshot</strong>
				<button type="button" class="ghost" onclick={() => (zoomOpen = false)}>Close</button>
			</div>
			<img
				class="zoom-img"
				src={imageUrl}
				alt="Full-size payment screenshot uploaded by the donor"
			/>
			<p class="zoom-note">
				Match this reference, date, and amount against your own bank statement before confirming.
			</p>
		</div>
	{/if}
</dialog>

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

	figcaption {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}

	.zoom-trigger {
		display: inline-block;
		justify-self: start;
		padding: 0;
		border: 0;
		background: transparent;
		cursor: zoom-in;
	}

	img {
		display: block;
		max-width: 100%;
		max-height: 520px;
		justify-self: start;
		border: 1px solid var(--line);
		border-radius: var(--radius-md);
		object-fit: contain;
	}

	.zoom-dialog {
		width: min(760px, calc(100vw - 24px));
		max-width: none;
		max-height: min(92dvh, 860px);
		margin: auto;
		padding: 0;
		border: 0;
		background: transparent;
	}

	.zoom-dialog::backdrop {
		background: rgb(12 27 26 / 68%);
		backdrop-filter: blur(4px);
	}

	.zoom-sheet {
		display: grid;
		gap: 12px;
		max-height: min(92dvh, 860px);
		overflow-y: auto;
		padding: 18px;
		border: 1px solid var(--line);
		border-radius: 20px;
		background: var(--surface);
		box-shadow: 0 24px 70px rgb(12 27 26 / 40%);
	}

	.zoom-top {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
	}

	.zoom-img {
		width: 100%;
		max-height: 70dvh;
		justify-self: center;
		background: var(--paper);
	}

	.zoom-note {
		margin: 0;
		color: var(--ink-60);
		font-size: var(--text-xs);
		text-align: center;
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
