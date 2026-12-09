<script lang="ts">
	/**
	 * A campaign page. On a phone the order is the order of a donor's questions:
	 * what is this, who is asking, how far along is it, why can I trust it — and
	 * only then the full story, updates and notes. The money card used to sit
	 * below the whole story, thousands of pixels down. On desktop it stays beside
	 * the story as you scroll.
	 */
	import { browser } from '$app/environment';
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import Avatar from '$lib/components/Avatar.svelte';
	import Button from '$lib/components/Button.svelte';
	import ProgressCoinBar from '$lib/components/ProgressCoinBar.svelte';
	import ReportCampaign from '$lib/components/ReportCampaign.svelte';
	import ShareButtons from '$lib/components/ShareButtons.svelte';
	import SiteFooter from '$lib/components/SiteFooter.svelte';
	import SiteHeader from '$lib/components/SiteHeader.svelte';
	import StatusChip from '$lib/components/StatusChip.svelte';
	import StickyChipInBar from '$lib/components/StickyChipInBar.svelte';
	import SupportWall from '$lib/components/SupportWall.svelte';
	import UpdateFeed from '$lib/components/UpdateFeed.svelte';
	import LatestGift from '$lib/components/LatestGift.svelte';
	import RecentGifts from '$lib/components/RecentGifts.svelte';
	import { deadlineLabel, endDateText, timeAgo } from '$lib/deadline';
	import VerifiedBadge from '$lib/components/VerifiedBadge.svelte';
	import { COVER_PRESETS, coverBand, formatGoal } from '$lib/prototype/campaigns';
	import { PHOTO_BAND, PROTOTYPE_PHOTO_DISCLOSURE } from '$lib/prototype/photos';
	import {
		dataMode,
		hostProfileId,
		loadCampaign,
		loadCampaignTeamPages,
		loadPublicCohosts,
		loadRecentGifts,
		type CampaignView,
		type PublicGift,
		type TeamMember,
		type TeamPage
	} from '$lib/data';
	import StatusImageButton from '$lib/components/StatusImageButton.svelte';
	import TeamPagesList from '$lib/components/TeamPagesList.svelte';
	import { absoluteUrl, reminderMessage, whatsappHref } from '$lib/share';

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
	const pageUrl = $derived(
		campaign && browser
			? absoluteUrl(resolve('/c/[slug]', { slug: campaign.slug }), window.location.origin)
			: ''
	);

	/** Stock photography needs its disclosure; a host's own photo does not. */
	const stockCover = $derived(!live || COVER_PRESETS.some((p) => p.image === campaign?.coverImage));

	const slug = $derived(page.params.slug ?? '');
	const percent = $derived(
		campaign?.goalCents ? Math.min(100, Math.round((receivedCents / campaign.goalCents) * 100)) : 0
	);
	const profileId = $derived(campaign ? hostProfileId(campaign) : '');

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
		content="A ChipIn campaign page prototype. Shareable like a familiar fundraiser, with transfers outside ChipIn."
	/>
</svelte:head>

{#if !live}
	<div class="prototype-banner">
		<strong>Your campaign page</strong>
		<span
			>Saved in this browser on this device. Links work in any tab here, but not on another phone.</span
		>
	</div>
{:else if campaign && campaign.status !== 'active' && campaign.status !== 'goal_met'}
	<div class="prototype-banner">
		<strong>Not taking contributions</strong>
		<span>Do not send money to this campaign until this notice is gone.</span>
	</div>
{/if}

<SiteHeader />

<main class="shell">
	{#if !loaded}
		<p class="lede">Loading…</p>
	{:else if !campaign}
		<section class="missing">
			<h1>Campaign not found</h1>
			{#if live}
				<p>Check the link you were sent.</p>
				<Button href={resolve('/discover')}>Browse campaigns</Button>
			{:else}
				<p>This prototype page may be from another device or browser.</p>
				<Button href={resolve('/start')}>Start a campaign</Button>
			{/if}
		</section>
	{:else}
		<figure class="cover">
			<img
				src={coverBand(campaign)}
				alt={campaign.coverAlt}
				width={PHOTO_BAND.width}
				height={PHOTO_BAND.height}
			/>
			{#if !live}
				<figcaption>{PROTOTYPE_PHOTO_DISCLOSURE}</figcaption>
			{:else if stockCover}
				<figcaption>Illustrative photo. It is not a picture of this campaign.</figcaption>
			{/if}
		</figure>

		<section class="hero">
			<header class="intro">
				<div class="meta">
					<StatusChip label={campaign.category} tone="active" />
					<span>{campaign.location}</span>
				</div>
				<h1>{campaign.title}</h1>
				<div class="host-byline">
					<Avatar
						name={campaign.hostName}
						src={campaign.hostAvatar}
						kind={campaign.hostKind ?? 'person'}
						verified={campaign.hostVerified}
						size={52}
					/>
					<p>
						Hosted by
						{#if profileId}
							<a class="host-name" href={resolve('/h/[id]', { id: profileId })}
								>{campaign.hostName}</a
							>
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
						<br />
						<span>{campaign.location}</span>
					</p>
					{#if cohosts.length}
						<span class="cohost-faces" aria-hidden="true">
							{#each cohosts.slice(0, 4) as c (c.displayName)}
								<span class="face"
									><Avatar name={c.displayName} src={c.avatarUrl} kind={c.kind} size={32} /></span
								>
							{/each}
						</span>
					{/if}
					{#if campaign.hostVerified}
						<VerifiedBadge size="sm" />
					{/if}
				</div>
			</header>

			<aside class="side">
				<div class="card accent money-card">
					<div class="amount-row">
						<div>
							<p class="amount tabular">{formatGoal(receivedCents)}</p>
							<p class="amount-label">
								of {formatGoal(campaign.goalCents)} goal · confirmed by the host
							</p>
						</div>
						<p class="pct tabular">{percent}%</p>
					</div>
					<ProgressCoinBar
						received={receivedCents / 100}
						goal={campaign.goalCents / 100}
						showLabel={false}
					/>
					{#if supporters !== null || deadline}
						<p class="gifts">
							{#if supporters !== null}{supporters}
								{supporters === 1 ? 'gift' : 'gifts'} so far{/if}
							{#if supporters !== null && deadline}<span aria-hidden="true"> · </span>{/if}
							{#if deadline}
								<span class="deadline" class:ended={deadline === 'Ended'}>
									<svg viewBox="0 0 24 24" aria-hidden="true"
										><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></svg
									>
									{deadline}{deadline !== 'Ended' && campaign.endsAt
										? ` · ends ${endDateText(campaign.endsAt)}`
										: ''}
								</span>
							{/if}
						</p>
					{/if}
					{#if live && campaign.status === 'active'}
						<LatestGift {gifts} />
					{/if}
					<Button full href={resolve('/c/[slug]/chip-in', { slug: campaign.slug })}>
						Chip in now
					</Button>
					<div class="share">
						<ShareButtons
							url={resolve('/c/[slug]', { slug: campaign.slug })}
							message={`${campaign.title}: chip in here`}
						/>
					</div>
					{#if live && campaign.status === 'active'}
						<div class="extras">
							<!-- eslint-disable svelte/no-navigation-without-resolve -- external WhatsApp link -->
							<a
								class="extra-link"
								href={whatsappHref('', reminderMessage(campaign.title, pageUrl, deadline))}
								target="_blank"
								rel="noopener noreferrer">Remind me later on WhatsApp</a
							>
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
				</div>

				<section class="confidence" aria-labelledby="confidence-heading">
					<h2 id="confidence-heading">Why you can give with confidence</h2>
					<ul>
						{#if campaign.hostVerified}
							<li><strong>ID checked.</strong> ChipIn checked who this host is.</li>
						{/if}
						<li>
							<strong>Reviewed before it went live.</strong> A person at ChipIn checked this campaign
							and its bank details.
						</li>
						<li>
							<strong>Every dollar confirmed.</strong> The total moves only when the host confirms money
							arrived.
						</li>
						<li><strong>ChipIn never holds it.</strong> You send straight to the host’s bank.</li>
					</ul>
				</section>

				<div class="aside-links">
					<a class="host-link" href={resolve('/c/[slug]/host', { slug: campaign.slug })}
						>Host tools</a
					>
					{#if live && campaign.status !== 'withdrawn' && campaign.status !== 'closed'}
						<ReportCampaign slug={campaign.slug} />
					{/if}
				</div>
			</aside>

			<div class="body">
				<article class="story">
					<h2>Their story</h2>
					<p>{campaign.story}</p>
				</article>
				<UpdateFeed campaignSlug={campaign.slug} campaignId={live ? campaign.id : undefined} />
				{#if live && (campaign.allowTeamPages || teamPages.length > 0)}
					<TeamPagesList
						pages={teamPages}
						campaignSlug={campaign.slug}
						open={campaign.status === 'active' && campaign.allowTeamPages === true}
					/>
				{/if}
				{#if gifts.length > 0}
					<RecentGifts
						{gifts}
						note="Only gifts the host has confirmed appear here. Each donor chooses whether to show their name."
					/>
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

	main {
		padding-block: var(--space-6) var(--space-9);
	}

	@media (max-width: 760px) {
		main {
			padding-bottom: calc(var(--space-9) + 4rem + env(safe-area-inset-bottom));
		}
	}

	.cover {
		margin: 0;
	}

	.cover img {
		display: block;
		width: 100%;
		/* The band crop's own ratio. It was 16/7 against a 1400x665 file, which
		   quietly shaved 8% off the scene for no reason. */
		/* height: auto, or the height attribute wins over aspect-ratio and a
		   phone gets a 665px-tall strip of the photograph. */
		height: auto;
		aspect-ratio: 16 / 10;
		border-radius: var(--radius-lg);
		object-fit: cover;
	}

	@media (min-width: 720px) {
		.cover img {
			aspect-ratio: 1400 / 665;
		}
	}

	.cover figcaption {
		margin-top: var(--space-2);
		color: var(--ink-60);
		font-size: var(--text-xs);
		line-height: 1.45;
	}

	.hero {
		display: grid;
		grid-template-areas: 'intro' 'side' 'body';
		/* minmax(0, 1fr), not auto: the rotating gift line is one unbroken row
		   and an auto track would widen past the phone to fit it. */
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-6);
		margin-top: var(--space-6);
	}

	.intro {
		grid-area: intro;
	}

	.side {
		display: grid;
		min-width: 0;
		grid-template-columns: minmax(0, 1fr);
		grid-area: side;
		align-content: start;
		gap: var(--space-4);
	}

	.body {
		grid-area: body;
		min-width: 0;
	}

	/* A chip and a place name, not an eyebrow: it keeps the sentence-case
	   treatment the chip needs rather than the uppercase eyebrow type. */
	.meta {
		display: flex;
		align-items: center;
		gap: var(--space-3);
		color: var(--ink-60);
		font-size: var(--text-sm);
		font-weight: 600;
	}

	h1 {
		margin: var(--space-4) 0;
	}

	.host-byline {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-3) 14px;
	}

	.host-byline p {
		margin: 0;
		font-size: var(--text-sm);
	}

	.host-byline span {
		color: var(--ink-60);
	}

	.host-name {
		color: var(--ink);
		font-weight: 700;
		text-decoration: underline;
		text-decoration-color: var(--line);
		text-decoration-thickness: 2px;
	}

	.host-name:hover {
		color: var(--aqua-deep);
		text-decoration-color: var(--gold);
	}

	.money-card {
		padding: var(--space-5);
		border-radius: var(--radius-lg);
	}

	.amount-row {
		display: flex;
		align-items: end;
		justify-content: space-between;
		gap: var(--space-3);
	}

	.amount {
		margin: 0;
		font-family: var(--font-display);
		font-size: var(--text-3xl);
		font-weight: 700;
		line-height: 1;
	}

	.amount-label {
		margin: var(--space-2) 0 0;
		color: var(--ink-60);
		font-size: var(--text-sm);
	}

	.pct {
		margin: 0;
		color: var(--aqua-deep);
		font-family: var(--font-display);
		font-size: var(--text-xl);
		font-weight: 700;
	}

	.with {
		color: var(--ink-60);
	}

	.cohost-faces {
		display: inline-flex;
		padding-left: 8px;
	}

	.cohost-faces .face {
		display: inline-flex;
		margin-left: -8px;
		border-radius: 50%;
		box-shadow: 0 0 0 2px var(--paper);
	}

	.extras {
		display: grid;
		justify-items: center;
		gap: 0;
		margin-top: var(--space-1);
		padding-top: var(--space-2);
		border-top: 1px dashed var(--line);
	}

	.extra-link {
		display: inline-flex;
		min-height: var(--control-md);
		align-items: center;
		color: var(--aqua-deep);
		font-size: var(--text-sm);
		font-weight: 700;
		text-decoration: none;
	}

	.extra-link:hover {
		color: var(--ink);
		text-decoration: underline;
		text-decoration-color: var(--gold);
		text-decoration-thickness: 2px;
	}

	.extras :global(.status) {
		justify-items: center;
	}

	.deadline {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		color: var(--ink);
		font-weight: 600;
	}

	.deadline.ended {
		color: var(--status-dispute);
	}

	.deadline svg {
		width: 15px;
		height: 15px;
		fill: none;
		stroke: currentColor;
		stroke-linecap: round;
		stroke-width: 2;
	}

	.gifts {
		margin: 0 0 var(--space-4);
		color: var(--ink-60);
		font-size: var(--text-sm);
	}

	.share {
		margin-top: var(--space-3);
	}

	.confidence {
		padding: var(--space-5);
		border-radius: var(--radius-lg);
		color: var(--paper);
		background: var(--ink);
	}

	.confidence h2 {
		margin: 0 0 var(--space-3);
		font-size: var(--text-lg);
	}

	.confidence ul {
		display: grid;
		gap: var(--space-3);
		margin: 0;
		padding: 0;
		list-style: none;
		color: var(--on-ink-soft);
		font-size: var(--text-sm);
		line-height: 1.5;
	}

	.confidence strong {
		color: var(--gold);
	}

	.aside-links {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2) var(--space-4);
		padding-inline: var(--space-1);
	}

	.host-link {
		color: var(--ink-60);
		font-size: var(--text-xs);
		font-weight: 600;
	}

	.host-link:hover {
		color: var(--aqua-deep);
	}

	.story h2 {
		margin-bottom: var(--space-3);
	}

	.story p {
		max-width: 62ch;
		color: #24403e;
		font-size: var(--text-md);
		line-height: 1.65;
		white-space: pre-line;
	}

	.missing {
		max-width: 40rem;
		padding: var(--space-8) 0;
	}

	.lede {
		color: var(--ink-60);
	}

	/* Desktop: the money and the trust stay beside the story as you read. */
	@media (min-width: 1000px) {
		.hero {
			grid-template-areas: 'intro side' 'body side';
			grid-template-columns: minmax(0, 1.5fr) minmax(320px, 0.8fr);
			grid-template-rows: auto 1fr;
			column-gap: var(--space-7);
		}

		.side {
			position: sticky;
			align-self: start;
			top: calc(var(--nav-height-condensed) + var(--space-4));
		}
	}
</style>
