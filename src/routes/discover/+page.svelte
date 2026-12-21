<script lang="ts">
	import { untrack } from 'svelte';
	import { browser } from '$app/env';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import Avatar from '#lib/components/Avatar.svelte';
	import CampaignCard from '#lib/components/CampaignCard.svelte';
	import CategoryIcon from '#lib/components/CategoryIcon.svelte';
	import { CATEGORIES, categoryLabel } from '#lib/categories.ts';
	import ProgressCoinBar from '#lib/components/ProgressCoinBar.svelte';
	import SiteFooter from '#lib/components/SiteFooter.svelte';
	import SiteHeader from '#lib/components/SiteHeader.svelte';
	import StatusChip from '#lib/components/StatusChip.svelte';
	import { page } from '$app/state';
	import { deadlineLabel } from '#lib/deadline.ts';
	import {
		CAMPAIGN_ISLANDS,
		campaignIsland,
		listSessionCampaigns,
		type CampaignIsland,
		type PrototypeCampaign
	} from '#lib/prototype/campaigns.ts';
	import { dataMode, loadListedCampaigns, type CardCampaign } from '#lib/data/index.ts';
	import { hasExamples, withExamples } from '#lib/examples.ts';
	import ExampleNotice from '#lib/components/ExampleNotice.svelte';
	import { campaignAttestedCents, loadReports } from '#lib/prototype/reports.ts';

	/**
	 * The grid is the catalogue, not a second copy of it. Both the home page and
	 * this directory share `loadListedCampaigns()` so titles, totals, and islands
	 * never drift apart.
	 */
	const live = dataMode === 'live';

	const money = new Intl.NumberFormat('en-BS', {
		style: 'currency',
		currency: 'BSD',
		maximumFractionDigits: 0
	});

	type Card = {
		slug: string;
		title: string;
		story: string;
		category: string;
		location: string;
		image: string;
		imageAlt: string;
		received: number;
		goal: number;
		href: string | undefined;
		island: CampaignIsland;
		hostName: string;
		hostAvatar: string;
		hostKind: 'person' | 'organisation';
		hostVerified: boolean;
		hostVerifiedKind: 'person' | 'organisation';
		endsAt: string | undefined;
		example: boolean;
	};

	function toCard(entry: CardCampaign): Card {
		return {
			slug: entry.slug,
			title: entry.title,
			story: entry.story ?? '',
			category: entry.category,
			location: entry.location,
			image: entry.coverImage,
			imageAlt: entry.coverAlt,
			received: entry.received,
			goal: entry.goal,
			href:
				entry.hasPage && !entry.example ? resolve('/c/[slug]', { slug: entry.slug }) : undefined,
			island: campaignIsland(entry),
			hostName: entry.hostName,
			hostAvatar: entry.hostAvatar ?? '',
			hostKind: entry.hostKind ?? 'person',
			hostVerified: entry.hostVerified === true,
			hostVerifiedKind: entry.hostVerifiedKind ?? 'person',
			endsAt: entry.endsAt,
			example: entry.example === true
		};
	}

	/** Live: approved campaigns from the database. Prototype: the demo catalogue. */
	let featured = $state<Card[]>([]);
	let loaded = $state(false);
	let loadError = $state(false);

	$effect(() => {
		if (!browser) return;

		loadListedCampaigns()
			// Until there are enough real fundraisers, labelled examples fill the page.
			.then((list) => (featured = (live ? withExamples(list) : list).map(toCard)))
			.catch(() => (loadError = true))
			.finally(() => (loaded = true));
	});

	const causeParam = $derived(page.url.searchParams.get('cause') ?? '');
	const urlQuery = $derived((page.url.searchParams.get('q') ?? '').trim());
	const islandParam = $derived(page.url.searchParams.get('island') ?? '');
	const urlIsland = $derived<CampaignIsland | 'all'>(
		islandParam in CAMPAIGN_ISLANDS ? (islandParam as CampaignIsland) : 'all'
	);

	// Sync filter state from URL (drawer/footer links, back/forward) while keeping typing smooth.
	let activeCategory = $state('All');
	let activeIsland = $state<CampaignIsland | 'all'>('all');
	let searchInput = $state('');

	$effect(() => {
		const nextCat = causeParam || 'All';
		const nextIsl = urlIsland;
		const nextQ = urlQuery;
		activeCategory = nextCat;
		activeIsland = nextIsl;
		if (untrack(() => searchInput).trim() !== nextQ) {
			searchInput = nextQ;
		}
	});

	function syncUrl(nextCat: string, nextIsl: CampaignIsland | 'all', nextQ: string) {
		if (!browser) return;
		const parts: string[] = [];
		if (nextCat !== 'All') parts.push(`cause=${encodeURIComponent(nextCat)}`);
		if (nextIsl !== 'all') parts.push(`island=${encodeURIComponent(nextIsl)}`);
		const trimmed = nextQ.trim();
		if (trimmed) parts.push(`q=${encodeURIComponent(trimmed)}`);
		const base = resolve('discover');
		const target = parts.length > 0 ? `${base}?${parts.join('&')}` : base;
		const current = `${page.url.pathname}${page.url.search}`;
		if (target !== current) {
			void goto(target, { replace: true, reset: false });
		}
	}

	function selectCategory(next: string) {
		activeCategory = next;
		syncUrl(next, activeIsland, searchInput);
	}

	function selectIsland(next: CampaignIsland | 'all') {
		activeIsland = next;
		syncUrl(activeCategory, next, searchInput);
	}

	function onSearchInput(nextValue: string) {
		searchInput = nextValue;
		syncUrl(activeCategory, activeIsland, nextValue);
	}

	function clearSearch() {
		searchInput = '';
		syncUrl(activeCategory, activeIsland, '');
	}

	const query = $derived(searchInput.trim());

	const BROWSE_INITIAL = 12;
	let showAllCategories = $state(false);

	const categoryCounts = $derived.by(() => {
		const map: Record<string, number> = {};
		for (const item of featured) {
			map[item.category] = (map[item.category] ?? 0) + 1;
		}
		return map;
	});

	const browseCategories = $derived(
		CATEGORIES.filter(
			(c) => c.id !== 'Other' || (categoryCounts[c.id] ?? 0) > 0 || activeCategory === 'Other'
		)
	);

	const activeIndex = $derived(browseCategories.findIndex((c) => c.id === activeCategory));
	const visibleCategories = $derived(
		showAllCategories || activeIndex >= BROWSE_INITIAL
			? browseCategories
			: browseCategories.slice(0, BROWSE_INITIAL)
	);
	const hiddenCategoryCount = $derived(Math.max(0, browseCategories.length - BROWSE_INITIAL));

	const islandOptions = $derived.by(() => {
		const counts: Partial<Record<CampaignIsland, number>> = {};
		for (const item of featured) {
			counts[item.island] = (counts[item.island] ?? 0) + 1;
		}
		const keys = (Object.keys(CAMPAIGN_ISLANDS) as CampaignIsland[]).filter(
			(id) => (counts[id] ?? 0) > 0 || id === activeIsland
		);
		return [
			{ value: 'all', label: 'All islands', count: featured.length },
			...keys.map((id) => ({
				value: id,
				label: CAMPAIGN_ISLANDS[id],
				count: counts[id] ?? 0
			}))
		];
	});

	function matchesQuery(c: Card): boolean {
		if (!query) return true;
		const needle = query.toLowerCase();
		return [
			c.title,
			c.hostName,
			c.location,
			c.category,
			categoryLabel(c.category),
			CAMPAIGN_ISLANDS[c.island]
		].some((field) => field.toLowerCase().includes(needle));
	}

	const filtered = $derived(
		featured.filter(
			(c) =>
				(activeCategory === 'All' || c.category === activeCategory) &&
				(activeIsland === 'all' || c.island === activeIsland) &&
				matchesQuery(c)
		)
	);
	const hasActiveFilters = $derived(
		activeCategory !== 'All' || activeIsland !== 'all' || query !== ''
	);

	const spotlight = $derived(
		!hasActiveFilters
			? (featured.find((c) => Boolean(c.href)) ?? (live ? null : (featured[0] ?? null)))
			: null
	);

	const gridItems = $derived(
		spotlight ? filtered.filter((c) => c.slug !== spotlight.slug) : filtered
	);

	/** GoFundMe-style per-category shelves shown when browsing "All" with no active filters. */
	const categoryShelves = $derived.by(() => {
		if (hasActiveFilters) return [];
		const byCategory: Record<string, Card[]> = {};
		for (const item of featured) {
			(byCategory[item.category] ??= []).push(item);
		}
		return CATEGORIES.filter((cat) => (byCategory[cat.id]?.length ?? 0) > 0).map((cat) => {
			const items = byCategory[cat.id] ?? [];
			return {
				id: cat.id,
				label: cat.label,
				tone: cat.tone,
				total: items.length,
				items: items.slice(0, 3)
			};
		});
	});

	function openShelfCategory(catId: string) {
		selectCategory(catId);
		if (browser) {
			document.getElementById('featured')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
		}
	}

	const spotlightPercent = $derived(
		spotlight && spotlight.goal > 0
			? Math.min(100, Math.round((spotlight.received / spotlight.goal) * 100))
			: 0
	);

	const spotlightDeadline = $derived(deadlineLabel(spotlight?.endsAt));

	function resetFilters() {
		activeCategory = 'All';
		activeIsland = 'all';
		searchInput = '';
		syncUrl('All', 'all', '');
	}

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
				href: resolve('/c/[slug]', { slug: campaign.slug })
			};
		});
	});
</script>

<svelte:head>
	<title>Discover fundraisers | ChipIn</title>
	<meta
		name="description"
		content="Explore Bahamian fundraisers by cause or island, and send money straight from your bank to the host with 0% platform fees."
	/>
	<link rel="canonical" href="https://www.chipin242.com/discover" />
</svelte:head>

<SiteHeader />

<main class="discover-page">
	<section class="discover-hero">
		<div class="shell hero-inner">
			<div class="hero-copy">
				<p class="eyebrow">Discover · Across The Bahamas</p>
				<h1>Find a neighbour to support</h1>
				<p class="lede">
					Browse verified fundraisers from Grand Bahama to Inagua. When you chip in, every dollar
					goes straight from your bank to the host — 0% platform fee.
				</p>
			</div>

			<div class="search-row">
				<label class="search-box">
					<svg viewBox="0 0 24 24" aria-hidden="true">
						<circle cx="11" cy="11" r="7"></circle>
						<path d="m20 20-3.8-3.8"></path>
					</svg>
					<span class="sr-only">Search fundraisers by name, cause, host, or island</span>
					<input
						type="search"
						value={searchInput}
						oninput={(e) => onSearchInput(e.currentTarget.value)}
						placeholder="Search by cause, family name, or island…"
					/>
					{#if searchInput}
						<button
							type="button"
							class="clear-search"
							aria-label="Clear search"
							onclick={clearSearch}
						>
							×
						</button>
					{/if}
				</label>

				<a class="hero-start-btn" href={resolve('start')}>Start a ChipIn</a>
			</div>

			{#if live}
				<p class="live-note">
					ChipIn reviews every campaign and its bank details before listing it here. Host-marked
					totals reflect the host's confirmed records.
				</p>
			{/if}
		</div>
	</section>

	{#if mine.length > 0}
		<section class="shell section-block" aria-labelledby="mine-heading">
			<div class="drafts-panel">
				<div class="section-head">
					<div>
						<p class="eyebrow">Saved in this browser</p>
						<h2 id="mine-heading">Your draft fundraisers</h2>
					</div>
					<a class="head-link" href={resolve('start')}>+ Start another</a>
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
			</div>
		</section>
	{/if}

	<section class="shell section-block" id="featured" aria-labelledby="featured-heading">
		<div class="filters-card">
			<div class="cat-section">
				<div class="cat-head">
					<span class="filter-label">Browse fundraisers by category</span>
					<div class="cat-head-actions">
						<button
							type="button"
							class="cat-all-btn"
							class:active={activeCategory === 'All'}
							aria-pressed={activeCategory === 'All'}
							onclick={() => selectCategory('All')}
						>
							All causes ({featured.length})
						</button>
						{#if hiddenCategoryCount > 0}
							<button
								type="button"
								class="cat-toggle-btn"
								aria-expanded={showAllCategories || activeIndex >= BROWSE_INITIAL}
								onclick={() => (showAllCategories = !showAllCategories)}
							>
								{showAllCategories || activeIndex >= BROWSE_INITIAL
									? 'Show fewer'
									: `Show all ${browseCategories.length}`}
							</button>
						{/if}
					</div>
				</div>

				<div class="cat-grid" role="group" aria-label="Filter campaigns by category">
					{#each visibleCategories as cat (cat.id)}
						{@const count = categoryCounts[cat.id] ?? 0}
						<button
							type="button"
							class="cat-tile"
							class:active={activeCategory === cat.id}
							aria-pressed={activeCategory === cat.id}
							onclick={() => selectCategory(activeCategory === cat.id ? 'All' : cat.id)}
						>
							<span class="cat-box" aria-hidden="true">
								<CategoryIcon category={cat.id} size={36} />
								{#if count > 0}
									<span class="cat-count tabular">{count}</span>
								{/if}
							</span>
							<span class="cat-name">{cat.label}</span>
						</button>
					{/each}
				</div>
			</div>

			{#if islandOptions.length > 1}
				<div class="filter-group island-group">
					<span class="filter-label">Island</span>
					<div class="island-pills" role="group" aria-label="Filter campaigns by island">
						{#each islandOptions as opt (opt.value)}
							<button
								type="button"
								class="island-pill"
								class:active={activeIsland === opt.value}
								aria-pressed={activeIsland === opt.value}
								onclick={() => selectIsland(opt.value as CampaignIsland | 'all')}
							>
								<span>{opt.label}</span>
								<span class="pill-count tabular">{opt.count}</span>
							</button>
						{/each}
					</div>
				</div>
			{/if}

			<div class="filter-meta">
				<p class="showing tabular" role="status">
					{#if !loaded}
						Loading fundraisers…
					{:else}
						Showing <strong>{filtered.length}</strong> of {featured.length} fundraisers
						{#if activeCategory !== 'All'}
							in <strong>{categoryLabel(activeCategory)}</strong>
						{/if}
						{#if query}
							for “{query}”
						{/if}
						{#if activeIsland !== 'all'}
							in {CAMPAIGN_ISLANDS[activeIsland]}
						{/if}
					{/if}
				</p>
				{#if hasActiveFilters}
					<button type="button" class="reset-btn" onclick={resetFilters}>Reset filters</button>
				{/if}
			</div>
		</div>

		{#if !loaded}
			<div class="card-grid" aria-hidden="true">
				{#each [1, 2, 3] as n (n)}
					<div class="skeleton-card">
						<div class="skeleton-photo"></div>
						<div class="skeleton-body">
							<div class="skeleton-line short"></div>
							<div class="skeleton-line"></div>
							<div class="skeleton-line mid"></div>
						</div>
					</div>
				{/each}
			</div>
		{:else if loadError}
			<div class="empty-card">
				<h2>Could not load fundraisers</h2>
				<p>Check your connection and reload the page to try again.</p>
			</div>
		{:else if featured.length === 0}
			<div class="empty-card">
				<h2>No fundraisers are open yet</h2>

				<p>Be the first to start a direct community fundraiser on ChipIn.</p>

				<a class="empty-cta" href={resolve('start')}>Start a ChipIn</a>
			</div>
		{:else if filtered.length === 0}
			<div class="empty-card">
				<h2>
					{query
						? `No fundraisers match “${query}”`
						: `No fundraisers here yet${activeIsland !== 'all' ? ` in ${CAMPAIGN_ISLANDS[activeIsland]}` : ''}`}
				</h2>
				<p>Try clearing your filters or start a new ChipIn for your community.</p>
				<div class="empty-actions">
					<button type="button" class="empty-secondary" onclick={resetFilters}
						>Show all fundraisers</button
					>

					<a class="empty-cta" href={resolve('start')}>Start a ChipIn</a>
				</div>
			</div>
		{:else}
			{#if live && hasExamples(filtered)}
				<ExampleNotice />
			{/if}
			{#if spotlight}
				<article class="spotlight-card" aria-label="Featured fundraiser">
					<div class="spotlight-media">
						<img
							src={spotlight.image}
							alt={spotlight.imageAlt}
							width="832"
							height="832"
							loading="eager"
						/>
						<div class="spotlight-badges">
							<StatusChip label={categoryLabel(spotlight.category)} tone="active" />
							<span class="featured-pill">Featured · 0% fee</span>
						</div>
					</div>
					<div class="spotlight-body">
						<div class="spotlight-head">
							<p class="spotlight-loc">{spotlight.location}</p>
							<h2>
								{#if spotlight.href}
									<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- resolved above -->
									<a href={spotlight.href}>{spotlight.title}</a>
								{:else}
									{spotlight.title}
								{/if}
							</h2>
							{#if spotlight.hostName}
								<p class="spotlight-host">
									<Avatar
										name={spotlight.hostName}
										src={spotlight.hostAvatar}
										kind={spotlight.hostKind}
										size={30}
										verified={spotlight.hostVerified}
										surface="var(--surface)"
									/>
									<span>Organised by <strong>{spotlight.hostName}</strong></span>
								</p>
							{/if}
						</div>

						{#if spotlight.story}
							<p class="spotlight-story">{spotlight.story}</p>
						{/if}

						<div class="spotlight-progress">
							<ProgressCoinBar
								received={spotlight.received}
								goal={spotlight.goal}
								showLabel={false}
							/>
							<div class="spotlight-figures tabular">
								<span>
									<strong>{money.format(spotlight.received)}</strong> raised of {money.format(
										spotlight.goal
									)}
								</span>
								<span class="spotlight-pct">{spotlightPercent}%</span>
							</div>
						</div>

						<div class="spotlight-foot">
							{#if spotlight.href}
								<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- resolved above -->
								<a class="spotlight-cta" href={spotlight.href}>
									View fundraiser
									<svg viewBox="0 0 20 20" aria-hidden="true">
										<path d="M4.5 10h11M11 5.5 15.5 10 11 14.5"></path>
									</svg>
								</a>
							{/if}
							{#if spotlightDeadline}
								<span class="spotlight-deadline">{spotlightDeadline}</span>
							{/if}
						</div>
					</div>
				</article>
			{/if}

			{#if !hasActiveFilters && categoryShelves.length >= 2}
				<div class="shelves" id="featured-heading">
					{#each categoryShelves as shelf (shelf.id)}
						<div class="shelf">
							<div class="shelf-head">
								<div class="shelf-title">
									<span class="shelf-icon tone-{shelf.tone}" aria-hidden="true">
										<CategoryIcon category={shelf.id} size={20} />
									</span>
									<h2>{shelf.label} fundraisers</h2>
									<span class="shelf-count tabular">{shelf.total}</span>
								</div>
								<button
									type="button"
									class="shelf-more"
									onclick={() => openShelfCategory(shelf.id)}
								>
									See all →
								</button>
							</div>
							<div class="shelf-row">
								{#each shelf.items as campaign (campaign.slug)}
									<CampaignCard {...campaign} />
								{/each}
							</div>
						</div>
					{/each}
				</div>
			{:else if gridItems.length > 0}
				<div class="grid-header">
					<h2 id="featured-heading">
						{spotlight ? 'More fundraisers across The Bahamas' : 'Matching fundraisers'}
					</h2>
					{#if !live && !hasActiveFilters}
						<p class="grid-hint">
							Open Rainbow for the full interactive demo, or start your own draft in 5 minutes.
						</p>
					{/if}
				</div>
				<div class="card-grid">
					{#each gridItems as campaign (campaign.slug)}
						<CampaignCard {...campaign} />
					{/each}
				</div>
			{/if}
		{/if}
	</section>

	<section class="shell closing-wrap">
		<div class="closing-cta">
			<div>
				<p class="closing-eyebrow">0% platform fee · Direct bank transfers</p>
				<h2>Raising money for someone you love?</h2>
				<p class="closing-copy">
					Create your ChipIn page in five minutes. Supporters transfer straight from their Bahamian
					bank to yours — no middleman, no waiting to withdraw.
				</p>
			</div>
			<a class="closing-btn btn" href={resolve('start')}>Start a ChipIn free</a>
		</div>
	</section>
</main>

<SiteFooter />

<style>
	.discover-page {
		background: var(--paper);
		padding-bottom: clamp(48px, 6vw, 80px);
	}

	/* ---- Hero ---- */
	.discover-hero {
		position: relative;
		overflow: hidden;
		border-bottom: 1px solid var(--line);
		background:
			radial-gradient(ellipse 68% 95% at 50% -15%, rgb(5 163 155 / 11%), transparent 70%),
			radial-gradient(ellipse 46% 75% at 92% 40%, rgb(242 176 30 / 10%), transparent 72%),
			var(--paper);
		padding-block: clamp(36px, 5vw, 60px) clamp(28px, 4vw, 44px);
	}

	.hero-inner {
		display: grid;
		gap: var(--space-5);
	}

	.hero-copy {
		max-width: 64ch;
	}

	.eyebrow {
		margin: 0 0 var(--space-2);
		color: var(--aqua-deep);
		font-size: var(--text-xs);
		font-weight: 800;
		letter-spacing: 0.08em;
		text-transform: uppercase;
	}

	h1 {
		margin: 0 0 var(--space-3);
		font-size: clamp(2rem, 4.5vw, 3.1rem);
		line-height: 1.06;
		letter-spacing: -0.025em;
	}

	.lede {
		margin: 0;
		color: var(--ink-60);
		font-size: clamp(1rem, 1.8vw, 1.125rem);
		line-height: 1.55;
	}

	.search-row {
		display: grid;
		gap: var(--space-3);
	}

	@media (min-width: 680px) {
		.search-row {
			grid-template-columns: minmax(0, 1fr) auto;
			align-items: center;
		}
	}

	.search-box {
		position: relative;
		display: flex;
		align-items: center;
		min-height: 52px;
		padding: 0 14px 0 16px;
		border: 1.5px solid var(--border);
		border-radius: var(--radius-full);
		background: var(--surface);
		box-shadow: var(--shadow-sm);
		transition:
			border-color var(--dur-fast) var(--ease),
			box-shadow var(--dur-fast) var(--ease);
	}

	.search-box:focus-within {
		border-color: var(--aqua-deep);
		box-shadow: 0 0 0 3px var(--aqua-tint);
	}

	.search-box svg {
		width: 20px;
		height: 20px;
		flex: none;
		margin-right: 10px;
		fill: none;
		stroke: var(--ink-60);
		stroke-linecap: round;
		stroke-linejoin: round;
		stroke-width: 2;
	}

	.search-box input {
		width: 100%;
		min-width: 0;
		min-height: 46px;
		border: 0;
		border-radius: 0;
		padding: 0;
		background: transparent;
		box-shadow: none;
		color: var(--ink);
		font-family: var(--font-body);
		font-size: var(--text-base);
		appearance: none;
		-webkit-appearance: none;
	}

	.search-box input:hover,
	.search-box input:focus {
		border: 0;
		box-shadow: none;
		outline: none;
	}

	.search-box input::-webkit-search-decoration,
	.search-box input::-webkit-search-cancel-button {
		appearance: none;
		-webkit-appearance: none;
	}

	.sr-only {
		position: absolute;
		width: 1px;
		height: 1px;
		padding: 0;
		margin: -1px;
		overflow: hidden;
		clip-path: inset(50%);
		border: 0;
		white-space: nowrap;
	}

	.clear-search {
		display: grid;
		width: 32px;
		height: 32px;
		place-items: center;
		flex: none;
		border: 0;
		border-radius: 50%;
		background: var(--paper-2);
		color: var(--ink);
		font-size: 18px;
		line-height: 1;
		cursor: pointer;
	}

	.hero-start-btn {
		display: inline-flex;
		min-height: 52px;
		align-items: center;
		justify-content: center;
		padding: 0 24px;
		border-radius: var(--radius-full);
		background: var(--aqua-deep);
		color: white;
		font-weight: 700;
		font-size: var(--text-base);
		text-decoration: none;
		white-space: nowrap;
		transition: background-color var(--dur-fast) var(--ease);
	}

	.hero-start-btn:hover {
		background: var(--aqua-press);
	}

	.live-note {
		margin: 0;
		color: var(--ink-60);
		font-size: var(--text-xs);
		line-height: 1.5;
	}

	/* ---- Sections ---- */
	.section-block {
		padding-top: clamp(24px, 3.5vw, 36px);
	}

	.drafts-panel {
		padding: clamp(20px, 3vw, 28px);
		border: 1px solid rgb(242 176 30 / 35%);
		border-radius: var(--radius-lg);
		background: linear-gradient(180deg, var(--gold-tint) 0%, var(--surface) 140px);
	}

	.section-head {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-end;
		justify-content: space-between;
		gap: var(--space-3);
		margin-bottom: var(--space-5);
	}

	.section-head h2 {
		margin: 0;
		font-size: clamp(1.35rem, 2.6vw, 1.75rem);
	}

	.head-link {
		color: var(--aqua-deep);
		font-size: var(--text-sm);
		font-weight: 700;
		text-decoration: none;
	}

	.head-link:hover {
		text-decoration: underline;
	}

	/* ---- Filters Card ---- */
	.filters-card {
		display: grid;
		gap: var(--space-4);
		margin-bottom: clamp(24px, 3.5vw, 36px);
		padding: clamp(16px, 2.5vw, 22px);
		border: 1px solid var(--line);
		border-radius: var(--radius-lg);
		background: var(--surface);
		box-shadow: var(--shadow-sm);
	}

	.filter-group {
		display: grid;
		gap: var(--space-2);
	}

	.island-group {
		padding-top: var(--space-3);
		border-top: 1px solid var(--line);
	}

	.filter-label {
		color: var(--ink-60);
		font-size: 11px;
		font-weight: 800;
		letter-spacing: 0.08em;
		text-transform: uppercase;
	}

	.cat-section {
		display: grid;
		gap: 18px;
	}

	.cat-head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 10px 14px;
	}

	.cat-head-actions {
		display: inline-flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px;
	}

	.cat-toggle-btn,
	.cat-all-btn {
		padding: 6px 13px;
		border: 1px solid var(--line);
		border-radius: var(--radius-full);
		background: var(--paper);
		color: var(--ink);
		font: inherit;
		font-size: var(--text-xs);
		font-weight: 700;
		cursor: pointer;
		transition:
			background-color var(--dur-fast) var(--ease),
			border-color var(--dur-fast) var(--ease),
			color var(--dur-fast) var(--ease);
	}

	.cat-all-btn.active {
		border-color: var(--ink);
		background: var(--ink);
		color: #fff;
	}

	.cat-toggle-btn {
		color: var(--aqua-deep);
	}

	.cat-toggle-btn:hover,
	.cat-all-btn:hover:not(.active) {
		border-color: var(--aqua);
		background: var(--aqua-tint);
		color: var(--aqua-deep);
	}

	.cat-grid {
		display: grid;
		grid-template-columns: repeat(6, minmax(0, 1fr));
		gap: 20px 16px;
	}

	.cat-tile {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 9px;
		padding: 0;
		border: none;
		background: transparent;
		color: var(--ink);
		font: inherit;
		text-align: center;
		cursor: pointer;
	}

	.cat-box {
		position: relative;
		display: grid;
		width: 100%;
		max-width: 148px;
		aspect-ratio: 1 / 1;
		place-items: center;
		border: 1.5px solid transparent;
		border-radius: 16px;
		background: #f6f4ef;
		color: var(--ink);
		transition:
			background-color var(--dur-fast) var(--ease),
			border-color var(--dur-fast) var(--ease),
			color var(--dur-fast) var(--ease),
			transform var(--dur-fast) var(--ease),
			box-shadow var(--dur-fast) var(--ease);
	}

	.cat-tile:hover .cat-box {
		border-color: var(--aqua);
		background: var(--surface);
		box-shadow: var(--shadow-sm);
		transform: translateY(-2px);
	}

	.cat-tile.active .cat-box {
		border-color: var(--aqua-deep);
		background: var(--aqua-tint);
		color: var(--aqua-deep);
		box-shadow: var(--shadow-sm);
	}

	.cat-name {
		font-size: var(--text-sm);
		font-weight: 600;
		line-height: 1.25;
		color: var(--ink);
	}

	.cat-tile.active .cat-name {
		color: var(--aqua-deep);
		font-weight: 700;
	}

	.cat-count {
		position: absolute;
		top: 8px;
		right: 8px;
		min-width: 20px;
		height: 20px;
		padding: 0 6px;
		border-radius: var(--radius-full);
		background: var(--surface);
		border: 1px solid var(--line);
		color: var(--ink-60);
		font-size: 0.7rem;
		font-weight: 700;
		line-height: 18px;
	}

	.cat-tile.active .cat-count {
		border-color: var(--aqua-deep);
		background: var(--aqua-deep);
		color: #fff;
	}

	@media (max-width: 960px) {
		.cat-grid {
			grid-template-columns: repeat(4, minmax(0, 1fr));
			gap: 16px 14px;
		}
	}

	@media (max-width: 580px) {
		.cat-grid {
			grid-template-columns: repeat(3, minmax(0, 1fr));
			gap: 14px 10px;
		}

		.cat-box {
			border-radius: 14px;
		}

		.cat-name {
			font-size: var(--text-xs);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.cat-tile:hover .cat-box {
			transform: none;
		}
	}

	.island-pills {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}

	.island-pill {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		min-height: 36px;
		padding: 0 12px;
		border: 1px solid var(--border);
		border-radius: var(--radius-full);
		background: var(--paper);
		color: var(--ink);
		font-family: var(--font-body);
		font-size: var(--text-xs);
		font-weight: 600;
		cursor: pointer;
		transition:
			border-color var(--dur-fast) var(--ease),
			background-color var(--dur-fast) var(--ease);
	}

	.island-pill:hover {
		border-color: var(--aqua-deep);
		background: var(--aqua-tint);
	}

	.island-pill.active {
		border-color: var(--ink);
		background: var(--ink);
		color: var(--paper);
	}

	.pill-count {
		padding: 1px 6px;
		border-radius: var(--radius-full);
		background: rgb(12 27 26 / 8%);
		font-size: 11px;
		font-weight: 700;
	}

	.island-pill.active .pill-count {
		background: rgb(251 247 238 / 18%);
		color: var(--paper);
	}

	.filter-meta {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2);
		padding-top: var(--space-3);
		border-top: 1px solid var(--line);
	}

	.showing {
		margin: 0;
		color: var(--ink-60);
		font-size: var(--text-sm);
	}

	.showing strong {
		color: var(--ink);
	}

	.reset-btn {
		padding: 4px 12px;
		border: 1px solid var(--border);
		border-radius: var(--radius-full);
		background: var(--paper);
		color: var(--aqua-deep);
		font-family: var(--font-body);
		font-size: var(--text-xs);
		font-weight: 700;
		cursor: pointer;
	}

	.reset-btn:hover {
		background: var(--aqua-tint);
		border-color: var(--aqua-deep);
	}

	/* ---- Featured Spotlight Card ---- */
	.spotlight-card {
		position: relative;
		display: grid;
		margin-bottom: clamp(28px, 4vw, 44px);
		border: 1px solid var(--line);
		border-radius: var(--radius-lg);
		background: var(--surface);
		box-shadow: var(--shadow-md);
		overflow: hidden;
		transition:
			border-color var(--dur-fast) var(--ease),
			transform var(--dur-fast) var(--ease);
	}

	.spotlight-card:hover {
		border-color: var(--aqua);
		transform: translateY(-2px);
	}

	@media (min-width: 860px) {
		.spotlight-card {
			grid-template-columns: minmax(0, 1.08fr) minmax(0, 1fr);
		}
	}

	.spotlight-media {
		position: relative;
		aspect-ratio: 16 / 10;
		background: var(--paper-2);
		overflow: hidden;
	}

	.spotlight-media img {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
		object-position: center 42%;
	}

	@media (min-width: 860px) {
		.spotlight-media {
			aspect-ratio: auto;
			min-height: 310px;
		}

		.spotlight-media img {
			position: absolute;
			inset: 0;
		}
	}

	.spotlight-badges {
		position: absolute;
		top: var(--space-3);
		left: var(--space-3);
		right: var(--space-3);
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
	}

	.featured-pill {
		padding: 4px 11px;
		border-radius: var(--radius-full);
		background: var(--gold);
		color: var(--ink);
		font-size: var(--text-xs);
		font-weight: 800;
		box-shadow: 0 1px 4px rgb(12 27 26 / 16%);
	}

	.spotlight-body {
		display: flex;
		flex-direction: column;
		justify-content: center;
		gap: 16px;
		padding: clamp(20px, 3vw, 30px);
	}

	.spotlight-head {
		display: grid;
		gap: 8px;
	}

	.spotlight-loc {
		margin: 0;
		color: var(--aqua-deep);
		font-size: var(--text-xs);
		font-weight: 800;
		letter-spacing: 0.06em;
		text-transform: uppercase;
	}

	.spotlight-body h2 {
		margin: 0;
		font-size: clamp(1.38rem, 2.4vw, 1.82rem);
		line-height: 1.15;
	}

	.spotlight-body h2 a {
		color: inherit;
		text-decoration: none;
	}

	.spotlight-body h2 a:hover {
		color: var(--aqua-deep);
	}

	.spotlight-host {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		margin: 2px 0 0;
		color: var(--ink-60);
		font-size: var(--text-sm);
	}

	.spotlight-host strong {
		color: var(--ink);
	}

	.spotlight-story {
		display: -webkit-box;
		-webkit-line-clamp: 3;
		line-clamp: 3;
		-webkit-box-orient: vertical;
		overflow: hidden;
		margin: 0;
		color: var(--ink-60);
		font-size: var(--text-sm);
		line-height: 1.55;
	}

	.spotlight-progress {
		display: grid;
		gap: 8px;
		padding: 13px 15px;
		border: 1px solid var(--line);
		border-radius: 14px;
		background: var(--paper);
	}

	.spotlight-figures {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: var(--space-3);
		color: var(--ink-60);
		font-size: var(--text-sm);
	}

	.spotlight-figures strong {
		color: var(--ink);
		font-size: var(--text-base);
	}

	.spotlight-pct {
		color: var(--aqua-deep);
		font-weight: 800;
	}

	.spotlight-foot {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
	}

	.spotlight-deadline {
		color: var(--ink-60);
		font-size: var(--text-xs);
		font-weight: 600;
	}

	.spotlight-cta {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 8px;
		min-height: 46px;
		padding: 0 22px;
		border-radius: var(--radius-full);
		background: var(--aqua-deep);
		color: white;
		font-weight: 700;
		font-size: var(--text-sm);
		text-decoration: none;
		transition: background-color var(--dur-fast) var(--ease);
	}

	.spotlight-cta:hover {
		background: var(--aqua-press);
	}

	.spotlight-cta svg {
		width: 18px;
		height: 18px;
		fill: none;
		stroke: currentColor;
		stroke-linecap: round;
		stroke-linejoin: round;
		stroke-width: 2.2;
	}

	/* ---- Grid Header ---- */
	/* ---- Per-category shelves (GoFundMe Discover rhythm) ---- */
	.shelves {
		display: grid;
		gap: clamp(32px, 4.5vw, 48px);
		margin-top: var(--space-7);
	}

	.shelf {
		display: grid;
		gap: var(--space-4);
	}

	.shelf-head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 10px 16px;
	}

	.shelf-title {
		display: inline-flex;
		align-items: center;
		gap: 10px;
	}

	.shelf-icon {
		display: grid;
		width: 36px;
		height: 36px;
		place-items: center;
		border-radius: 10px;
	}

	.shelf-title h2 {
		margin: 0;
		font-size: clamp(1.25rem, 2.1vw, 1.5rem);
		letter-spacing: -0.02em;
	}

	.shelf-count {
		padding: 2px 9px;
		border-radius: var(--radius-full);
		background: var(--paper-2);
		color: var(--ink-60);
		font-size: var(--text-xs);
		font-weight: 700;
	}

	.shelf-more {
		padding: 6px 14px;
		border: 1px solid var(--line);
		border-radius: var(--radius-full);
		background: var(--surface);
		color: var(--aqua-deep);
		font: inherit;
		font-size: var(--text-sm);
		font-weight: 700;
		cursor: pointer;
		transition:
			border-color var(--dur-fast) var(--ease),
			background-color var(--dur-fast) var(--ease);
	}

	.shelf-more:hover {
		border-color: var(--aqua);
		background: var(--aqua-tint);
	}

	.shelf-row {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: var(--space-5);
	}

	@media (max-width: 960px) {
		.shelf-row {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}

	@media (max-width: 600px) {
		.shelf-row {
			grid-template-columns: minmax(0, 1fr);
		}
	}

	.grid-header {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		justify-content: space-between;
		gap: var(--space-2) var(--space-4);
		margin-bottom: var(--space-5);
	}

	.grid-header h2 {
		margin: 0;
		font-size: clamp(1.3rem, 2.4vw, 1.65rem);
	}

	.grid-hint {
		margin: 0;
		color: var(--ink-60);
		font-size: var(--text-sm);
	}

	/* ---- Empty & Skeleton States ---- */
	.empty-card {
		display: grid;
		justify-items: center;
		gap: var(--space-3);
		padding: clamp(32px, 5vw, 56px) var(--space-5);
		border: 1px dashed var(--border-strong);
		border-radius: var(--radius-lg);
		background: var(--surface);
		text-align: center;
	}

	.empty-card h2 {
		margin: 0;
		font-size: var(--text-xl);
	}

	.empty-card p {
		margin: 0;
		max-width: 44ch;
		color: var(--ink-60);
	}

	.empty-actions {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: var(--space-3);
		margin-top: var(--space-2);
	}

	.empty-cta,
	.empty-secondary {
		display: inline-flex;
		min-height: 48px;
		align-items: center;
		justify-content: center;
		padding: 0 22px;
		border-radius: var(--radius-full);
		font-family: var(--font-body);
		font-size: var(--text-sm);
		font-weight: 700;
		text-decoration: none;
		cursor: pointer;
	}

	.empty-cta {
		border: 0;
		background: var(--aqua-deep);
		color: white;
	}

	.empty-secondary {
		border: 1.5px solid var(--border-strong);
		background: var(--paper);
		color: var(--ink);
	}

	.skeleton-card {
		border: 1px solid var(--line);
		border-radius: var(--radius-lg);
		background: var(--surface);
		overflow: hidden;
	}

	.skeleton-photo {
		aspect-ratio: 4 / 3;
		background: var(--paper-2);
	}

	.skeleton-body {
		display: grid;
		gap: 10px;
		padding: var(--space-5);
	}

	.skeleton-line {
		height: 14px;
		border-radius: var(--radius-full);
		background: var(--paper-2);
	}

	.skeleton-line.short {
		width: 42%;
	}

	.skeleton-line.mid {
		width: 72%;
	}

	/* ---- Closing CTA Band ---- */
	.closing-wrap {
		padding-top: clamp(36px, 5vw, 56px);
	}

	.closing-cta {
		display: grid;
		gap: var(--space-5);
		padding: clamp(24px, 4vw, 40px);
		border-radius: var(--radius-lg);
		background: var(--ink);
		color: var(--paper);
		box-shadow: var(--shadow-md);
	}

	@media (min-width: 760px) {
		.closing-cta {
			grid-template-columns: minmax(0, 1fr) auto;
			align-items: center;
		}
	}

	.closing-eyebrow {
		margin: 0 0 var(--space-2);
		color: var(--gold);
		font-size: var(--text-xs);
		font-weight: 800;
		letter-spacing: 0.08em;
		text-transform: uppercase;
	}

	.closing-cta h2 {
		margin: 0 0 var(--space-2);
		color: var(--paper);
		font-size: clamp(1.45rem, 2.8vw, 2rem);
	}

	.closing-copy {
		margin: 0;
		max-width: 56ch;
		color: rgb(251 247 238 / 78%);
		font-size: var(--text-sm);
		line-height: 1.55;
	}

	.closing-btn {
		display: inline-flex;
		min-height: 50px;
		align-items: center;
		justify-content: center;
		padding: 0 26px;
		border-radius: var(--radius-full);
		background: var(--gold);
		color: var(--ink);
		font-weight: 800;
		font-size: var(--text-base);
		text-decoration: none;
		white-space: nowrap;
		justify-self: start;
	}

	.closing-btn:hover {
		filter: brightness(0.95);
	}
</style>
