<script lang="ts">
	/**
	 * One footer for every route.
	 *
	 * Structured editorial layout on ChipIn's deep Ink surface: top brand + quick
	 * CTA bar, four-column navigation including direct cause shortcuts, and the
	 * required photography disclosure and First Glance Bahamas credit.
	 */
	import { resolve } from '$app/paths';
	import { dataMode } from '#lib/data/index.ts';
	import BrandMark from './BrandMark.svelte';
	import InstallApp from './InstallApp.svelte';

	const live = dataMode === 'live';

	let { stickyBarClearance = false }: { stickyBarClearance?: boolean } = $props();

	const causeLinks = [
		{ label: 'Medical & care', id: 'Medical' },
		{ label: 'Community & church', id: 'Community' },
		{ label: 'School & youth', id: 'Education' },
		{ label: 'Funerals & memorials', id: 'Funeral' },
		{ label: 'Storm & emergency', id: 'Emergency' }
	] as const;

	function causeHref(id: string): string {
		return `${resolve('discover')}?cause=${encodeURIComponent(id)}`;
	}
</script>

<footer class="site-footer band-dark on-dark" class:with-sticky-bar={stickyBarClearance}>
	<div class="accent-rule" aria-hidden="true"></div>

	<div class="shell">
		<!-- Top brand & quick action bar -->
		<div class="footer-top">
			<div class="brand-block">
				<BrandMark tone="onDark" />
				<p>
					Direct community fundraising for The Bahamas — neighbours chip in what they can, straight
					from their bank to the host.
				</p>
			</div>

			<div class="top-actions">
				<span class="locale-pill">
					<span class="locale-dot" aria-hidden="true"></span>
					BSD $ · The Bahamas
				</span>
				<a class="btn footer-cta" href={resolve('start')}>Start a ChipIn</a>
			</div>
		</div>

		<!-- Four-column structured navigation -->
		<div class="footer-grid">
			<div class="col">
				<h2>Fundraise for</h2>
				{#each causeLinks as c (c.id)}
					<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- resolved in causeHref -->
					<a href={causeHref(c.id)}>{c.label}</a>
				{/each}
			</div>

			<div class="col">
				<h2>Donors</h2>
				<a href={resolve('discover')}>Discover fundraisers</a>
				<a href={resolve('#how')}>How ChipIn works</a>
				<a href={resolve('trust')}>Trust &amp; verification</a>
				<a href={resolve('#faq')}>Questions</a>
				<InstallApp variant="link" />
			</div>

			<div class="col">
				<h2>Hosts</h2>
				<a href={resolve('start')}>Start a ChipIn</a>
				<a href={resolve(live ? 'host' : 'c/rainbow/host')}>Host dashboard</a>
				{#if !live}
					<a href={resolve('c/rainbow')}>Example campaign</a>
				{/if}
				<a href={resolve('contact')}>Contact us</a>
			</div>

			<div class="coverage-card">
				<p class="cov-eyebrow">Where we work</p>
				<p class="cov-title">From Grand Bahama to Inagua.</p>
				<p class="cov-body">
					Donate straight from your own Bahamian bank — ChipIn never accesses or touches your bank
					account. Digital wallets &amp; local credit unions coming soon.
				</p>
				<span class="cov-pill">0% platform fee</span>
			</div>
		</div>

		<!-- Legal & attribution -->
		<div class="legal">
			<p class="legal-note">
				ChipIn coordinates direct community giving across The Bahamas and never holds, pools, or
				transmits funds.
			</p>
			<div class="legal-right">
				<span class="credit">
					Built by
					<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- external agency site -->
					<a href="https://1stglance.co" target="_blank" rel="noopener">First Glance Bahamas</a>
				</span>
			</div>
		</div>
	</div>
</footer>

<style>
	.site-footer {
		position: relative;
		padding-block: 0 var(--space-7);
		background:
			radial-gradient(60% 45% at 88% 0%, rgb(5 163 155 / 12%), transparent 65%), var(--ink);
	}

	.accent-rule {
		height: 4px;
		background: linear-gradient(90deg, var(--aqua) 0%, var(--aqua-bright) 48%, var(--gold) 100%);
	}

	@media (max-width: 760px) {
		.site-footer.with-sticky-bar {
			padding-bottom: calc(var(--sticky-bar-height) + var(--space-4) + env(safe-area-inset-bottom));
		}
	}

	/* ---- Top Brand & CTA Bar ----------------------------------------------- */
	.footer-top {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-5);
		padding-block: var(--space-7) var(--space-6);
		border-bottom: 1px solid rgb(251 247 238 / 12%);
	}

	.brand-block {
		max-width: 44ch;
	}

	.brand-block p {
		margin: var(--space-3) 0 0;
		color: var(--on-ink-soft);
		font-size: var(--text-sm);
		line-height: 1.55;
	}

	.top-actions {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-3);
	}

	.locale-pill {
		display: inline-flex;
		min-height: 40px;
		align-items: center;
		gap: 8px;
		padding: 0 14px;
		border: 1px solid rgb(251 247 238 / 16%);
		border-radius: var(--radius-full);
		background: rgb(251 247 238 / 6%);
		color: var(--paper);
		font-size: var(--text-xs);
		font-weight: 700;
	}

	.locale-dot {
		width: 8px;
		height: 8px;
		border-radius: 50%;
		background: var(--aqua-bright);
	}

	.footer-cta {
		display: inline-flex;
		min-height: 44px;
		align-items: center;
		justify-content: center;
		padding: 0 22px;
		border-radius: var(--radius-full);
		background: var(--gold);
		color: var(--ink);
		font-size: var(--text-sm);
		font-weight: 700;
		text-decoration: none;
		transition:
			background-color var(--dur-fast) var(--ease),
			transform var(--dur-fast) var(--ease);
	}

	.footer-cta:hover {
		background: var(--gold-deep);
		transform: translateY(-1px);
	}

	/* ---- Four-column Grid -------------------------------------------------- */
	.footer-grid {
		display: grid;
		gap: var(--space-6);
		padding-block: var(--space-7);
	}

	.col {
		display: grid;
		align-content: start;
		gap: 2px;
	}

	.col h2 {
		margin: 0 0 var(--space-3);
		color: var(--aqua-bright);
		font-family: var(--font-body);
		font-size: 11px;
		font-weight: 700;
		letter-spacing: 0.14em;
		text-transform: uppercase;
	}

	.col a {
		display: inline-flex;
		min-height: 38px;
		align-items: center;
		color: var(--on-ink-soft);
		font-size: var(--text-sm);
		text-decoration: none;
		transition: color var(--dur-fast) var(--ease);
	}

	.col a:hover {
		color: var(--paper);
		text-decoration: underline;
	}

	.coverage-card {
		display: grid;
		align-content: start;
		gap: 8px;
		padding: var(--space-5);
		border: 1px solid rgb(251 247 238 / 12%);
		border-radius: var(--radius-lg);
		background: rgb(251 247 238 / 5%);
	}

	.cov-eyebrow {
		margin: 0;
		color: var(--gold);
		font-size: 11px;
		font-weight: 700;
		letter-spacing: 0.12em;
		text-transform: uppercase;
	}

	.cov-title {
		margin: 0;
		color: var(--paper);
		font-family: var(--font-display);
		font-size: var(--text-lg);
		font-weight: 700;
		line-height: 1.2;
	}

	.cov-body {
		margin: 0;
		color: var(--on-ink-soft);
		font-size: var(--text-xs);
		line-height: 1.55;
	}

	.cov-pill {
		justify-self: start;
		margin-top: 6px;
		padding: 4px 12px;
		border: 1px solid rgb(20 190 178 / 38%);
		border-radius: var(--radius-full);
		background: rgb(20 190 178 / 14%);
		color: var(--aqua-bright);
		font-size: 11px;
		font-weight: 700;
		letter-spacing: 0.04em;
		text-transform: uppercase;
	}

	/* ---- Legal & Disclosure Base ------------------------------------------- */
	.legal {
		display: grid;
		gap: var(--space-3);
		padding-top: var(--space-5);
		border-top: 1px solid rgb(251 247 238 / 12%);
	}

	.legal-note {
		margin: 0;
		max-width: 88ch;
		color: var(--ink-40);
		font-size: var(--text-xs);
		line-height: 1.5;
	}

	.legal-right {
		display: flex;
		align-items: center;
		gap: var(--space-4);
	}

	.credit {
		color: var(--ink-40);
		font-size: var(--text-xs);
		white-space: nowrap;
	}

	.credit a {
		color: var(--paper);
		font-weight: 700;
		text-decoration: underline;
		text-decoration-color: var(--gold);
		text-decoration-thickness: 2px;
		text-underline-offset: 3px;
	}

	.credit a:hover {
		color: var(--gold);
	}

	@media (min-width: 640px) {
		.footer-grid {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}

	@media (min-width: 960px) {
		.footer-grid {
			grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) minmax(0, 1fr) minmax(0, 1.35fr);
			gap: var(--space-7);
		}

		.legal {
			grid-template-columns: minmax(0, 1fr) auto;
			align-items: baseline;
		}
	}
</style>
