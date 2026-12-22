<script lang="ts">
	import { resolve } from '$app/paths';
	import AccountabilityStrip from '#lib/components/AccountabilityStrip.svelte';
	import DirectBankTransfers from '#lib/components/DirectBankTransfers.svelte';
	import SiteFooter from '#lib/components/SiteFooter.svelte';
	import SiteHeader from '#lib/components/SiteHeader.svelte';
	import VerifiedBadge from '#lib/components/VerifiedBadge.svelte';

	const STEPS = [
		{
			num: '01',
			title: 'Optional to start — never blocks urgent need',
			body: 'Any host can launch a campaign right away. Earning a badge is optional, free, and adds extra confidence for neighbours who don’t know you personally yet.'
		},
		{
			num: '02',
			title: 'Private 30-minute upload slot',
			body: 'From your Host Hub, you choose Individual host or Church / charity / school and upload your ID + selfie (plus organisation proof for groups) into a locked, non-public bucket.'
		},
		{
			num: '03',
			title: 'Human review & bank name match',
			body: 'A ChipIn reviewer checks that the selfie matches the government ID, reviews any organisation proof, and compares the legal or organisation name against the campaign’s receiving bank account name.'
		},
		{
			num: '04',
			title: 'Photos permanently purged after decision',
			body: 'As soon as a decision is recorded, your ID, selfie, and organisation files are scheduled for immediate permanent deletion. ChipIn never keeps a library of Bahamian IDs.'
		}
	] as const;

	const CONFIRMS = [
		'A real ChipIn reviewer matched a Bahamian government ID to a live selfie.',
		'For Verified organisations, official registration or authority documentation was reviewed alongside an authorised officer’s ID.',
		'When noted on the badge, the receiving bank account name was checked against the verified legal or organisation name.',
		'Verified hosts’ campaigns are listed first in Discover and can have verification revoked immediately if trust is breached.'
	] as const;

	const DOES_NOT = [
		'ChipIn never holds, pools, or moves your money — every transfer goes straight from your Bahamian bank to the host.',
		'A badge confirms who is behind the page, not how funds will be spent after they arrive in the host’s bank account.',
		'ChipIn never labels an external bank transfer or uploaded screenshot as “verified” — totals update only after the host checks their own bank statement.',
		'ChipIn cannot reverse an external bank transfer. If you suspect fraud after sending money, contact your bank right away as well as our safety team.'
	] as const;
</script>

<svelte:head>
	<title>Trust &amp; Verification | ChipIn Bahamas</title>
	<meta
		name="description"
		content="Learn what ChipIn's Verified host and Verified organisation badges mean, how bank-account name matching works, how IDs are deleted after review, and how community accountability protects donors."
	/>
	<link rel="canonical" href="https://www.chipin242.com/trust" />
</svelte:head>

<SiteHeader />

<main class="trust-page">
	<!-- 1. Editorial Hero -->
	<section class="trust-hero">
		<div class="shell hero-inner">
			<p class="eyebrow">ChipIn Trust &amp; Verification Standard</p>
			<h1>Clear identity, honest boundaries, zero custody of your money.</h1>
			<p class="hero-lede">
				ChipIn replaces scattered WhatsApp screenshots with transparent, human-reviewed fundraiser
				pages. Here is exactly what our badges represent, how hosts earn them, and what ChipIn will
				never pretend to guarantee.
			</p>
			<div class="hero-actions">
				<a class="btn-primary" href={resolve('host')}>Verify your host account</a>
				<a class="btn-secondary" href={resolve('discover')}>Browse fundraisers</a>
			</div>
		</div>
	</section>

	<!-- 2. The Two Verification Tiers (Interactive live badge previews) -->
	<section class="shell section" aria-labelledby="tiers-heading">
		<div class="sec-head">
			<p class="eyebrow">Two verification tiers</p>
			<h2 id="tiers-heading">Tap either badge to see what donors see</h2>
			<p class="sec-sub">
				Every verified badge on ChipIn is clickable so donors can verify what was checked right
				where they are reading — no hidden fine print.
			</p>
		</div>

		<div class="tier-grid">
			<article class="tier-card">
				<div class="tier-top">
					<VerifiedBadge size="md" kind="person" bankMatched />
					<span class="tier-audience">Individuals &amp; families</span>
				</div>
				<h3>Verified host</h3>
				<p>
					Built for everyday Bahamians raising funds for medical bills, funerals, tuition, or
					emergency recovery.
				</p>
				<ul class="check-list">
					<li>Bahamian passport, driver’s licence, voter’s card, or government ID checked</li>
					<li>Live selfie holding the ID matched by a human reviewer</li>
					<li>Receiving bank account name checked against verified legal name</li>
					<li>Badge applies across all of the host’s campaigns &amp; lists them first</li>
				</ul>
			</article>

			<article class="tier-card org-card">
				<div class="tier-top">
					<VerifiedBadge size="md" kind="organisation" bankMatched />
					<span class="tier-audience">Churches, NPOs &amp; schools</span>
				</div>
				<h3>Verified organisation</h3>
				<p>
					Built for registered non-profits, churches, schools, civic clubs, and community centres
					raising directly into an organisational account.
				</p>
				<ul class="check-list">
					<li>
						Bahamas NPO certificate, church/school letterhead, or authorisation letter checked
					</li>
					<li>Authorised officer’s government ID + selfie matched by a human reviewer</li>
					<li>Receiving bank account name checked against the organisation’s official name</li>
					<li>Distinct shield badge + priority placement across Discover</li>
				</ul>
			</article>
		</div>
	</section>

	<!-- 3. How Verification Is Earned (4 steps) -->
	<section class="band-tint section" aria-labelledby="steps-heading">
		<div class="shell">
			<div class="sec-head">
				<p class="eyebrow">How a badge is earned</p>
				<h2 id="steps-heading">Simple for hosts. Privacy-first by design.</h2>
			</div>

			<ol class="steps-grid">
				{#each STEPS as step (step.num)}
					<li class="step-card">
						<span class="step-num tabular">{step.num}</span>
						<h3>{step.title}</h3>
						<p>{step.body}</p>
					</li>
				{/each}
			</ol>
		</div>
	</section>

	<!-- 3b. Direct Local Bank Transfers -->
	<section class="shell section" aria-labelledby="trust-banks-heading">
		<DirectBankTransfers headingTag="h2" headingId="trust-banks-heading" />
	</section>

	<!-- 4. Honest Boundary: What It Confirms vs. What It Does Not Promise -->
	<section class="shell section" aria-labelledby="boundary-heading">
		<div class="sec-head">
			<p class="eyebrow">No inflated claims</p>
			<h2 id="boundary-heading">What verification confirms — and what it does not</h2>
			<p class="sec-sub">
				Trust breaks when platforms over-promise. We keep the boundary unmistakable on every badge
				and campaign page.
			</p>
		</div>

		<div class="boundary-grid">
			<article class="boundary-card good">
				<p class="b-tag">✓ What ChipIn checks</p>
				<ul>
					{#each CONFIRMS as item (item)}
						<li>{item}</li>
					{/each}
				</ul>
			</article>

			<article class="boundary-card warn">
				<p class="b-tag">! What a badge never promises</p>
				<ul>
					{#each DOES_NOT as item (item)}
						<li>{item}</li>
					{/each}
				</ul>
			</article>
		</div>
	</section>

	<!-- 5. Community Accountability Signals -->
	<section class="band-dark on-dark section" aria-labelledby="signals-heading">
		<div class="shell signals-layout">
			<div class="signals-copy">
				<p class="eyebrow-gold">Beyond the badge</p>
				<h2 id="signals-heading">Community accountability signals you can see in real time</h2>
				<p>
					Identity is only the starting point. On every active campaign page, ChipIn surfaces
					observable accountability signals so donors can judge real momentum and transparency
					without ChipIn ever claiming to audit bank accounts.
				</p>
				<ul class="signal-notes">
					<li>
						<strong>Host-confirmed gifts:</strong> The progress bar moves only after the host checks their
						own Bahamian bank statement and confirms funds arrived.
					</li>
					<li>
						<strong>Campaign updates:</strong> Active hosts post plain-language progress updates and milestones
						right on the campaign page.
					</li>
					<li>
						<strong>Verified co-hosts:</strong> Churches, families, and teams can invite verified co-hosts
						to help manage and confirm gifts transparently.
					</li>
				</ul>
			</div>

			<div class="signals-demo">
				<p class="demo-label">How badges appear on a fundraiser</p>
				<AccountabilityStrip
					confirmedGifts={18}
					updateCount={4}
					verifiedCohosts={2}
					bankMatched={true}
				/>
			</div>
		</div>
	</section>

	<!-- 6. Report / Contact CTA -->
	<section class="shell section">
		<div class="cta-banner">
			<div>
				<h2>See something off, or ready to verify?</h2>
				<p>
					Every campaign page has a built-in report flow that pauses suspicious listings for review,
					and you can always reach our Nassau team directly.
				</p>
			</div>
			<div class="cta-btns">
				<a class="btn-primary" href={resolve('start')}>Start a ChipIn</a>
				<a class="btn-secondary" href={resolve('contact')}>Contact our safety team</a>
			</div>
		</div>
	</section>
</main>

<SiteFooter />

<style>
	.trust-page {
		background: var(--paper);
	}

	/* ---- Hero ---- */
	.trust-hero {
		padding: clamp(40px, 6vw, 72px) 0 clamp(34px, 5vw, 56px);
		border-bottom: 1px solid var(--line);
		background:
			radial-gradient(55% 70% at 50% 0%, rgb(5 163 155 / 13%), transparent 65%),
			radial-gradient(45% 60% at 85% 20%, rgb(242 176 30 / 10%), transparent 60%), var(--paper);
	}

	.hero-inner {
		display: grid;
		justify-items: center;
		gap: var(--space-4);
		max-width: 760px;
		margin-inline: auto;
		text-align: center;
	}

	.eyebrow {
		margin: 0;
		color: var(--aqua-deep);
		font-size: var(--text-xs);
		font-weight: 800;
		letter-spacing: 0.08em;
		text-transform: uppercase;
	}

	.trust-hero .eyebrow {
		display: inline-flex;
		align-items: center;
		padding: 5px 14px;
		border: 1px solid rgb(5 163 155 / 30%);
		border-radius: var(--radius-full);
		background: var(--aqua-tint);
	}

	.trust-hero h1 {
		margin: 0;
		font-size: clamp(1.95rem, 4.3vw, 2.9rem);
		line-height: 1.07;
		letter-spacing: -0.02em;
	}

	.hero-lede {
		margin: 0;
		max-width: 60ch;
		color: var(--ink-60);
		font-size: var(--text-base);
		line-height: 1.62;
	}

	.hero-actions,
	.cta-btns {
		display: flex;
		flex-wrap: wrap;
		gap: 12px;
	}

	.hero-actions {
		justify-content: center;
	}

	.btn-primary,
	.btn-secondary {
		display: inline-flex;
		min-height: 48px;
		align-items: center;
		justify-content: center;
		padding: 0 22px;
		border-radius: var(--radius-full);
		font-size: var(--text-sm);
		font-weight: 800;
		text-decoration: none;
		transition:
			background-color var(--dur-fast) var(--ease),
			border-color var(--dur-fast) var(--ease);
	}

	.btn-primary {
		background: var(--aqua-deep);
		color: white;
	}

	.btn-primary:hover {
		background: var(--aqua-press);
	}

	.btn-secondary {
		border: 1px solid var(--border-strong);
		background: var(--surface);
		color: var(--ink);
	}

	.btn-secondary:hover {
		border-color: var(--aqua-deep);
		background: var(--aqua-tint);
		color: var(--aqua-deep);
	}

	/* ---- Section Headings ---- */
	.sec-head {
		display: grid;
		gap: 8px;
		max-width: 64ch;
		margin-bottom: var(--space-6);
	}

	.sec-head h2 {
		margin: 0;
		font-size: clamp(1.45rem, 3vw, 2.05rem);
		line-height: 1.14;
	}

	.sec-sub {
		margin: 0;
		color: var(--ink-60);
		font-size: var(--text-base);
		line-height: 1.55;
	}

	/* ---- Tiers ---- */
	.tier-grid {
		display: grid;
		gap: var(--space-5);
	}

	@media (min-width: 820px) {
		.tier-grid {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}

	.tier-card {
		display: grid;
		align-content: start;
		gap: var(--space-4);
		padding: clamp(22px, 3.5vw, 32px);
		border: 1px solid var(--line);
		border-top: 4px solid var(--gold);
		border-radius: var(--radius-lg);
		background: var(--surface);
		box-shadow: var(--shadow-sm);
	}

	.tier-card.org-card {
		border-top-color: var(--aqua-deep);
	}

	.tier-top {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 10px;
	}

	.tier-audience {
		color: var(--ink-60);
		font-size: var(--text-xs);
		font-weight: 700;
	}

	.tier-card h3 {
		margin: 0;
		font-size: var(--text-xl);
	}

	.tier-card p {
		margin: 0;
		color: var(--ink-60);
		font-size: var(--text-sm);
		line-height: 1.55;
	}

	.check-list {
		display: grid;
		gap: 8px;
		margin: 0;
		padding: 0;
		list-style: none;
		font-size: var(--text-sm);
		line-height: 1.45;
	}

	.check-list li {
		display: flex;
		gap: 9px;
	}

	.check-list li::before {
		content: '✓';
		color: var(--aqua-deep);
		font-weight: 900;
		flex: none;
	}

	/* ---- 4 Steps ---- */
	.band-tint {
		border-block: 1px solid var(--line);
		background: var(--paper-2);
	}

	.steps-grid {
		display: grid;
		gap: var(--space-4);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	@media (min-width: 720px) {
		.steps-grid {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}

	@media (min-width: 1040px) {
		.steps-grid {
			grid-template-columns: repeat(4, minmax(0, 1fr));
		}
	}

	.step-card {
		display: grid;
		align-content: start;
		gap: 10px;
		padding: var(--space-5);
		border: 1px solid var(--line);
		border-radius: var(--radius-lg);
		background: var(--surface);
	}

	.step-num {
		display: inline-grid;
		width: 34px;
		height: 34px;
		place-items: center;
		border-radius: 50%;
		background: var(--aqua-tint);
		color: var(--aqua-deep);
		font-size: var(--text-xs);
		font-weight: 900;
	}

	.step-card h3 {
		margin: 0;
		font-size: var(--text-base);
		line-height: 1.25;
	}

	.step-card p {
		margin: 0;
		color: var(--ink-60);
		font-size: var(--text-sm);
		line-height: 1.55;
	}

	/* ---- Boundary Grid ---- */
	.boundary-grid {
		display: grid;
		gap: var(--space-5);
	}

	@media (min-width: 820px) {
		.boundary-grid {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}

	.boundary-card {
		display: grid;
		align-content: start;
		gap: var(--space-3);
		padding: var(--space-5);
		border-radius: var(--radius-lg);
		border: 1px solid var(--line);
	}

	.boundary-card.good {
		background: linear-gradient(180deg, #f3fbfa, var(--surface));
		border-color: rgb(0 171 201 / 28%);
	}

	.boundary-card.warn {
		background: var(--gold-tint);
		border-color: rgb(245 183 0 / 45%);
	}

	.b-tag {
		margin: 0;
		font-size: var(--text-xs);
		font-weight: 800;
		letter-spacing: 0.06em;
		text-transform: uppercase;
		color: var(--ink);
	}

	.boundary-card.good .b-tag {
		color: var(--aqua-deep);
	}

	.boundary-card.warn .b-tag {
		color: #6b4700;
	}

	.boundary-card ul {
		display: grid;
		gap: 10px;
		margin: 0;
		padding-left: 1.2em;
		font-size: var(--text-sm);
		line-height: 1.55;
		color: var(--ink);
	}

	/* ---- Accountability Signals Dark Band ---- */
	.signals-layout {
		display: grid;
		gap: var(--space-6);
		align-items: center;
	}

	@media (min-width: 920px) {
		.signals-layout {
			grid-template-columns: minmax(0, 1.15fr) minmax(0, 0.95fr);
		}
	}

	.signals-copy {
		display: grid;
		gap: var(--space-3);
	}

	.eyebrow-gold {
		margin: 0;
		color: var(--gold);
		font-size: var(--text-xs);
		font-weight: 800;
		letter-spacing: 0.08em;
		text-transform: uppercase;
	}

	.signals-copy h2 {
		margin: 0;
		color: var(--paper);
		font-size: clamp(1.45rem, 3vw, 2rem);
		line-height: 1.15;
	}

	.signals-copy p {
		margin: 0;
		color: var(--on-ink-soft);
		font-size: var(--text-sm);
		line-height: 1.6;
	}

	.signal-notes {
		display: grid;
		gap: 10px;
		margin: var(--space-2) 0 0;
		padding-left: 1.2em;
		color: var(--on-ink-soft);
		font-size: var(--text-sm);
		line-height: 1.5;
	}

	.signal-notes strong {
		color: var(--paper);
	}

	.signals-demo {
		display: grid;
		gap: 10px;
		color: var(--ink);
	}

	.demo-label {
		margin: 0;
		color: var(--on-ink-soft);
		font-size: var(--text-xs);
		font-weight: 700;
		text-transform: uppercase;
		letter-spacing: 0.06em;
	}

	/* ---- Bottom CTA ---- */
	.cta-banner {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-5);
		padding: clamp(22px, 4vw, 34px);
		border: 1px solid var(--line);
		border-radius: var(--radius-lg);
		background: var(--surface);
		box-shadow: var(--shadow-sm);
	}

	.cta-banner h2 {
		margin: 0 0 6px;
		font-size: clamp(1.25rem, 2.5vw, 1.6rem);
	}

	.cta-banner p {
		margin: 0;
		max-width: 52ch;
		color: var(--ink-60);
		font-size: var(--text-sm);
		line-height: 1.55;
	}
</style>
