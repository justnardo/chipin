<script lang="ts">
	/**
	 * Split-screen editorial landing layout for Host Sign In / Create Account.
	 *
	 * Left half: concise host welcome + 6-digit OTP HostSignIn card.
	 * Right half: full-bleed Bahamian community photography with 0% fee trust
	 * badges and non-custodial highlights.
	 */
	import HostSignIn from '#lib/components/HostSignIn.svelte';
	import { photoAlt, photoSrc } from '#lib/prototype/photos.ts';

	let {
		onsignedin
	}: {
		onsignedin: () => void | Promise<void>;
	} = $props();

	const heroPhoto = photoSrc('friends', 'full');
	const heroAlt = photoAlt('friends');
</script>

<section class="auth-landing" aria-label="Host sign in and sign up">
	<div class="shell auth-grid">
		<div class="auth-col">
			<div class="auth-intro">
				<p class="eyebrow">Host portal · 0% platform fee</p>
				<h1>Manage your Bahamian fundraiser in one place</h1>
				<p class="lede">
					Sign in with a one-time 6-digit email code to verify incoming transfers, post updates, and
					share WhatsApp Status &amp; QR cards.
				</p>
			</div>

			<div class="form-slot">
				<HostSignIn {onsignedin} />
			</div>

			<ul class="mini-trust" aria-label="Security and non-custodial guarantees">
				<li>
					<span class="dot" aria-hidden="true"></span>
					No passwords to remember
				</li>
				<li>
					<span class="dot" aria-hidden="true"></span>
					ChipIn never touches your bank account
				</li>
			</ul>
		</div>

		<aside class="visual-col" aria-label="ChipIn community showcase">
			<div class="photo-card">
				<div class="photo-stage">
					<img src={heroPhoto} alt={heroAlt} class="photo" width="1248" height="832" />
					<div class="scrim" aria-hidden="true"></div>
					<div class="top-pill">
						<span class="gold-dot" aria-hidden="true"></span>
						<span>Built for The Bahamas · 0% platform fee</span>
					</div>
				</div>

				<div class="visual-bottom">
					<p class="visual-quote">
						Every dollar goes straight from your supporter’s bank to yours.
					</p>

					<ul class="feature-pills">
						<li>
							<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4.5 10.5 8 14l7.5-8" /></svg>
							Direct Bahamian transfers
						</li>
						<li>
							<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4.5 10.5 8 14l7.5-8" /></svg>
							WhatsApp &amp; QR kit
						</li>
						<li>
							<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4.5 10.5 8 14l7.5-8" /></svg>
							Live host analytics
						</li>
					</ul>

					<div class="stat-strip">
						<div class="stat">
							<strong>0%</strong>
							<span>Platform fee</span>
						</div>
						<div class="stat-divider" aria-hidden="true"></div>
						<div class="stat">
							<strong>100%</strong>
							<span>Direct to host</span>
						</div>
						<div class="stat-divider" aria-hidden="true"></div>
						<div class="stat">
							<strong>BSD $</strong>
							<span>Local bank rails</span>
						</div>
					</div>
				</div>
			</div>
		</aside>
	</div>
</section>

<style>
	.auth-landing {
		background:
			radial-gradient(ellipse 65% 70% at 15% 0%, rgb(5 163 155 / 10%), transparent 68%),
			radial-gradient(ellipse 50% 60% at 88% 100%, rgb(242 176 30 / 9%), transparent 65%),
			var(--paper);
		padding-block: clamp(24px, 4vw, 52px) clamp(40px, 6vw, 72px);
	}

	.auth-grid {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: clamp(24px, 4vw, 48px);
		align-items: stretch;
	}

	@media (min-width: 960px) {
		.auth-grid {
			grid-template-columns: minmax(0, 0.94fr) minmax(0, 1.06fr);
			align-items: center;
		}
	}

	.auth-col {
		display: grid;
		gap: var(--space-5);
		justify-items: start;
		align-content: center;
	}

	.auth-intro {
		display: grid;
		gap: var(--space-2);
		max-width: 48ch;
	}

	.eyebrow {
		margin: 0;
		color: var(--aqua-deep);
		font-size: var(--text-xs);
		font-weight: 800;
		letter-spacing: 0.08em;
		text-transform: uppercase;
	}

	h1 {
		margin: 0;
		color: var(--ink);
		font-size: clamp(1.85rem, 3.2vw, 2.55rem);
		line-height: 1.08;
		letter-spacing: -0.025em;
	}

	.lede {
		margin: 0;
		color: var(--ink-60);
		font-size: var(--text-base);
		line-height: 1.55;
	}

	.form-slot {
		width: 100%;
		max-width: 470px;
	}

	.form-slot :global(.auth-card) {
		max-width: none;
		box-shadow:
			0 20px 44px -22px rgb(12 27 26 / 0.18),
			0 2px 8px -2px rgb(12 27 26 / 0.06);
	}

	.mini-trust {
		display: flex;
		flex-wrap: wrap;
		gap: 8px 18px;
		margin: 0;
		padding: 0;
		list-style: none;
		color: var(--ink-60);
		font-size: var(--text-xs);
		font-weight: 600;
	}

	.mini-trust li {
		display: inline-flex;
		align-items: center;
		gap: 7px;
	}

	.dot {
		width: 6px;
		height: 6px;
		border-radius: 50%;
		background: var(--aqua);
	}

	/* ---- Right-half editorial card (clean split on mobile/tablet, editorial stack on desktop) ---- */
	.visual-col {
		display: flex;
		width: 100%;
	}

	.photo-card {
		display: flex;
		flex-direction: column;
		width: 100%;
		overflow: hidden;
		border: 1px solid rgb(12 27 26 / 0.12);
		border-radius: 26px;
		background: #0a2524;
		box-shadow: 0 26px 56px -26px rgb(12 27 26 / 0.34);
	}

	.photo-stage {
		position: relative;
		width: 100%;
		aspect-ratio: 16 / 10;
		overflow: hidden;
		background: #0e2e2d;
	}

	.photo {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
		object-position: center 28%;
	}

	.scrim {
		position: absolute;
		inset: 0;
		background: linear-gradient(
			180deg,
			rgb(9 27 26 / 0.28) 0%,
			rgb(9 27 26 / 0.04) 45%,
			rgb(10 37 36 / 0.25) 100%
		);
	}

	.top-pill {
		position: absolute;
		top: 16px;
		left: 16px;
		z-index: 1;
		display: inline-flex;
		align-items: center;
		gap: 8px;
		max-width: calc(100% - 32px);
		padding: 7px 14px;
		border: 1px solid rgb(255 253 250 / 0.26);
		border-radius: var(--radius-full);
		background: rgb(9 27 26 / 0.68);
		backdrop-filter: blur(10px);
		color: #fbf7ee;
		font-size: var(--text-xs);
		font-weight: 700;
		letter-spacing: 0.015em;
	}

	.gold-dot {
		flex: none;
		width: 8px;
		height: 8px;
		border-radius: 50%;
		background: var(--gold);
		box-shadow: 0 0 0 3px rgb(242 176 30 / 0.28);
	}

	.visual-bottom {
		display: grid;
		gap: var(--space-4);
		padding: clamp(20px, 3vw, 30px);
		background: linear-gradient(180deg, #0b2928 0%, #071d1c 100%);
	}

	.visual-quote {
		margin: 0;
		color: #fffdfa;
		font-family: var(--font-display);
		font-size: clamp(1.3rem, 2.2vw, 1.75rem);
		font-weight: 800;
		line-height: 1.18;
		letter-spacing: -0.02em;
	}

	.feature-pills {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.feature-pills li {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		padding: 6px 12px;
		border: 1px solid rgb(255 253 250 / 0.16);
		border-radius: var(--radius-full);
		background: rgb(255 253 250 / 0.08);
		color: #fbf7ee;
		font-size: var(--text-xs);
		font-weight: 700;
	}

	.feature-pills svg {
		flex: none;
		width: 14px;
		height: 14px;
		fill: none;
		stroke: var(--gold);
		stroke-width: 2.4;
		stroke-linecap: round;
		stroke-linejoin: round;
	}

	.stat-strip {
		display: grid;
		grid-template-columns: 1fr auto 1fr auto 1fr;
		align-items: center;
		gap: var(--space-2);
		padding: 14px 16px;
		border: 1px solid rgb(255 253 250 / 0.14);
		border-radius: 16px;
		background: rgb(255 253 250 / 0.06);
	}

	.stat {
		display: grid;
		gap: 2px;
		justify-items: center;
		text-align: center;
		min-width: 0;
	}

	.stat strong {
		color: var(--gold);
		font-family: var(--font-display);
		font-size: clamp(1rem, 1.8vw, 1.25rem);
		font-weight: 800;
		line-height: 1.1;
	}

	.stat span {
		color: rgb(251 247 238 / 0.78);
		font-size: 0.7rem;
		font-weight: 600;
		line-height: 1.25;
	}

	.stat-divider {
		width: 1px;
		height: 28px;
		background: rgb(255 253 250 / 0.16);
	}

	@media (min-width: 960px) {
		.photo-stage {
			aspect-ratio: 16 / 11;
		}
	}

	@media (max-width: 959px) {
		.auth-col {
			justify-items: stretch;
		}

		.form-slot {
			max-width: none;
		}

		.photo-card {
			border-radius: 22px;
		}
	}

	@media (max-width: 460px) {
		.top-pill {
			top: 12px;
			left: 12px;
			padding: 6px 12px;
			font-size: 0.7rem;
		}

		.visual-bottom {
			padding: 18px;
			gap: var(--space-3);
		}

		.stat-strip {
			padding: 12px 10px;
		}
	}
</style>
