<script lang="ts">
	/**
	 * A campaign page. On a phone the order is the order of a donor's questions:
	 * what is this, who is asking, how far along is it, why can I trust it — and
	 * only then the full story, updates and notes. On desktop the donation card
	 * stays sticky beside the story as you scroll.
	 */
	import { browser } from '$app/env';
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import AccountabilityStrip from '#lib/components/AccountabilityStrip.svelte';
	import Avatar from '#lib/components/Avatar.svelte';
	import CampaignGallery from '#lib/components/CampaignGallery.svelte';
	import CampaignMoneyCard from '#lib/components/CampaignMoneyCard.svelte';
	import MilestoneBanner from '#lib/components/MilestoneBanner.svelte';
	import OrganizerTrustCard from '#lib/components/OrganizerTrustCard.svelte';
	import ReportCampaign from '#lib/components/ReportCampaign.svelte';
	import ShareButtons from '#lib/components/ShareButtons.svelte';
	import SiteFooter from '#lib/components/SiteFooter.svelte';
	import SiteHeader from '#lib/components/SiteHeader.svelte';
	import StatusChip from '#lib/components/StatusChip.svelte';
	import StickyChipInBar from '#lib/components/StickyChipInBar.svelte';
	import SupportWall from '#lib/components/SupportWall.svelte';
	import UpdateFeed from '#lib/components/UpdateFeed.svelte';
	import RecentGifts from '#lib/components/RecentGifts.svelte';
	import { categoryLabel } from '#lib/categories.ts';
	import { deadlineLabel, endDateText, timeAgo } from '#lib/deadline.ts';
	import VerifiedBadge from '#lib/components/VerifiedBadge.svelte';
	import { coverBand, formatGoal } from '#lib/prototype/campaigns.ts';
	import {
		dataMode,
		hostProfileId,
		loadCampaign,
		loadCampaignTeamPages,
		loadPublicCohosts,
		loadRecentGifts,
		recordCampaignSignal,
		type CampaignView,
		type PublicGift,
		type TeamMember,
		type TeamPage
	} from '#lib/data/index.ts';
	import StatusImageButton from '#lib/components/StatusImageButton.svelte';
	import TeamPagesList from '#lib/components/TeamPagesList.svelte';
	import { absoluteUrl, reminderMessage, whatsappHref } from '#lib/share.ts';

	const live = dataMode === 'live';

	let campaign = $state<CampaignView | null>(null);
	let loaded = $state(false);
	let receivedCents = $state(0);
	/** Null when the backend keeps the report count private (live mode). */
	let supporters = $state<number | null>(0);
	let recent = $state<PublicGift[]>([]);
	let cohosts = $state<TeamMember[]>([]);
	let teamPages = $state<TeamPage[]>([]);

	/** The latest confirmed gifts, as the gift line and the list draw them. */
	const gifts = $derived(
		recent.map((g) => ({
			name: g.name,
			amount: g.amountCents / 100,
			when: timeAgo(g.at),
			confirmed: true
		}))
	);
	const deadline = $derived(deadlineLabel(campaign?.endsAt));
	const galleryPhotos = $derived.by(() => {
		if (!campaign) return [];
		const list = [{ src: coverBand(campaign), alt: campaign.coverAlt || campaign.title }];
		for (const [i, src] of (campaign.galleryImages ?? []).entries()) {
			if (src && src !== list[0].src) {
				list.push({ src, alt: `${campaign.title} photo ${i + 2}` });
			}
		}
		return list;
	});
	const supporterInitials = $derived.by(() => {
		const letters = gifts
			.map((g) => g.name.trim())
			.filter((n) => n && n.toLowerCase() !== 'anonymous')
			.map((n) => n[0].toUpperCase());
		return letters.length > 0 ? letters.slice(0, 3) : ['N', 'C', 'B'];
	});
	const storySummary = $derived.by(() => {
		if (!campaign) return '';
		const firstSentence = campaign.story.trim().split(/(?<=[.!?])\s+/)[0] ?? '';
		if (firstSentence.length >= 24 && firstSentence.length <= 145) return firstSentence;
		return campaign.title;
	});
	let storyExpanded = $state(false);
	const isLongStory = $derived(Boolean(campaign && campaign.story.length > 420));
	const displayedStory = $derived.by(() => {
		if (!campaign) return '';
		if (!isLongStory || storyExpanded) return campaign.story;
		return campaign.story.slice(0, 420).trimEnd() + '…';
	});
	const pageUrl = $derived(
		campaign && browser
			? absoluteUrl(resolve('/c/[slug]', { slug: campaign.slug }), window.location.origin)
			: ''
	);

	const slug = $derived(page.params.slug ?? '');
	const profileId = $derived(campaign ? hostProfileId(campaign) : '');

	function trackShare() {
		if (campaign) recordCampaignSignal(campaign.slug, 'share');
	}

	$effect(() => {
		if (!browser) return;
		const wanted = slug;
		loaded = false;
		recent = [];
		cohosts = [];
		teamPages = [];
		loadRecentGifts(wanted).then((list) => {
			if (wanted === slug) recent = list;
		});
		loadPublicCohosts(wanted).then((list) => {
			if (wanted === slug) cohosts = list;
		});
		loadCampaignTeamPages(wanted).then((list) => {
			if (wanted === slug) teamPages = list;
		});
		loadCampaign(wanted)
			.then((found) => {
				if (wanted !== slug) return;
				campaign = found;
				receivedCents = found?.attestedCents ?? 0;
				supporters = found?.reportCount ?? null;
				if (found) recordCampaignSignal(found.slug, 'view');
			})
			.catch(() => {
				campaign = null;
			})
			.finally(() => {
				loaded = true;
			});
	});
</script>

<svelte:head>
	<title>{campaign?.title ?? 'Campaign'} | ChipIn</title>
	<meta
		name="description"
		content={campaign
			? `${campaign.title} — ${formatGoal(receivedCents)} raised of ${formatGoal(campaign.goalCents)} goal. Send directly from your Bahamian bank with 0% platform fees.`
			: 'Direct Bahamian community fundraising on ChipIn — supporters send straight from their bank to the host with 0% platform fees.'}
	/>
	{#if campaign}
		<meta property="og:type" content="website" />
		<meta property="og:site_name" content="ChipIn" />
		<meta property="og:title" content={`${campaign.title} | ChipIn`} />
		<meta
			property="og:description"
			content={`${formatGoal(receivedCents)} raised of ${formatGoal(campaign.goalCents)} goal · Organised by ${campaign.hostName} in ${campaign.location}. 0% platform fee.`}
		/>
		<meta property="og:image" content={coverBand(campaign)} />
		<meta name="twitter:card" content="summary_large_image" />
		<meta name="twitter:title" content={`${campaign.title} | ChipIn`} />
		<meta
			name="twitter:description"
			content={`${formatGoal(receivedCents)} raised of ${formatGoal(campaign.goalCents)} goal · 0% platform fee on ChipIn.`}
		/>
		<meta name="twitter:image" content={coverBand(campaign)} />
	{/if}
</svelte:head>

{#if !live}
	<div class="prototype-banner">
		<strong>Your campaign page</strong>
		<span>
			Saved in this browser on this device. Links work in any tab here, but not on another phone.
		</span>
	</div>
{:else if campaign && campaign.status !== 'active' && campaign.status !== 'goal_met'}
	<div class="prototype-banner">
		<strong>Not taking contributions</strong>
		<span>Do not send money to this campaign until this notice is gone.</span>
	</div>
{/if}

<SiteHeader />

<main class="campaign-page">
	<div class="shell">
		{#if !loaded}
			<div class="loading-shell" role="status">
				<div class="skel-bar"></div>
				<div class="skel-cover"></div>
				<p class="loading-text">Loading fundraiser…</p>
			</div>
		{:else if !campaign}
			<section class="missing-card">
				<p class="eyebrow">ChipIn</p>
				<h1>Campaign not found</h1>
				{#if live}
					<p>Check the link you were sent, or browse open Bahamian fundraisers.</p>

					<a class="pill-primary" href={resolve('discover')}>Browse fundraisers</a>
				{:else}
					<p>This prototype draft may live in another browser or device.</p>
					<div class="missing-actions">
						<a class="pill-primary" href={resolve('start')}>Start a ChipIn</a>
						<a class="pill-secondary" href={resolve('discover')}>Browse fundraisers</a>
					</div>
				{/if}
			</section>
		{:else}
			<nav class="crumb" aria-label="Breadcrumb">
				<a href={resolve('discover')}>
					<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M12.5 5 7.5 10l5 5"></path></svg>
					All fundraisers
				</a>
				<span aria-hidden="true">/</span>
				<span>{categoryLabel(campaign.category)}</span>
			</nav>

			<header class="campaign-header">
				<div class="header-badges">
					<StatusChip label={categoryLabel(campaign.category)} tone="active" />
					<span class="fee-pill">0% platform fee</span>
					<span class="loc-tag">{campaign.location}</span>
				</div>
				<h1>{campaign.title}</h1>
			</header>

			<section class="campaign-grid">
				<div class="main-col">
					<CampaignGallery
						photos={galleryPhotos}
						title={campaign.title}
						{storySummary}
						hostName={campaign.hostName}
						{supporters}
						{supporterInitials}
						shareUrl={resolve('/c/[slug]', { slug: campaign.slug })}
						shareMessage={`${campaign.title}: chip in here`}
						onshare={trackShare}
					/>

					<div class="host-strip">
						<div class="host-identity">
							<Avatar
								name={campaign.hostName}
								src={campaign.hostAvatar}
								kind={campaign.hostKind ?? 'person'}
								verified={campaign.hostVerified}
								size={52}
								surface="var(--surface)"
							/>
							<div class="host-text">
								<p class="host-line">
									Organised by
									{#if profileId}
										<a class="host-name" href={resolve('/h/[id]', { id: profileId })}>
											{campaign.hostName}
										</a>
									{:else}
										<strong>{campaign.hostName}</strong>
									{/if}
									{#if cohosts.length}
										<span class="with">
											with {cohosts
												.map((c) => c.displayName)
												.join(', ')
												.replace(/, ([^,]*)$/, ' and $1')}
										</span>
									{/if}
								</p>
								<p class="host-sub">{campaign.location} · Direct bank transfer</p>
							</div>
						</div>

						<div class="host-badges">
							{#if cohosts.length}
								<span class="cohost-faces" aria-hidden="true">
									{#each cohosts.slice(0, 4) as c, i (i)}
										<span class="face">
											<Avatar
												name={c.displayName}
												src={c.avatarUrl}
												kind={c.kind}
												size={30}
												surface="var(--surface)"
											/>
										</span>
									{/each}
								</span>
							{/if}
							{#if campaign.hostVerified}
								<VerifiedBadge
									size="sm"
									kind={campaign.hostVerifiedKind ?? 'person'}
									bankMatched={campaign.hostBankMatched}
								/>
							{/if}
						</div>
					</div>

					<AccountabilityStrip
						confirmedGifts={supporters ?? (recent.length > 0 ? recent.length : null)}
						verifiedCohosts={cohosts.filter((c) => !c.isOwner && c.verified).length}
						bankMatched={campaign.hostBankMatched === true}
					/>
				</div>

				<aside class="side-col" aria-label="Fundraiser progress and actions">
					<CampaignMoneyCard
						received={receivedCents / 100}
						goal={campaign.goalCents / 100}
						{supporters}
						deadlineLabel={deadline
							? `${deadline}${deadline !== 'Ended' && campaign.endsAt ? ` · ${endDateText(campaign.endsAt)}` : ''}`
							: ''}
						deadlineEnded={deadline === 'Ended'}
						{gifts}
						showGifts={!live || campaign.status === 'active'}
						chipInHref={resolve('/c/[slug]/chip-in', { slug: campaign.slug })}
						shareUrl={resolve('/c/[slug]', { slug: campaign.slug })}
						shareMessage={`${campaign.title}: chip in here`}
						onshare={trackShare}
					>
						{#snippet extras()}
							{#if live && campaign && campaign.status === 'active'}
								<div class="extras">
									<!-- eslint-disable svelte/no-navigation-without-resolve -- external WhatsApp link -->
									<a
										class="extra-link"
										href={whatsappHref('', reminderMessage(campaign.title, pageUrl, deadline))}
										target="_blank"
										rel="noopener noreferrer"
									>
										Remind me later on WhatsApp
									</a>
									<!-- eslint-enable svelte/no-navigation-without-resolve -->
									<StatusImageButton
										variant="link"
										label="Post it to your WhatsApp Status"
										fileName={`chipin-${campaign.slug}.png`}
										input={() => ({
											title: campaign!.title,
											hostName: campaign!.hostName,
											coverImage: campaign!.coverImage,
											raisedCents: receivedCents,
											goalCents: campaign!.goalCents,
											deadline,
											link: pageUrl
										})}
									/>
								</div>
							{/if}
						{/snippet}
					</CampaignMoneyCard>

					<section class="confidence-card" aria-labelledby="confidence-heading">
						<p class="eyebrow">Direct Bahamian giving</p>
						<h2 id="confidence-heading">Why you can give with confidence</h2>
						<ul>
							{#if campaign.hostVerified}
								<li>
									<svg viewBox="0 0 16 16" aria-hidden="true"
										><path d="m3.5 8.5 3 3 6-6.5"></path></svg
									>

									<span>
										<strong>ID checked.</strong>
										ChipIn verified who this host is.
									</span>
								</li>
							{/if}
							<li>
								<svg viewBox="0 0 16 16" aria-hidden="true"
									><path d="m3.5 8.5 3 3 6-6.5"></path></svg
								>

								<span>
									<strong>Reviewed before going live.</strong> A real person at ChipIn checks each campaign
									and bank account.
								</span>
							</li>
							<li>
								<svg viewBox="0 0 16 16" aria-hidden="true"
									><path d="m3.5 8.5 3 3 6-6.5"></path></svg
								>

								<span>
									<strong>Every dollar confirmed.</strong> The total only moves once the host confirms
									money arrived.
								</span>
							</li>
							<li>
								<svg viewBox="0 0 16 16" aria-hidden="true"
									><path d="m3.5 8.5 3 3 6-6.5"></path></svg
								>

								<span>
									<strong>ChipIn never holds funds.</strong> You transfer straight to the host’s bank
									— 0% platform fee.
								</span>
							</li>
						</ul>
					</section>

					<div class="aside-links">
						<a class="host-link" href={resolve('/c/[slug]/host', { slug: campaign.slug })}>
							Host tools →
						</a>
						{#if live && campaign.status !== 'withdrawn' && campaign.status !== 'closed'}
							<ReportCampaign slug={campaign.slug} />
						{/if}
					</div>
				</aside>

				<div class="story-col">
					<MilestoneBanner received={receivedCents / 100} goal={campaign.goalCents / 100} />

					<article class="story-card" id="story">
						<header class="story-head">
							<div>
								<p class="eyebrow">Their story</p>
								<h2>About this fundraiser</h2>
							</div>
							<span class="story-meta">
								{categoryLabel(campaign.category)} · {campaign.location}
							</span>
						</header>

						<div class="story-body" class:brief={campaign.story.trim().length < 180}>
							<p class="story-text">{displayedStory}</p>
							{#if isLongStory}
								<button
									type="button"
									class="read-more-btn"
									aria-expanded={storyExpanded}
									onclick={() => (storyExpanded = !storyExpanded)}
								>
									{storyExpanded ? 'Show less' : 'Read full story'}
								</button>
							{/if}
						</div>

						<div class="story-footer">
							<div class="story-cta-bar">
								<a
									class="story-chipin-btn"
									href={resolve('/c/[slug]/chip-in', { slug: campaign.slug })}
								>
									Chip in now
								</a>
								<div class="story-share-inline">
									<ShareButtons
										layout="inline"
										url={resolve('/c/[slug]', { slug: campaign.slug })}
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
					</article>

					<OrganizerTrustCard
						hostName={campaign.hostName}
						hostAvatar={campaign.hostAvatar ?? ''}
						hostKind={campaign.hostKind ?? 'person'}
						hostVerified={campaign.hostVerified === true}
						hostVerifiedKind={campaign.hostVerifiedKind ?? 'person'}
						bankMatched={campaign.hostBankMatched === true}
						location={campaign.location}
						profileHref={profileId ? resolve('/h/[id]', { id: profileId }) : ''}
						cohostNames={cohosts.map((c) => c.displayName)}
					/>

					<UpdateFeed campaignSlug={campaign.slug} campaignId={live ? campaign.id : undefined} />

					{#if live && (campaign.allowTeamPages || teamPages.length > 0)}
						<TeamPagesList
							pages={teamPages}
							campaignSlug={campaign.slug}
							open={campaign.status === 'active' && campaign.allowTeamPages === true}
						/>
					{/if}

					{#if gifts.length > 0}
						<div id="recent-gifts">
							<RecentGifts
								{gifts}
								note="Only gifts the host has confirmed appear here. Each donor chooses whether to show their name."
							/>
						</div>
					{/if}

					<SupportWall
						campaignSlug={campaign.slug}
						campaignId={live ? campaign.id : undefined}
						hostName={campaign.hostName}
						hostAvatar={campaign.hostAvatar}
						hostKind={campaign.hostKind}
					/>
				</div>
			</section>

			<StickyChipInBar
				href={resolve('/c/[slug]/chip-in', { slug: campaign.slug })}
				receivedLabel={`${formatGoal(receivedCents)} of ${formatGoal(campaign.goalCents)}`}
			/>
		{/if}
	</div>
</main>

<SiteFooter stickyBarClearance={loaded && Boolean(campaign)} />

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
		padding-block: clamp(20px, 3vw, 32px) clamp(48px, 6vw, 80px);
	}

	@media (max-width: 760px) {
		.campaign-page {
			padding-bottom: calc(clamp(48px, 6vw, 80px) + 4.5rem + env(safe-area-inset-bottom));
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
		margin: 0;
		max-width: 24ch;
		font-size: clamp(1.8rem, 4vw, 2.75rem);
		line-height: 1.08;
		letter-spacing: -0.02em;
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

	/* ---- Organizer Strip ---- */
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

	.host-text {
		min-width: 0;
	}

	.host-line {
		margin: 0;
		color: var(--ink-60);
		font-size: var(--text-sm);
		line-height: 1.4;
	}

	.host-line strong,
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

	.host-badges {
		display: flex;
		align-items: center;
		gap: var(--space-2);
	}

	.cohost-faces {
		display: inline-flex;
		align-items: center;
	}

	.cohost-faces .face + .face {
		margin-left: -8px;
	}

	/* ---- Money Card Extras ---- */
	.extras {
		display: grid;
		gap: var(--space-2);
		padding-top: var(--space-3);
		border-top: 1px solid var(--line);
	}

	.extra-link {
		color: var(--aqua-deep);
		font-size: var(--text-xs);
		font-weight: 700;
		text-decoration: none;
	}

	.extra-link:hover {
		text-decoration: underline;
	}

	/* ---- Confidence Trust Card ---- */
	.confidence-card {
		padding: clamp(18px, 2.5vw, 24px);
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

	.confidence-card h2 {
		margin: 0 0 var(--space-4);
		font-size: var(--text-lg);
	}

	.confidence-card ul {
		display: grid;
		gap: var(--space-3);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.confidence-card li {
		display: flex;
		align-items: flex-start;
		gap: 10px;
		color: var(--ink-60);
		font-size: var(--text-xs);
		line-height: 1.5;
	}

	.confidence-card li strong {
		color: var(--ink);
	}

	.confidence-card svg {
		width: 16px;
		height: 16px;
		flex: none;
		margin-top: 2px;
		padding: 2px;
		border-radius: 50%;
		background: var(--aqua-tint);
		fill: none;
		stroke: var(--aqua-deep);
		stroke-linecap: round;
		stroke-linejoin: round;
		stroke-width: 2.5;
	}

	.aside-links {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3);
		padding-inline: 4px;
	}

	.host-link {
		color: var(--aqua-deep);
		font-size: var(--text-sm);
		font-weight: 700;
		text-decoration: none;
	}

	.host-link:hover {
		text-decoration: underline;
	}

	/* ---- Story Card ---- */
	.story-card {
		padding: clamp(22px, 3.5vw, 34px);
		border: 1px solid var(--line);
		border-radius: var(--radius-lg);
		background: var(--surface);
	}

	.story-card h2 {
		margin: 0 0 var(--space-4);
		font-size: clamp(1.3rem, 2.4vw, 1.65rem);
	}

	.story-head {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-start;
		justify-content: space-between;
		gap: 8px 14px;
		margin-bottom: var(--space-4);
	}

	.story-meta {
		padding: 5px 11px;
		border: 1px solid var(--line);
		border-radius: var(--radius-full);
		background: var(--paper);
		color: var(--ink-60);
		font-size: var(--text-xs);
		font-weight: 600;
	}

	.story-body.brief {
		padding: 16px 20px;
		border-left: 3px solid var(--aqua);
		border-radius: 0 var(--radius-md) var(--radius-md) 0;
		background: var(--paper);
	}

	.read-more-btn {
		margin-top: 12px;
		padding: 6px 14px;
		border: 1px solid var(--line);
		border-radius: var(--radius-full);
		background: var(--paper);
		color: var(--aqua-deep);
		font: inherit;
		font-size: var(--text-xs);
		font-weight: 700;
		cursor: pointer;
	}

	.read-more-btn:hover {
		border-color: var(--aqua);
		background: var(--aqua-tint);
	}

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

	.story-text {
		margin: 0;
		color: var(--ink);
		font-size: var(--text-base);
		line-height: 1.72;
		white-space: pre-line;
	}

	/* ---- Missing & Loading ---- */
	.loading-shell {
		display: grid;
		gap: var(--space-4);
		padding-block: var(--space-6);
	}

	.skel-bar {
		height: 36px;
		max-width: 480px;
		border-radius: var(--radius-md);
		background: var(--paper-2);
	}

	.skel-cover {
		aspect-ratio: 16 / 9;
		max-height: 360px;
		border-radius: var(--radius-lg);
		background: var(--paper-2);
	}

	.loading-text {
		margin: 0;
		color: var(--ink-60);
		font-size: var(--text-sm);
	}

	.missing-card {
		display: grid;
		justify-items: center;
		gap: var(--space-3);
		max-width: 560px;
		margin: var(--space-8) auto;
		padding: clamp(28px, 5vw, 48px);
		border: 1px solid var(--line);
		border-radius: var(--radius-lg);
		background: var(--surface);
		text-align: center;
	}

	.missing-card h1 {
		margin: 0;
		font-size: clamp(1.5rem, 3vw, 2rem);
	}

	.missing-card p {
		margin: 0;
		color: var(--ink-60);
	}

	.missing-actions {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: var(--space-3);
		margin-top: var(--space-2);
	}

	.pill-primary,
	.pill-secondary {
		display: inline-flex;
		min-height: 48px;
		align-items: center;
		justify-content: center;
		padding: 0 22px;
		border-radius: var(--radius-full);
		font-weight: 700;
		font-size: var(--text-sm);
		text-decoration: none;
	}

	.pill-primary {
		background: var(--aqua-deep);
		color: white;
	}

	.pill-secondary {
		border: 1.5px solid var(--border-strong);
		background: var(--paper);
		color: var(--ink);
	}
</style>
