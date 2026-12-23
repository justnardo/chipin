<script lang="ts">
	/**
	 * One footer for every route.
	 *
	 * Clean editorial layout on ChipIn's deep Ink surface: top brand + dual CTA
	 * bar, four-column navigation with a direct-bank guarantee card, and a
	 * concise non-custodial disclosure base.
	 */
	import { resolve } from '$app/paths';
	import { CONTACT_EMAIL } from '#lib/contact.ts';
	import { dataMode } from '#lib/data/index.ts';
	import BrandMark from './BrandMark.svelte';
	import InstallApp from './InstallApp.svelte';

	const live = dataMode === 'live';
	const year = new Date().getFullYear();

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

	<div class="shell footer-shell">
		<!-- Top Brand & Action Banner -->
		<div class="footer-top">
			<div class="brand-block">
				<a class="brand-home" href={resolve('/')} aria-label="ChipIn home">
					<BrandMark tone="onDark" />
				</a>
				<p>
					Raise money together in The Bahamas — supporters transfer straight from their own bank to
					the host, with 0% platform fee.
				</p>
			</div>

			<div class="top-actions">
				<a class="footer-cta-primary" href={resolve('start')}>Start a ChipIn →</a>
				<a class="footer-cta-secondary" href={resolve('discover')}>Discover fundraisers</a>
			</div>
		</div>

		<!-- Four-column Navigation & Trust Card -->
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
				<a href={resolve('#faq')}>Questions &amp; answers</a>
				<InstallApp variant="link" />
			</div>

			<div class="col">
				<h2>Hosts &amp; Support</h2>
				<a href={resolve('start')}>Start a ChipIn</a>
				<a href={resolve(live ? 'host' : 'c/rainbow/host')}>Sign in / Host dashboard</a>
				<a href={resolve('contact')}>Contact us</a>
				<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- resolved via resolve('contact') -->
				<a href={`${resolve('contact')}?topic=feedback`}>Share feedback</a>
				<a href={resolve('terms')}>Terms of Use</a>
				<a href={resolve('privacy')}>Privacy Policy</a>
				<a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>
			</div>

			<div class="trust-card">
				<div class="trust-top">
					<span class="trust-pill">
						<svg viewBox="0 0 16 16" aria-hidden="true">
							<path d="M8 1.5 2.5 3.7v4c0 3.3 2.3 5.8 5.5 6.8 3.2-1 5.5-3.5 5.5-6.8v-4L8 1.5Z" />
							<path d="m5.7 8.1 1.6 1.6 3.1-3.4" />
						</svg>
						0% platform fee
					</span>
					<span class="locale-tag">BSD $ · The Bahamas</span>
				</div>
				<p class="trust-title">From Grand Bahama to Inagua.</p>
				<p class="trust-body">
					Donate straight from your own Bahamian bank — ChipIn never accesses, connects to, or
					touches your bank account. Digital wallets &amp; local credit unions coming soon.
				</p>
				<div class="trust-foot">
					<span>100% direct to host</span>
					<a class="trust-link" href={resolve('trust')}>How trust works →</a>
				</div>
			</div>
		</div>

		<!-- Bottom Legal Base -->
		<div class="legal">
			<p class="legal-note">
				ChipIn coordinates direct community giving across The Bahamas and never holds, pools, or
				transmits funds.
			</p>
			<p class="copyright tabular">© {year} ChipIn</p>
		</div>
	</div>
</footer>

<style>
	.site-footer {
		position: relative;
		padding-block: 0 var(--space-7);
		background:
			radial-gradient(55% 45% at 88% 0%, rgb(5 163 155 / 15%), transparent 65%),
			radial-gradient(45% 40% at 12% 100%, rgb(242 176 30 / 8%), transparent 65%), var(--ink);
	}

	.accent-rule {
		height: 3px;
		background: linear-gradient(90deg, var(--aqua) 0%, var(--aqua-bright) 50%, var(--gold) 100%);
	}

	@media (max-width: 760px) {
		.site-footer.with-sticky-bar {
			padding-bottom: calc(var(--sticky-bar-height) + var(--space-4) + env(safe-area-inset-bottom));
		}
	}

	.footer-shell {
		display: grid;
		gap: 0;
	}

	/* ---- Top Brand & Action Banner ----------------------------------------- */
	.footer-top {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-5);
		padding-block: clamp(32px, 5vw, 48px) clamp(24px, 4vw, 36px);
		border-bottom: 1px solid rgb(251 247 238 / 11%);
	}

	.brand-block {
		display: grid;
		justify-items: start;
		gap: var(--space-3);
		max-width: 46ch;
	}

	.brand-home {
		display: inline-flex;
		text-decoration: none;
	}

	.brand-block p {
		margin: 0;
		color: var(--on-ink-soft);
		font-size: var(--text-sm);
		line-height: 1.58;
	}

	.top-actions {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 10px;
	}

	.site-footer a.footer-cta-primary,
	.site-footer a.footer-cta-secondary {
		display: inline-flex;
		min-height: 44px;
		align-items: center;
		justify-content: center;
		padding: 0 22px;
		border-radius: var(--radius-full);
		font-size: var(--text-sm);
		font-weight: 800;
		text-decoration: none;
		white-space: nowrap;
		transition:
			background-color var(--dur-fast) var(--ease),
			border-color var(--dur-fast) var(--ease),
			transform var(--dur-fast) var(--ease);
	}

	.site-footer a.footer-cta-primary {
		background: var(--gold);
		color: var(--ink);
	}

	.site-footer a.footer-cta-primary:hover {
		background: #f8be3a;
		color: var(--ink);
		transform: translateY(-1px);
	}

	.site-footer a.footer-cta-secondary {
		border: 1px solid rgb(251 247 238 / 22%);
		background: rgb(251 247 238 / 6%);
		color: var(--paper);
	}

	.site-footer a.footer-cta-secondary:hover {
		border-color: rgb(20 190 178 / 55%);
		background: rgb(20 190 178 / 12%);
		color: var(--paper);
	}

	/* ---- Four-Column Grid -------------------------------------------------- */
	.footer-grid {
		display: grid;
		gap: var(--space-6);
		padding-block: clamp(28px, 4.5vw, 44px);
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
		font-size: 0.7rem;
		font-weight: 800;
		letter-spacing: 0.12em;
		text-transform: uppercase;
	}

	.site-footer .col a {
		display: inline-flex;
		min-height: 36px;
		align-items: center;
		color: var(--on-ink-soft);
		font-size: var(--text-sm);
		text-decoration: none;
		transition: color var(--dur-fast) var(--ease);
	}

	.site-footer .col a:hover {
		color: var(--paper);
		text-decoration: underline;
		text-decoration-color: var(--gold);
		text-underline-offset: 4px;
	}

	/* ---- Direct-Bank Guarantee Card ---------------------------------------- */
	.trust-card {
		display: grid;
		align-content: start;
		align-self: start;
		gap: 12px;
		padding: 22px 24px;
		border: 1px solid rgb(20 190 178 / 24%);
		border-radius: var(--radius-lg);
		background: linear-gradient(180deg, rgb(251 247 238 / 7%) 0%, rgb(251 247 238 / 3%) 100%);
	}

	.trust-top {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
	}

	.trust-pill {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		padding: 4px 10px;
		border: 1px solid rgb(20 190 178 / 35%);
		border-radius: var(--radius-full);
		background: rgb(20 190 178 / 14%);
		color: var(--aqua-bright);
		font-size: 0.68rem;
		font-weight: 800;
		letter-spacing: 0.05em;
		text-transform: uppercase;
	}

	.trust-pill svg {
		width: 13px;
		height: 13px;
		flex: none;
		fill: none;
		stroke: var(--gold);
		stroke-width: 1.9;
		stroke-linecap: round;
		stroke-linejoin: round;
	}

	.locale-tag {
		color: rgb(251 247 238 / 55%);
		font-size: 0.72rem;
		font-weight: 700;
	}

	.trust-title {
		margin: 2px 0 0;
		color: var(--paper);
		font-family: var(--font-display);
		font-size: var(--text-lg);
		font-weight: 800;
		line-height: 1.2;
		letter-spacing: -0.015em;
	}

	.trust-body {
		margin: 0;
		color: var(--on-ink-soft);
		font-size: var(--text-xs);
		line-height: 1.6;
	}

	.trust-foot {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 8px 12px;
		margin-top: 2px;
		padding-top: 12px;
		border-top: 1px solid rgb(251 247 238 / 10%);
		color: rgb(251 247 238 / 60%);
		font-size: 0.72rem;
		font-weight: 700;
	}

	.site-footer a.trust-link {
		color: var(--gold);
		text-decoration: none;
		font-weight: 800;
	}

	.site-footer a.trust-link:hover {
		color: #f8be3a;
		text-decoration: underline;
		text-underline-offset: 3px;
	}

	/* ---- Legal Base -------------------------------------------------------- */
	.legal {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2) var(--space-4);
		padding-top: var(--space-5);
		border-top: 1px solid rgb(251 247 238 / 11%);
	}

	.legal-note {
		margin: 0;
		color: rgb(251 247 238 / 52%);
		font-size: var(--text-xs);
		line-height: 1.5;
	}

	.copyright {
		margin: 0;
		color: rgb(251 247 238 / 52%);
		font-size: var(--text-xs);
		font-weight: 600;
		white-space: nowrap;
	}

	@media (min-width: 640px) {
		.footer-grid {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}

	@media (min-width: 960px) {
		.footer-grid {
			grid-template-columns: minmax(0, 0.95fr) minmax(0, 1fr) minmax(0, 1.05fr) minmax(0, 1.45fr);
			gap: var(--space-7);
		}
	}
</style>
