<script lang="ts">
	/**
	 * Direct Local Bank Transfers panel.
	 *
	 * Reusable non-custodial trust panel explaining that ChipIn never accesses,
	 * connects to, or touches a donor's or host's bank account — donors transfer
	 * directly in their own Bahamian banking app, upload proof of transfer, and
	 * hosts verify against their bank statement before the campaign total moves.
	 */
	import { asset } from '$app/paths';
	import type { AssetPath } from '$app/types';
	import { BANK_CHANNELS } from '#lib/prototype/banks.ts';

	let {
		headingId = 'banks-heading',
		headingTag = 'h3'
	}: {
		headingId?: string;
		headingTag?: 'h2' | 'h3';
	} = $props();

	const banks = BANK_CHANNELS.filter((b) => b.kind === 'bank' && b.id !== 'other');
</script>

<div class="banks-panel" aria-labelledby={headingId}>
	<div class="banks-top">
		<div class="banks-head">
			<p class="eyebrow">Direct local bank transfers</p>
			{#if headingTag === 'h2'}
				<h2 id={headingId} class="panel-title">Donate using your own Bahamian bank account.</h2>
			{:else}
				<h3 id={headingId} class="panel-title">Donate using your own Bahamian bank account.</h3>
			{/if}
			<p class="panel-lede">
				ChipIn <strong>never accesses, connects to, or touches your bank account</strong>. You send
				straight from your own banking app — no bank login, no card fees, and no middleman.
			</p>
		</div>
		<div class="rail-speeds" aria-label="Security and settlement times">
			<span class="speed-pill safe">
				<svg viewBox="0 0 16 16" aria-hidden="true">
					<path d="M8 1.5 2.5 3.7v4c0 3.3 2.3 5.8 5.5 6.8 3.2-1 5.5-3.5 5.5-6.8v-4L8 1.5Z" />
					<path d="m5.7 8.1 1.6 1.6 3.1-3.4" />
				</svg>
				Never accesses your bank
			</span>
			<span class="speed-pill fast">
				<span class="speed-dot" aria-hidden="true"></span>
				Same bank · Often same day
			</span>
			<span class="speed-pill ach">
				<span class="speed-dot" aria-hidden="true"></span>
				Cross-bank ACH · 2–5 business days
			</span>
		</div>
	</div>

	<ol class="bank-steps" aria-label="How a direct bank transfer updates a campaign">
		<li class="bank-step">
			<div class="step-top">
				<span class="step-num">01</span>
				<span class="step-icon" aria-hidden="true">
					<svg viewBox="0 0 20 20">
						<path d="M3 8.5 10 4l7 4.5M4.5 9.5V15M8.2 9.5V15M11.8 9.5V15M15.5 9.5V15M3 16h14" />
					</svg>
				</span>
			</div>
			<h4>Send in your own bank app</h4>
			<p>
				Copy the host’s Bahamian bank details on ChipIn and transfer directly from your own account.
				ChipIn never sees your login or holds the money.
			</p>
		</li>

		<li class="bank-step">
			<div class="step-top">
				<span class="step-num">02</span>
				<span class="step-icon" aria-hidden="true">
					<svg viewBox="0 0 20 20">
						<rect x="4" y="2.5" width="12" height="15" rx="2" />
						<path d="M7.5 7.5h5M7.5 11h5M7.5 14h3" />
					</svg>
				</span>
			</div>
			<h4>Donor shares proof of transfer</h4>
			<p>
				Upload your bank receipt or transfer screenshot on ChipIn so the host has your amount, date,
				and reference number ready to match.
			</p>
		</li>

		<li class="bank-step">
			<div class="step-top">
				<span class="step-num step-num-gold">03</span>
				<span class="step-icon step-icon-gold" aria-hidden="true">
					<svg viewBox="0 0 20 20">
						<circle cx="10" cy="10" r="7.2" />
						<path d="m7 10.2 2.1 2.1 4.2-4.5" />
					</svg>
				</span>
			</div>
			<h4>Host verifies &amp; campaign updates</h4>
			<p>
				The host checks their own bank statement and confirms the deposit arrived — only then does
				the public campaign total update.
			</p>
		</li>
	</ol>

	<div class="banks-list-block">
		<p class="banks-sublabel">
			Send from any major Bahamian bank — directly in your own banking app
		</p>
		<ul class="bank-logos-grid">
			{#each banks as bank (bank.id)}
				<li class="bank-logo-card" title={bank.name}>
					<div class="logo-box">
						<img
							src={asset(`banks/logos/${bank.id}.${bank.logoExt ?? 'svg'}` as AssetPath)}
							alt={bank.name}
							loading="lazy"
						/>
					</div>
					<span class="bank-name">{bank.shortName}</span>
				</li>
			{/each}
		</ul>
	</div>

	<div class="coming-soon-bar">
		<span class="soon-badge">Coming soon</span>
		<p>
			Digital wallets &amp; local credit unions — <strong>SandDollar</strong>,
			<strong>Kanoo</strong>, <strong>Omni Financial</strong>, and
			<strong>Teachers &amp; Salaried Workers Co-op Credit Union</strong>.
		</p>
	</div>
</div>

<style>
	.banks-panel {
		display: grid;
		gap: var(--space-6);
		padding: clamp(22px, 4vw, 40px);
		border: 1px solid var(--line);
		border-radius: var(--radius-lg);
		background: var(--surface);
		box-shadow: var(--shadow-md);
	}

	.banks-top {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-end;
		justify-content: space-between;
		gap: var(--space-4) var(--space-6);
	}

	.banks-head {
		max-width: 56ch;
	}

	.eyebrow {
		margin: 0 0 6px;
		color: var(--aqua-deep);
		font-size: var(--text-xs);
		font-weight: 800;
		letter-spacing: 0.08em;
		text-transform: uppercase;
	}

	.panel-title {
		margin: 0 0 var(--space-2);
		font-family: var(--font-display);
		font-size: var(--text-xl);
		line-height: 1.15;
		letter-spacing: -0.02em;
		color: var(--ink);
	}

	.panel-lede {
		margin: 0;
		color: var(--ink-60);
		font-size: var(--text-sm);
		line-height: 1.55;
	}

	.panel-lede strong {
		color: var(--ink);
		font-weight: 700;
	}

	.rail-speeds {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}

	.speed-pill {
		display: inline-flex;
		align-items: center;
		gap: 7px;
		padding: 7px 14px;
		border: 1px solid var(--line);
		border-radius: var(--radius-full);
		font-size: var(--text-xs);
		font-weight: 700;
		white-space: nowrap;
	}

	.speed-pill.safe {
		border-color: var(--ink);
		background: var(--ink);
		color: var(--paper);
	}

	.speed-pill.safe svg {
		width: 14px;
		height: 14px;
		flex: none;
		fill: none;
		stroke: var(--gold);
		stroke-width: 1.8;
		stroke-linecap: round;
		stroke-linejoin: round;
	}

	.speed-pill.fast {
		border-color: rgb(5 163 155 / 32%);
		background: var(--aqua-tint);
		color: var(--aqua-deep);
	}

	.speed-pill.ach {
		border-color: rgb(217 151 26 / 35%);
		background: var(--gold-tint);
		color: #7c5200;
	}

	.speed-dot {
		width: 8px;
		height: 8px;
		border-radius: 50%;
		background: currentColor;
	}

	.bank-steps {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-3);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.bank-step {
		display: grid;
		align-content: start;
		gap: 8px;
		padding: 20px 20px 22px;
		border: 1px solid var(--line);
		border-radius: var(--radius-md);
		background: var(--paper);
	}

	.step-top {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 10px;
		margin-bottom: 4px;
	}

	.step-num {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		padding: 3px 10px;
		border-radius: var(--radius-full);
		background: var(--aqua-tint);
		color: var(--aqua-deep);
		font-family: var(--font-display);
		font-size: var(--text-xs);
		font-weight: 800;
		letter-spacing: 0.04em;
	}

	.step-num-gold {
		background: var(--gold-tint);
		color: #7c5200;
	}

	.step-icon {
		display: inline-flex;
		width: 34px;
		height: 34px;
		align-items: center;
		justify-content: center;
		border: 1px solid var(--line);
		border-radius: 10px;
		background: var(--surface);
		color: var(--aqua-deep);
	}

	.step-icon-gold {
		border-color: rgb(217 151 26 / 35%);
		background: #fffaf0;
		color: #9a6700;
	}

	.step-icon svg {
		width: 18px;
		height: 18px;
		fill: none;
		stroke: currentColor;
		stroke-width: 1.8;
		stroke-linecap: round;
		stroke-linejoin: round;
	}

	.bank-step h4 {
		margin: 0;
		color: var(--ink);
		font-family: var(--font-display);
		font-size: var(--text-md);
		font-weight: 800;
		letter-spacing: -0.015em;
	}

	.bank-step p {
		margin: 0;
		color: var(--ink-60);
		font-size: var(--text-sm);
		line-height: 1.55;
	}

	.banks-list-block {
		display: grid;
		gap: var(--space-3);
	}

	.banks-sublabel {
		margin: 0;
		color: var(--ink-60);
		font-size: 0.74rem;
		font-weight: 700;
		letter-spacing: 0.06em;
		text-transform: uppercase;
	}

	.bank-logos-grid {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: var(--space-3);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.bank-logo-card {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
		padding: 14px 12px 12px;
		border: 1px solid var(--line);
		border-radius: var(--radius-md);
		background: #ffffff;
		transition:
			transform var(--dur-fast) var(--ease),
			border-color var(--dur-fast) var(--ease),
			box-shadow var(--dur-fast) var(--ease);
	}

	.bank-logo-card:hover {
		border-color: var(--aqua);
		box-shadow: var(--shadow-sm);
		transform: translateY(-1px);
	}

	.logo-box {
		display: flex;
		width: 100%;
		height: 36px;
		align-items: center;
		justify-content: center;
	}

	.logo-box img {
		display: block;
		max-width: 90%;
		max-height: 32px;
		width: auto;
		height: auto;
		object-fit: contain;
	}

	.bank-name {
		color: var(--ink-60);
		font-size: 0.73rem;
		font-weight: 600;
		text-align: center;
		line-height: 1.25;
	}

	.coming-soon-bar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2) var(--space-3);
		padding-top: var(--space-5);
		border-top: 1px dashed var(--border);
	}

	.soon-badge {
		padding: 4px 12px;
		border-radius: var(--radius-full);
		background: var(--paper-2);
		color: var(--ink);
		font-size: 11px;
		font-weight: 800;
		letter-spacing: 0.06em;
		text-transform: uppercase;
		white-space: nowrap;
	}

	.coming-soon-bar p {
		margin: 0;
		color: var(--ink-60);
		font-size: var(--text-sm);
		line-height: 1.5;
	}

	.coming-soon-bar strong {
		color: var(--ink);
		font-weight: 600;
	}

	@media (min-width: 640px) {
		.bank-logos-grid {
			grid-template-columns: repeat(3, minmax(0, 1fr));
		}
	}

	@media (min-width: 860px) {
		.bank-steps {
			grid-template-columns: repeat(3, minmax(0, 1fr));
			gap: var(--space-4);
		}
	}

	@media (min-width: 980px) {
		.bank-logos-grid {
			grid-template-columns: repeat(6, minmax(0, 1fr));
		}
	}
</style>
