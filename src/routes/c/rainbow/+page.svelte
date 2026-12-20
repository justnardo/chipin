<script lang="ts">
	import { browser } from '$app/env';
	import { resolve } from '$app/paths';
	import AccountabilityStrip from '#lib/components/AccountabilityStrip.svelte';
	import Avatar from '#lib/components/Avatar.svelte';
	import BrandMark from '#lib/components/BrandMark.svelte';
	import CampaignGallery from '#lib/components/CampaignGallery.svelte';
	import CampaignMoneyCard from '#lib/components/CampaignMoneyCard.svelte';
	import MilestoneBanner from '#lib/components/MilestoneBanner.svelte';
	import OrganizerTrustCard from '#lib/components/OrganizerTrustCard.svelte';
	import RecentGifts from '#lib/components/RecentGifts.svelte';
	import ReviewLabel from '#lib/components/ReviewLabel.svelte';
	import SiteHeader from '#lib/components/SiteHeader.svelte';
	import SiteFooter from '#lib/components/SiteFooter.svelte';
	import StatusChip from '#lib/components/StatusChip.svelte';
	import StickyChipInBar from '#lib/components/StickyChipInBar.svelte';
	import ShareButtons from '#lib/components/ShareButtons.svelte';
	import SupportWall from '#lib/components/SupportWall.svelte';
	import UpdateFeed from '#lib/components/UpdateFeed.svelte';
	import VerifiedBadge from '#lib/components/VerifiedBadge.svelte';
	import { recordCampaignSignal } from '#lib/data/index.ts';
	import { photoAlt, photoSrc } from '#lib/prototype/photos.ts';

	function trackShare() {
		recordCampaignSignal('rainbow', 'share');
	}

	$effect(() => {
		if (browser) recordCampaignSignal('rainbow', 'view');
	});

	const campaign = {
		title: 'Reopen the Rainbow Community Centre',
		host: 'Rainbow Community Centre',
		location: 'Nassau, The Bahamas',
		received: 5240,
		goal: 8000,
		supporters: 47,
		daysLeft: 18
	};

	const galleryPhotos = [
		{ src: photoSrc('friends', 'wide'), alt: photoAlt('friends') },
		{ src: photoSrc('gathering', 'wide'), alt: photoAlt('gathering') },
		{ src: photoSrc('reading', 'wide'), alt: photoAlt('reading') }
	];

	const recentChips = [
		{ name: 'Keisha M.', amount: 100, when: '2 hours ago', confirmed: false },
		{ name: 'Anonymous', amount: 50, when: 'Yesterday', confirmed: true },
		{ name: 'Marcus T.', amount: 200, when: 'Yesterday', confirmed: true },
		{ name: 'The Rolle family', amount: 75, when: '2 days ago', confirmed: true },
		{ name: 'Anonymous', amount: 25, when: '3 days ago', confirmed: true }
	];

	const budgetItems = [
		{ item: 'Replacement tables and chairs', amount: '$3,200', share: 40 },
		{ item: 'Electrical inspection and repairs', amount: '$2,300', share: 29 },
		{ item: 'Programme supplies and secure storage', amount: '$2,500', share: 31 }
	];
</script>

<svelte:head>
	<title>{campaign.title} | ChipIn</title>
	<meta
		name="description"
		content="Help the Rainbow Community Centre in Nassau reopen — direct Bahamian bank transfers with 0% platform fees."
	/>
	<meta property="og:type" content="website" />
	<meta property="og:site_name" content="ChipIn" />
	<meta property="og:title" content={`${campaign.title} | ChipIn`} />
	<meta
		property="og:description"
		content="BSD $5,240 raised of $8,000 goal · Direct Bahamian bank transfers with 0% platform fees."
	/>
	<meta property="og:image" content={photoSrc('friends', 'wide')} />
	<meta name="twitter:card" content="summary_large_image" />
	<meta name="twitter:title" content={`${campaign.title} | ChipIn`} />
	<meta
		name="twitter:description"
		content="BSD $5,240 raised of $8,000 goal · Direct Bahamian bank transfers with 0% platform fees."
	/>
	<meta name="twitter:image" content={photoSrc('friends', 'wide')} />
</svelte:head>

<div class="prototype-banner">
	<strong>Example fundraiser</strong>
	<span>Interactive walkthrough of a live ChipIn page — no real money is sent.</span>
</div>

<SiteHeader
	links={[
		{ label: 'How it works', href: '#how-it-works' },
		{ label: 'Trust & safety', href: '#trust' }
	]}
/>

<main class="campaign-page">
	<div class="shell">
		<nav class="crumb" aria-label="Breadcrumb">
			<a href={resolve('discover')}>
				<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M12.5 5 7.5 10l5 5"></path></svg>
				All fundraisers
			</a>
			<span aria-hidden="true">/</span>
			<span>Community</span>
		</nav>

		<header class="campaign-header">
			<div class="header-badges">
				<StatusChip label="Active campaign" tone="active" />
				<span class="fee-pill">0% platform fee</span>
				<span class="loc-tag">{campaign.location}</span>
			</div>
			<h1 id="campaign-title">{campaign.title}</h1>
			<p class="standfirst">
				Help a neighbourhood meeting place replace storm-damaged equipment and welcome its youth
				programme back through the doors.
			</p>
		</header>

		<section class="campaign-grid" aria-labelledby="campaign-title">
			<div class="main-col">
				<CampaignGallery
					photos={galleryPhotos}
					title={campaign.title}
					storySummary="Rainbow's fund replaces storm-damaged tables, wiring, and youth supplies so the neighbourhood can gather again."
					hostName={campaign.host}
					supporters={campaign.supporters}
					supporterInitials={['K', 'M', 'R']}
					shareUrl={resolve('/c/[slug]', { slug: 'rainbow' })}
					shareMessage={`${campaign.title}: chip in here`}
					onshare={trackShare}
				/>

				<div class="host-strip">
					<div class="host-identity">
						<Avatar
							name={campaign.host}
							kind="organisation"
							verified
							size={52}
							surface="var(--surface)"
						/>
						<div class="host-text">
							<p class="host-line">
								Organised by
								<a class="host-name" href={resolve('/h/[id]', { id: 'rainbow-community-centre' })}>
									{campaign.host}
								</a>
							</p>
							<p class="host-sub">{campaign.location} · Verified local organisation</p>
						</div>
					</div>
					<VerifiedBadge size="sm" kind="organisation" bankMatched />
				</div>

				<AccountabilityStrip
					confirmedGifts={campaign.supporters}
					updateCount={2}
					verifiedCohosts={2}
					bankMatched
				/>
			</div>

			<aside class="side-col" aria-label="Campaign progress and trust checks">
				<CampaignMoneyCard
					received={campaign.received}
					goal={campaign.goal}
					supporters={campaign.supporters}
					deadlineLabel={`${campaign.daysLeft} days left`}
					gifts={recentChips}
					chipInHref={resolve('/c/[slug]/chip-in', { slug: 'rainbow' })}
					shareUrl={resolve('/c/[slug]', { slug: 'rainbow' })}
					shareMessage={`${campaign.title}: chip in here`}
					onshare={trackShare}
				>
					{#snippet extras()}
						<a class="host-proto" href={resolve('/c/[slug]/host', { slug: 'rainbow' })}>
							Open host tools (prototype) →
						</a>
					{/snippet}
				</CampaignMoneyCard>

				<section class="trust-card" id="trust" aria-labelledby="trust-heading">
					<p class="eyebrow">Checked by ChipIn</p>
					<h2 id="trust-heading">What we reviewed</h2>
					<div class="review-list">
						<ReviewLabel label="Host identity reviewed" date="July 28, 2026" />
						<ReviewLabel label="Organization authority reviewed" date="July 28, 2026" />
						<ReviewLabel label="Receiving-account relationship reviewed" date="July 28, 2026" />
					</div>
					<p class="trust-limit">
						These checks confirm who is behind the page and where funds land. ChipIn does not hold
						money and cannot reverse an external bank transfer.
					</p>
					<div class="trust-links">
						<a class="trust-link" href={resolve('trust')}>How verification works →</a>
						<a class="trust-link" href="#report">Report a concern about this page</a>
					</div>
				</section>

				<section class="words-card" aria-labelledby="words-heading">
					<p class="eyebrow">Words matter</p>
					<h2 id="words-heading">Not “donate to ChipIn”</h2>
					<p>
						You chip in for the campaign. The host receives the transfer. ChipIn keeps the shared
						page and honest record without ever taking custody of the money.
					</p>
				</section>
			</aside>

			<article class="story-col">
				<MilestoneBanner received={campaign.received} goal={campaign.goal} />

				<section class="surface-card" id="story" aria-labelledby="story-heading">
					<p class="eyebrow">Their story</p>
					<h2 id="story-heading">A room that keeps the neighbourhood moving</h2>
					<p class="story-p">
						For more than a decade, the Rainbow Community Centre has offered homework help, weekend
						workshops, and a safe place for young people to gather. After heavy rain damaged tables,
						storage, and electrical equipment, the centre needs the community's help to reopen.
					</p>
					<p class="story-p">
						Every contribution goes directly to the campaign host through a local Bahamian banking
						channel. ChipIn never collects, pools, or holds the money.
					</p>
					<div class="story-footer">
						<div class="story-cta-bar">
							<a class="story-chipin-btn" href={resolve('/c/[slug]/chip-in', { slug: 'rainbow' })}>
								Chip in now
							</a>
							<div class="story-share-inline">
								<ShareButtons
									layout="inline"
									url={resolve('/c/[slug]', { slug: 'rainbow' })}
									message={`${campaign.title}: chip in here`}
									onshare={trackShare}
								/>
							</div>
						</div>
						<p class="story-share-hint">
							Every share counts — passing this link to a family WhatsApp group is one of the
							fastest ways to help reach the goal.
						</p>
					</div>
				</section>

				<section class="surface-card" aria-labelledby="funds-heading">
					<p class="eyebrow">Use of funds</p>
					<h2 id="funds-heading">What the BSD $8,000 covers</h2>
					<ul class="budget-list">
						{#each budgetItems as row (row.item)}
							<li>
								<div class="budget-row">
									<span>{row.item}</span>
									<strong class="tabular">{row.amount}</strong>
								</div>
								<div class="budget-bar" aria-hidden="true">
									<span style:width="{row.share}%"></span>
								</div>
							</li>
						{/each}
					</ul>
				</section>

				<OrganizerTrustCard
					hostName={campaign.host}
					hostKind="organisation"
					hostVerified
					hostVerifiedKind="organisation"
					bankMatched
					location={campaign.location}
					profileHref={resolve('/h/[id]', { id: 'rainbow-community-centre' })}
				/>

				<UpdateFeed campaignSlug="rainbow" />

				<div id="recent-gifts">
					<RecentGifts
						gifts={recentChips}
						total={campaign.supporters}
						note="Names shown here are examples for the interactive demo. Donors can always choose to stay anonymous."
					/>
				</div>

				<SupportWall campaignSlug="rainbow" hostName={campaign.host} hostKind="organisation" />

				<section class="surface-card" id="how-it-works" aria-labelledby="process-heading">
					<p class="eyebrow">Direct local bank transfers</p>
					<h2 id="process-heading">Donate using your own Bahamian bank account.</h2>
					<p class="story-p">
						ChipIn <strong>never accesses, connects to, or touches your bank account</strong>. Every
						transfer happens directly in your own banking app.
					</p>
					<ol class="steps-list">
						<li>
							<span class="step-num tabular">01</span>
							<div>
								<strong>Send in your own bank app</strong>
								<p>
									Copy the host’s Bahamian bank details on ChipIn and transfer directly from your
									own account.
								</p>
							</div>
						</li>
						<li>
							<span class="step-num tabular">02</span>
							<div>
								<strong>Share proof of transfer</strong>
								<p>
									Upload your bank receipt or transfer screenshot so the host has your amount, date,
									and reference ready to match.
								</p>
							</div>
						</li>
						<li>
							<span class="step-num tabular">03</span>
							<div>
								<strong>Host verifies &amp; campaign updates</strong>
								<p>
									The host checks their own bank statement and confirms the deposit arrived — only
									then does the public total move.
								</p>
							</div>
						</li>
					</ol>
				</section>
			</article>
		</section>
	</div>

	<section class="shell closing-wrap">
		<div class="closing-cta band-dark on-dark" id="next-steps" aria-labelledby="next-heading">
			<div class="closing-copy">
				<BrandMark tone="onDark" />
				<p class="closing-eyebrow">Start your own</p>
				<h2 id="next-heading">Ready to put a fundraiser online?</h2>
				<p>
					Create a shareable, mobile-first Bahamian fundraiser in five minutes — with 0% platform
					fees and transfers straight to your bank.
				</p>
			</div>
			<div class="closing-actions">
				<a class="btn closing-gold" href={resolve('/c/[slug]/chip-in', { slug: 'rainbow' })}
					>Chip in to this one</a
				>

				<a class="btn closing-outline" href={resolve('start')}>Start your ChipIn</a>
			</div>
		</div>
	</section>

	<section class="shell report-wrap" id="report">
		<div class="report-card">
			<BrandMark compact />
			<p>
				ChipIn records donor reports and host confirmations. It never collects, holds, or transmits
				funds.
			</p>
			<a href="mailto:support@chipin242.com?subject=Campaign%20report">Report this campaign</a>
		</div>
	</section>
</main>

<StickyChipInBar
	href={resolve('/c/[slug]/chip-in', { slug: 'rainbow' })}
	receivedLabel={`BSD $${campaign.received.toLocaleString('en-BS')} of $${campaign.goal.toLocaleString('en-BS')}`}
/>

<SiteFooter stickyBarClearance />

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

	.campaign-page {
		background: var(--paper);
		padding-block: clamp(20px, 3vw, 32px) clamp(40px, 5vw, 64px);
	}

	@media (max-width: 760px) {
		.campaign-page {
			padding-bottom: calc(clamp(40px, 5vw, 64px) + 4.5rem + env(safe-area-inset-bottom));
		}
	}

	/* ---- Breadcrumb & Header ---- */
	.crumb {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px;
		margin-bottom: var(--space-4);
		color: var(--ink-60);
		font-size: var(--text-xs);
		font-weight: 600;
	}

	.crumb a {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		color: var(--aqua-deep);
		font-weight: 700;
		text-decoration: none;
	}

	.crumb a:hover {
		text-decoration: underline;
	}

	.crumb svg {
		width: 15px;
		height: 15px;
		fill: none;
		stroke: currentColor;
		stroke-linecap: round;
		stroke-linejoin: round;
		stroke-width: 2.2;
	}

	.campaign-header {
		margin-bottom: var(--space-5);
	}

	.header-badges {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 10px;
		margin-bottom: var(--space-3);
	}

	.fee-pill {
		padding: 4px 10px;
		border-radius: var(--radius-full);
		background: var(--gold-tint);
		color: #7c5200;
		font-size: var(--text-xs);
		font-weight: 800;
	}

	.loc-tag {
		color: var(--ink-60);
		font-size: var(--text-xs);
		font-weight: 700;
		letter-spacing: 0.04em;
		text-transform: uppercase;
	}

	.campaign-header h1 {
		margin: 0 0 var(--space-2);
		max-width: 24ch;
		font-size: clamp(1.85rem, 4vw, 2.85rem);
		line-height: 1.08;
		letter-spacing: -0.02em;
	}

	.standfirst {
		margin: 0;
		max-width: 64ch;
		color: var(--ink-60);
		font-size: clamp(1rem, 1.8vw, 1.125rem);
		line-height: 1.55;
	}

	/* ---- Layout Grid ---- */
	.campaign-grid {
		display: grid;
		grid-template-areas:
			'main'
			'side'
			'story';
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-6);
	}

	@media (min-width: 980px) {
		.campaign-grid {
			grid-template-areas:
				'main side'
				'story side';
			grid-template-columns: minmax(0, 1.4fr) minmax(340px, 0.88fr);
			align-items: start;
			gap: var(--space-6) var(--space-7);
		}
	}

	.main-col {
		grid-area: main;
		display: grid;
		gap: var(--space-4);
	}

	.side-col {
		grid-area: side;
		display: grid;
		min-width: 0;
		gap: var(--space-5);
	}

	@media (min-width: 980px) {
		.side-col {
			position: sticky;
			top: calc(var(--nav-height) + var(--space-4));
		}
	}

	.story-col {
		grid-area: story;
		display: grid;
		gap: var(--space-5);
		align-content: start;
	}

	/* ---- Host Strip ---- */
	.host-strip {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3);
		padding: var(--space-4) var(--space-5);
		border: 1px solid var(--line);
		border-radius: var(--radius-lg);
		background: var(--surface);
	}

	.host-identity {
		display: flex;
		align-items: center;
		gap: var(--space-3);
		min-width: 0;
	}

	.host-line {
		margin: 0;
		color: var(--ink-60);
		font-size: var(--text-sm);
	}

	.host-name {
		color: var(--ink);
		font-weight: 700;
		text-decoration: none;
	}

	.host-name:hover {
		color: var(--aqua-deep);
		text-decoration: underline;
	}

	.host-sub {
		margin: 2px 0 0;
		color: var(--ink-60);
		font-size: var(--text-xs);
		font-weight: 600;
	}

	/* ---- Host Prototype Link ---- */
	.host-proto {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		padding-top: var(--space-3);
		border-top: 1px solid var(--line);
		color: var(--aqua-deep);
		font-size: var(--text-xs);
		font-weight: 700;
		text-decoration: none;
	}

	.host-proto:hover {
		text-decoration: underline;
	}

	/* ---- Trust & Words Cards ---- */
	.trust-card,
	.words-card,
	.surface-card {
		padding: clamp(20px, 3vw, 30px);
		border: 1px solid var(--line);
		border-radius: var(--radius-lg);
		background: var(--surface);
	}

	.eyebrow {
		margin: 0 0 var(--space-1);
		color: var(--aqua-deep);
		font-size: var(--text-xs);
		font-weight: 800;
		letter-spacing: 0.08em;
		text-transform: uppercase;
	}

	.trust-card h2,
	.words-card h2,
	.surface-card h2 {
		margin: 0 0 var(--space-4);
		font-size: clamp(1.25rem, 2.3vw, 1.55rem);
	}

	.review-list {
		display: grid;
		gap: var(--space-2);
		margin-bottom: var(--space-4);
	}

	.trust-limit {
		margin: 0 0 var(--space-3);
		color: var(--ink-60);
		font-size: var(--text-xs);
		line-height: 1.55;
	}

	.trust-links {
		display: flex;
		flex-wrap: wrap;
		gap: 10px 16px;
	}

	.trust-link {
		color: var(--aqua-deep);
		font-size: var(--text-xs);
		font-weight: 700;
		text-decoration: none;
	}

	.trust-link:hover {
		text-decoration: underline;
	}

	.words-card {
		background: var(--gold-tint);
		border-color: rgb(242 176 30 / 35%);
	}

	.words-card p:last-child {
		margin: 0;
		color: #3d3522;
		font-size: var(--text-sm);
		line-height: 1.6;
	}

	/* ---- Story, Budget & Steps ---- */
	.story-footer {
		display: grid;
		gap: 12px;
		margin-top: var(--space-5);
		padding-top: var(--space-5);
		border-top: 1px solid var(--line);
	}

	.story-cta-bar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 10px;
	}

	.story-chipin-btn {
		display: inline-flex;
		min-height: 44px;
		flex: 0 0 auto;
		align-items: center;
		justify-content: center;
		padding: 0 26px;
		border-radius: var(--radius-full);
		background: var(--aqua-deep);
		color: #fff;
		font-family: var(--font-display);
		font-size: var(--text-base);
		font-weight: 800;
		text-decoration: none;
		box-shadow: 0 4px 12px rgb(3 109 103 / 20%);
		transition:
			background-color var(--dur-fast) var(--ease),
			transform var(--dur-fast) var(--ease);
	}

	.story-chipin-btn:hover {
		background: var(--aqua-press);
		transform: translateY(-1px);
	}

	.story-share-inline {
		flex: 1 1 260px;
		min-width: 0;
	}

	.story-share-hint {
		margin: 0;
		color: var(--ink-60);
		font-size: var(--text-xs);
		line-height: 1.5;
	}

	@media (max-width: 560px) {
		.story-chipin-btn {
			width: 100%;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.story-chipin-btn:hover {
			transform: none;
		}
	}

	.story-p {
		margin: 0 0 var(--space-4);
		color: var(--ink);
		font-size: var(--text-base);
		line-height: 1.72;
	}

	.story-p:last-child {
		margin-bottom: 0;
	}

	.budget-list {
		display: grid;
		gap: var(--space-4);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.budget-row {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: var(--space-3);
		margin-bottom: 6px;
		font-size: var(--text-sm);
	}

	.budget-row strong {
		color: var(--ink);
		font-weight: 800;
	}

	.budget-bar {
		height: 8px;
		border-radius: var(--radius-full);
		background: var(--paper-2);
		overflow: hidden;
	}

	.budget-bar span {
		display: block;
		height: 100%;
		border-radius: var(--radius-full);
		background: var(--aqua);
	}

	.steps-list {
		display: grid;
		gap: var(--space-4);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.steps-list li {
		display: flex;
		align-items: flex-start;
		gap: var(--space-3);
	}

	.step-num {
		display: grid;
		width: 34px;
		height: 34px;
		place-items: center;
		flex: none;
		border-radius: 50%;
		background: var(--aqua-tint);
		color: var(--aqua-deep);
		font-size: var(--text-xs);
		font-weight: 800;
	}

	.steps-list strong {
		display: block;
		margin-bottom: 2px;
		font-size: var(--text-sm);
		color: var(--ink);
	}

	.steps-list p {
		margin: 0;
		color: var(--ink-60);
		font-size: var(--text-sm);
		line-height: 1.5;
	}

	/* ---- Closing CTA & Report Strip ---- */
	.closing-wrap {
		padding-top: clamp(32px, 5vw, 52px);
	}

	.closing-cta {
		display: grid;
		gap: var(--space-5);
		padding: clamp(26px, 4vw, 42px);
		border-radius: var(--radius-lg);
		box-shadow: var(--shadow-md);
	}

	@media (min-width: 820px) {
		.closing-cta {
			grid-template-columns: minmax(0, 1.2fr) auto;
			align-items: center;
		}
	}

	.closing-eyebrow {
		margin: var(--space-4) 0 var(--space-2);
		color: var(--gold);
		font-size: var(--text-xs);
		font-weight: 800;
		letter-spacing: 0.08em;
		text-transform: uppercase;
	}

	.closing-copy h2 {
		margin: 0 0 var(--space-2);
		color: var(--paper);
		font-size: clamp(1.5rem, 3vw, 2.1rem);
	}

	.closing-copy p:last-child {
		margin: 0;
		max-width: 56ch;
		color: rgb(251 247 238 / 80%);
		font-size: var(--text-sm);
		line-height: 1.55;
	}

	.closing-actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-3);
	}

	.closing-gold,
	.closing-outline {
		display: inline-flex;
		min-height: 50px;
		align-items: center;
		justify-content: center;
		padding: 0 24px;
		border-radius: var(--radius-full);
		font-weight: 800;
		font-size: var(--text-sm);
		text-decoration: none;
		white-space: nowrap;
	}

	.closing-gold {
		background: var(--gold);
		color: var(--ink);
	}

	.closing-outline {
		border: 1.5px solid rgb(251 247 238 / 36%);
		background: transparent;
		color: var(--paper);
	}

	.closing-outline:hover {
		border-color: var(--paper);
	}

	.report-wrap {
		padding-top: var(--space-5);
	}

	.report-card {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3);
		padding: var(--space-4) var(--space-5);
		border: 1px solid var(--line);
		border-radius: var(--radius-lg);
		background: var(--surface);
	}

	.report-card p {
		margin: 0;
		color: var(--ink-60);
		font-size: var(--text-xs);
		flex: 1 1 260px;
	}

	.report-card a {
		color: var(--aqua-deep);
		font-size: var(--text-xs);
		font-weight: 700;
		text-decoration: none;
		white-space: nowrap;
	}

	.report-card a:hover {
		text-decoration: underline;
	}
</style>
