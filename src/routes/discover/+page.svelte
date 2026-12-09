<script lang="ts">
	import { browser } from '$app/environment';
	import { resolve } from '$app/paths';
	import Button from '$lib/components/Button.svelte';
	import CampaignCard from '$lib/components/CampaignCard.svelte';
	import FilterPills from '$lib/components/FilterPills.svelte';
	import SiteFooter from '$lib/components/SiteFooter.svelte';
	import SiteHeader from '$lib/components/SiteHeader.svelte';
	import { page } from '$app/state';
	import {
		CAMPAIGN_ISLANDS,
		campaignIsland,
		listSessionCampaigns,
		type CampaignIsland,
		type PrototypeCampaign
	} from '$lib/prototype/campaigns';
	import { dataMode, loadListedCampaigns, type CardCampaign } from '$lib/data';
	import { PROTOTYPE_PHOTO_DISCLOSURE } from '$lib/prototype/photos';
	import { campaignAttestedCents, loadReports } from '$lib/prototype/reports';

	/**
	 * The grid is the catalogue, not a second copy of it. This page used to
	 * declare three cards of its own, which meant the same fictional fundraiser
	 * had one title and one total here and another set on the home page — and a
	 * card that only this page knew about would still be advertised in the
	 * footer's island column.
	 */
	const live = dataMode === 'live';

	type Card = {
		slug: string;
		title: string;
		category: string;
		location: string;
		image: string;
		imageAlt: string;
		received: number;
		goal: number;
		href: string | undefined;
		island: string;
		hostName: string;
		hostAvatar: string;
		hostKind: 'person' | 'organisation';
		hostVerified: boolean;
		endsAt: string | undefined;
	};

	function toCard(entry: CardCampaign): Card {
		return {
			slug: entry.slug,
			title: entry.title,
			category: entry.category,
			location: entry.location,
			image: entry.coverImage,
			imageAlt: entry.coverAlt,
			// Already in currency units — `catalogueCards` is where cents are divided,
			// shared with the home grid so the two cannot disagree.
			received: entry.received,
			goal: entry.goal,
			// Only Rainbow resolves to a route; the rest are preview cards, so they
			// deliberately get no link rather than a link to nowhere.
			href: entry.hasPage ? resolve('/c/[slug]', { slug: entry.slug }) : undefined,
			island: campaignIsland(entry),
			hostName: entry.hostName,
			hostAvatar: entry.hostAvatar ?? '',
			hostKind: entry.hostKind ?? 'person',
			hostVerified: entry.hostVerified === true,
			endsAt: entry.endsAt
		};
	}

	/** Live: approved campaigns from the database. Prototype: the demo catalogue. */
	let featured = $state<Card[]>([]);
	let loaded = $state(false);
	let loadError = $state(false);

	$effect(() => {
		if (!browser) return;
		loadListedCampaigns()
			.then((list) => (featured = list.map(toCard)))
			.catch(() => (loadError = true))
			.finally(() => (loaded = true));
	});

	const causeParam = $derived(page.url.searchParams.get('cause') ?? '');
	const categoryNames = $derived([...new Set(featured.map((c) => c.category))].sort());
	const categoryOptions = $derived([
		{ value: 'All', label: 'All campaigns', count: featured.length },
		...[
			...categoryNames,
			...(causeParam && !categoryNames.includes(causeParam) ? [causeParam] : [])
		].map((category) => ({
			value: category,
			label: category,
			count: featured.filter((c) => c.category === category).length
		}))
	]);

	/**
	 * ?cause=Medical opens the grid on one cause, and ?q= narrows it to a search.
	 * The menu's cause tiles and search box link here.
	 */
	// Follows the link it was opened with, and the pills can still change it.
	let activeCategory = $derived(causeParam || 'All');

	const query = $derived((page.url.searchParams.get('q') ?? '').trim());
	function matchesQuery(c: Card): boolean {
		if (!query) return true;
		const needle = query.toLowerCase();
		return [c.title, c.hostName, c.location, c.category].some((field) =>
			field.toLowerCase().includes(needle)
		);
	}

	/**
	 * ?island=np narrows the grid to one island. The menu's "Causes near you"
	 * chips link here; an unknown value is ignored rather than showing nothing.
	 */
	const islandParam = $derived(page.url.searchParams.get('island') ?? '');
	const island = $derived(islandParam in CAMPAIGN_ISLANDS ? (islandParam as CampaignIsland) : null);

	const filtered = $derived(
		featured.filter(
			(c) =>
				(activeCategory === 'All' || c.category === activeCategory) &&
				(island === null || c.island === island) &&
				matchesQuery(c)
		)
	);

	let mine = $state<Array<PrototypeCampaign & { received: number; goal: number; href: string }>>(
		[]
	);

	$effect(() => {
		if (!browser || live) return;
		mine = listSessionCampaigns().map((campaign) => {
			const reports = loadReports(campaign.slug);
			const received = campaignAttestedCents(reports) / 100;
			return {
				...campaign,
				received,
				goal: campaign.goalCents / 100,
				// Must go through resolve(): a bare `/c/<slug>` ignores paths.base and
				// 404s on any subpath-hosted deploy.
				href: resolve('/c/[slug]', { slug: campaign.slug })
			};
		});
	});
</script>

<svelte:head>
	<title>Discover campaigns | ChipIn</title>
	<meta
		name="description"
		content="Browse ChipIn fundraisers — a familiar campaign discovery experience for Bahamian giving."
	/>
</svelte:head>

<SiteHeader />

<main>
	<section class="page-head">
		<div class="shell">
			<p class="eyebrow">Discover</p>
			<h1>Find a reason to chip in</h1>
			<p class="lede">
				Browse open campaigns like you would on a familiar fundraising site — then send money
				directly to the host.
			</p>
			<div class="actions">
				<Button href={resolve('/start')}>Start a campaign</Button>
				<Button variant="secondary" href="#featured">See featured</Button>
			</div>
			<!--
				Above the cards on purpose. Every card below carries a photograph, and
				the disclosure is what stops a picture of a preschool being read as
				evidence for the fundraiser printed under it.
			-->
			{#if live}
				<p class="disclosure">
					Cover photos may be illustrative. ChipIn reviews every campaign and its bank details
					before it appears here, but a host-marked total is the host's record, not a bank
					confirmation.
				</p>
			{:else}
				<p class="disclosure">{PROTOTYPE_PHOTO_DISCLOSURE}</p>
			{/if}
		</div>
	</section>

	{#if mine.length > 0}
		<section class="shell section section-tight" aria-labelledby="mine-heading">
			<div class="section-head">
				<div>
					<p class="eyebrow">In this browser</p>
					<h2 id="mine-heading">Your prototype campaigns</h2>
				</div>
				<p>Saved only on this device session until we add real accounts.</p>
			</div>
			<div class="card-grid">
				{#each mine as campaign (campaign.slug)}
					<CampaignCard
						title={campaign.title}
						category={campaign.category}
						location={campaign.location}
						image={campaign.coverImage}
						imageAlt={campaign.coverAlt}
						received={campaign.received}
						goal={campaign.goal}
						href={campaign.href}
						hostName={campaign.hostName}
						hostKind={campaign.hostKind}
					/>
				{/each}
			</div>
		</section>
	{/if}

	<section class="shell section" id="featured" aria-labelledby="featured-heading">
		<div class="section-head">
			<div>
				<p class="eyebrow">{live ? 'Open now' : 'Featured'}</p>
				<h2 id="featured-heading">Campaigns to explore</h2>
			</div>
			{#if !live}
				<p>Rainbow is the full interactive demo. The rest preview the discovery layout.</p>
			{/if}
		</div>

		<div class="filter-row">
			<FilterPills
				options={categoryOptions}
				value={activeCategory}
				label="Filter campaigns by category"
				onchange={(next) => (activeCategory = next)}
			/>
			<p class="showing" role="status">
				Showing {filtered.length} of {featured.length}
				{#if query}
					for “{query}” ·
					<a href={resolve('/discover')}>Clear search</a>
				{/if}
				{#if island}
					in {CAMPAIGN_ISLANDS[island]} ·
					<a href={resolve('/discover')}>All islands</a>
				{/if}
			</p>
		</div>

		{#if !loaded}
			<p class="showing" role="status">Loading campaigns…</p>
		{:else if loadError}
			<div class="empty">
				<p>Could not load campaigns. Check your connection and reload.</p>
			</div>
		{:else if featured.length === 0}
			<div class="empty">
				<p>No campaigns are open yet. Be the first to start one.</p>
			</div>
		{:else if filtered.length === 0}
			<div class="empty">
				<p>
					{query
						? `Nothing matches “${query}” yet.`
						: `No campaigns here yet${island ? ` in ${CAMPAIGN_ISLANDS[island]}` : ''}.`}
					{#if query}<a href={resolve('/discover')}>See every campaign</a>{/if}
					{#if island}<a href={resolve('/discover')}>See every island</a>{/if}
				</p>
			</div>
		{:else}
			<div class="card-grid">
				{#each filtered as campaign (campaign.slug)}
					<CampaignCard {...campaign} />
				{/each}
			</div>
		{/if}
	</section>
</main>

<SiteFooter />

<style>
	.page-head {
		border-bottom: 1px solid var(--line);
		background: var(--paper-2);
		padding-block: var(--space-8) var(--space-7);
	}

	h1 {
		max-width: 16ch;
		margin: 0 0 var(--space-4);
		font-size: var(--text-4xl);
	}

	.lede {
		max-width: 52ch;
		margin: 0;
		color: var(--ink-60);
		font-size: var(--text-lg);
	}

	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-3);
		margin-top: var(--space-6);
	}

	.disclosure {
		max-width: 78ch;
		margin-top: var(--space-6);
		padding-top: var(--space-4);
		border-top: 1px solid var(--line);
	}

	.filter-row {
		display: grid;
		gap: var(--space-3);
		margin-bottom: var(--space-6);
	}

	.showing {
		margin: 0;
		color: var(--ink-60);
		font-size: var(--text-sm);
		font-variant-numeric: tabular-nums;
	}

	.empty {
		padding: var(--space-7) var(--space-6);
		border: 1px dashed var(--border);
		border-radius: var(--radius-md);
		text-align: center;
	}

	.empty p {
		margin: 0;
		color: var(--ink-60);
	}

	@media (min-width: 720px) {
		.filter-row {
			grid-template-columns: minmax(0, 1fr) auto;
			align-items: center;
		}

		.showing {
			justify-self: end;
		}
	}
</style>
