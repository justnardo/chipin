<script lang="ts">
	import { categoryLabel } from '#lib/categories.ts';
	/**
	 * A host's home: every campaign they have started, with its review status,
	 * and the way into each one's report dashboard. In prototype mode, lists
	 * browser-saved drafts plus the Rainbow demo so hosts can jump straight into
	 * reviewing transfers.
	 */
	import { browser } from '$app/env';
	import { resolve } from '$app/paths';
	import HostAnalyticsPanel, {
		type AnalyticsCampaignOption
	} from '#lib/components/HostAnalyticsPanel.svelte';
	import HostAuthSplit from '#lib/components/HostAuthSplit.svelte';
	import HostProfileCard from '#lib/components/HostProfileCard.svelte';
	import HostVerification from '#lib/components/HostVerification.svelte';
	import NotificationList from '#lib/components/NotificationList.svelte';
	import OverdueNudgeBanner from '#lib/components/OverdueNudgeBanner.svelte';
	import ProgressCoinBar from '#lib/components/ProgressCoinBar.svelte';
	import SiteFooter from '#lib/components/SiteFooter.svelte';
	import SiteHeader from '#lib/components/SiteHeader.svelte';
	import StatusChip from '#lib/components/StatusChip.svelte';
	import { countOverduePending } from '#lib/hostNudges.ts';
	import {
		dataMode,
		hostSignOut,
		hostUser,
		isAdmin,
		loadHostCampaign,
		loadMyCampaigns,
		loadMyTeamPages,
		type CardCampaign
	} from '#lib/data/index.ts';
	import { RAINBOW_CAMPAIGN, formatGoal, listSessionCampaigns } from '#lib/prototype/campaigns.ts';
	import { campaignAttestedCents, loadReports } from '#lib/prototype/reports.ts';
	import { refreshSession } from '#lib/session.svelte.ts';

	const live = dataMode === 'live';

	type ProtoCampaignCard = {
		slug: string;
		title: string;
		location: string;
		category: string;
		coverImage: string;
		coverAlt: string;
		received: number;
		goal: number;
		pendingCount: number;
		isDemo: boolean;
	};

	let view = $state<'loading' | 'signed_out' | 'ready' | 'error'>(live ? 'loading' : 'ready');
	let campaigns = $state<CardCampaign[]>([]);
	let protoCampaigns = $state<ProtoCampaignCard[]>([]);
	let myPages = $state<Awaited<ReturnType<typeof loadMyTeamPages>>>([]);
	let reviewer = $state(false);
	let liveOverdue = $state({ count: 0, cents: 0 });
	let livePendingCount = $state(0);

	type Tone = 'active' | 'received' | 'pending' | 'paused' | 'disputed' | 'closed';

	/** What each status means to the host, in their words. */
	const STATUS: Record<string, { label: string; tone: Tone; note: string }> = {
		draft: { label: 'Draft', tone: 'paused', note: 'Not submitted yet.' },
		submitted: {
			label: 'Waiting for review',
			tone: 'pending',
			note: 'ChipIn is checking your campaign and bank details. Nobody can see it yet.'
		},
		under_review: {
			label: 'In review',
			tone: 'pending',
			note: 'A reviewer is looking at it now.'
		},
		active: { label: 'Live', tone: 'active', note: 'Share your link. Supporters can chip in.' },
		rejected: {
			label: 'Not approved',
			tone: 'disputed',
			note: 'ChipIn could not approve this campaign yet. The reviewer’s reason is below.'
		},
		paused: {
			label: 'Paused',
			tone: 'paused',
			note: 'Not taking contributions. A change to your bank details, or community reports, pause a campaign until ChipIn reviews it.'
		},
		goal_met: { label: 'Goal reached', tone: 'received', note: 'Well done.' },
		expired: { label: 'Ended', tone: 'closed', note: 'This campaign has ended.' },
		withdrawn: { label: 'Withdrawn', tone: 'closed', note: 'You withdrew this campaign.' },
		closed: { label: 'Closed', tone: 'closed', note: 'This campaign is closed.' }
	};

	const money = new Intl.NumberFormat('en-BS', {
		style: 'currency',
		currency: 'BSD',
		maximumFractionDigits: 0
	});

	function statusOf(c: CardCampaign) {
		return STATUS[c.status ?? 'draft'] ?? STATUS.draft;
	}

	function isPublic(c: CardCampaign): boolean {
		return ['active', 'paused', 'goal_met', 'expired', 'closed'].includes(c.status ?? '');
	}

	function pct(received: number, goal: number): number {
		return goal > 0 ? Math.min(100, Math.round((received / goal) * 100)) : 0;
	}

	async function loadLiveReportStats(list: CardCampaign[]) {
		const checkable = list.filter((c) => isPublic(c));
		if (checkable.length === 0) {
			liveOverdue = { count: 0, cents: 0 };
			livePendingCount = 0;
			return;
		}
		const results = await Promise.allSettled(checkable.map((c) => loadHostCampaign(c.slug)));
		let overdueCount = 0;
		let overdueCents = 0;
		let pending = 0;
		for (const res of results) {
			if (res.status !== 'fulfilled' || res.value.state !== 'ok') continue;
			const { campaign, reports } = res.value;
			pending += reports.filter(
				(r) => r.status === 'submitted' || r.status === 'clarification_requested'
			).length;
			const ov = countOverduePending(reports, campaign.receivingAccounts[0]?.bankId || 'other');
			overdueCount += ov.count;
			overdueCents += ov.cents;
		}
		liveOverdue = { count: overdueCount, cents: overdueCents };
		livePendingCount = pending;
	}

	async function load() {
		try {
			const user = await hostUser();
			if (!user) {
				view = 'signed_out';
				return;
			}
			const [mine, admin] = await Promise.all([loadMyCampaigns(), isAdmin()]);
			campaigns = mine;
			void loadMyTeamPages().then((p) => (myPages = p));
			void loadLiveReportStats(mine);
			reviewer = admin;
			view = 'ready';
			void refreshSession();
		} catch {
			view = 'error';
		}
	}

	let totalOverdue = $state({ count: 0, cents: 0 });

	$effect(() => {
		if (!browser) return;
		if (live) {
			void load();
			return;
		}
		let overdueCount = 0;
		let overdueCents = 0;
		const sessionItems = listSessionCampaigns().map((c) => {
			const reports = loadReports(c.slug);
			const ov = countOverduePending(reports, c.receivingAccounts[0]?.bankId || 'other');
			overdueCount += ov.count;
			overdueCents += ov.cents;
			return {
				slug: c.slug,
				title: c.title,
				location: c.location,
				category: c.category,
				coverImage: c.coverImage,
				coverAlt: c.coverAlt,
				received: campaignAttestedCents(reports) / 100,
				goal: c.goalCents / 100,
				pendingCount: reports.filter(
					(r) => r.status === 'submitted' || r.status === 'clarification_requested'
				).length,
				isDemo: false
			};
		});

		const rainbowReports = loadReports(RAINBOW_CAMPAIGN.slug);
		const rainbowOv = countOverduePending(
			rainbowReports,
			RAINBOW_CAMPAIGN.receivingAccounts[0]?.bankId || 'other'
		);
		overdueCount += rainbowOv.count;
		overdueCents += rainbowOv.cents;
		totalOverdue = { count: overdueCount, cents: overdueCents };

		const rainbowCard: ProtoCampaignCard = {
			slug: RAINBOW_CAMPAIGN.slug,
			title: RAINBOW_CAMPAIGN.title,
			location: RAINBOW_CAMPAIGN.location,
			category: RAINBOW_CAMPAIGN.category,
			coverImage: RAINBOW_CAMPAIGN.coverImage,
			coverAlt: RAINBOW_CAMPAIGN.coverAlt,
			received: (524_000 + campaignAttestedCents(rainbowReports)) / 100,
			goal: RAINBOW_CAMPAIGN.goalCents / 100,
			pendingCount: rainbowReports.filter(
				(r) => r.status === 'submitted' || r.status === 'clarification_requested'
			).length,
			isDemo: true
		};

		protoCampaigns = [...sessionItems, rainbowCard];
	});

	const totalPendingProto = $derived(protoCampaigns.reduce((s, c) => s + c.pendingCount, 0));

	const analyticsCampaigns = $derived<AnalyticsCampaignOption[]>(
		live
			? campaigns.map((c) => ({
					slug: c.slug,
					title: c.title,
					receivedCents: Math.round(c.received * 100),
					goalCents: Math.round(c.goal * 100),
					statusLabel: statusOf(c).label
				}))
			: protoCampaigns.map((c) => ({
					slug: c.slug,
					title: c.title,
					receivedCents: Math.round(c.received * 100),
					goalCents: Math.round(c.goal * 100),
					pendingCount: c.pendingCount
				}))
	);

	async function signOut() {
		await hostSignOut();
		await refreshSession();
		campaigns = [];
		reviewer = false;
		view = 'signed_out';
	}
</script>

<svelte:head>
	<title>Host dashboard | ChipIn</title>
	<meta name="robots" content="noindex,nofollow" />
</svelte:head>

<SiteHeader />

<main class="host-page" class:auth-mode={live && view === 'signed_out'}>
	{#if live && view === 'signed_out'}
		<HostAuthSplit onsignedin={load} />
	{:else}
		<section class="host-hero">
			<div class="shell hero-row">
				<div>
					<p class="eyebrow">Host hub</p>
					<h1>Your fundraisers</h1>
					<p class="hero-lede">
						Confirm incoming bank transfers, post updates for supporters, and share your link — 0%
						platform fees, always.
					</p>
				</div>
				<div class="hero-actions">
					{#if live && reviewer}
						<a class="pill-secondary" href={resolve('admin')}>Review queue</a>
					{/if}
					<a class="pill-primary" href={resolve('start')}>Start a ChipIn</a>
				</div>
			</div>
		</section>

		<div class="shell content">
			{#if !live}
				<OverdueNudgeBanner
					overdueCount={totalOverdue.count}
					overdueCents={totalOverdue.cents}
					pendingCount={totalPendingProto}
				/>

				{#if analyticsCampaigns.length > 0}
					<HostAnalyticsPanel campaigns={analyticsCampaigns} />
				{/if}

				<ul class="campaign-list">
					{#each protoCampaigns as c (c.slug)}
						<li class="campaign-card">
							<div class="card-top">
								<img class="thumb" src={c.coverImage} alt={c.coverAlt} width="96" height="72" />
								<div class="card-title-block">
									<div class="card-badges">
										<StatusChip
											label={c.isDemo ? 'Live' : 'Draft'}
											tone={c.isDemo ? 'active' : 'pending'}
										/>
										<span class="meta-tag">{categoryLabel(c.category)} · {c.location}</span>
									</div>
									<h2>{c.title}</h2>
								</div>
								{#if c.pendingCount > 0}
									<span class="pending-badge tabular">
										{c.pendingCount} report{c.pendingCount === 1 ? '' : 's'} waiting
									</span>
								{/if}
							</div>

							<div class="progress-wrap">
								<ProgressCoinBar received={c.received} goal={c.goal} showLabel={false} />
								<p class="figures tabular">
									<span>
										<strong>{money.format(c.received)}</strong> confirmed of {money.format(c.goal)}
									</span>
									<span class="pct">{pct(c.received, c.goal)}%</span>
								</p>
							</div>

							<div class="card-actions">
								<a class="pill-primary sm" href={resolve('/c/[slug]/host', { slug: c.slug })}>
									Open host dashboard →
								</a>
								<a class="pill-secondary sm" href={resolve('/c/[slug]', { slug: c.slug })}>
									Campaign page
								</a>
								<a class="pill-ghost sm" href={resolve('/c/[slug]/chip-in', { slug: c.slug })}>
									Chip-in flow
								</a>
							</div>
						</li>
					{/each}
				</ul>
			{:else if view === 'loading'}
				<div class="state-card" role="status">
					<p>Loading your fundraisers…</p>
				</div>
			{:else if view === 'error'}
				<section class="state-card">
					<h2>Could not load your campaigns</h2>
					<p>Check your connection and reload the page.</p>
				</section>
			{:else}
				<div class="live-grid">
					<div class="live-main">
						{#if campaigns.length === 0}
							<section class="empty-card">
								<h2>You haven’t started a ChipIn yet</h2>
								<p>
									Set up a free Bahamian fundraiser in five minutes. Supporters transfer directly to
									your bank account.
								</p>
								<a class="pill-primary" href={resolve('start')}>Start your first ChipIn</a>
							</section>
						{:else}
							<OverdueNudgeBanner
								overdueCount={liveOverdue.count}
								overdueCents={liveOverdue.cents}
								pendingCount={livePendingCount}
							/>

							<HostAnalyticsPanel campaigns={analyticsCampaigns} />

							<ul class="campaign-list">
								{#each campaigns as c (c.slug)}
									<li class="campaign-card">
										<div class="card-top">
											{#if c.coverImage}
												<img
													class="thumb"
													src={c.coverImage}
													alt={c.coverAlt}
													width="96"
													height="72"
												/>
											{/if}
											<div class="card-title-block">
												<div class="card-badges">
													<StatusChip label={statusOf(c).label} tone={statusOf(c).tone} />
													{#if c.role === 'cohost'}
														<span class="cohost-pill">Co-host for {c.hostName}</span>
													{/if}
												</div>
												<h2>{c.title}</h2>
												<p class="status-note">{statusOf(c).note}</p>
											</div>
										</div>

										{#if c.reviewNote}
											<p class="review-note"><strong>Reviewer’s note:</strong> {c.reviewNote}</p>
										{/if}

										<div class="progress-wrap">
											<ProgressCoinBar received={c.received} goal={c.goal} showLabel={false} />
											<p class="figures tabular">
												<span>
													<strong>{money.format(c.received)}</strong> confirmed of {money.format(
														c.goal
													)}
												</span>
												<span class="pct">{pct(c.received, c.goal)}%</span>
											</p>
										</div>

										<div class="card-actions">
											<a class="pill-primary sm" href={resolve('/c/[slug]/host', { slug: c.slug })}>
												Review reports →
											</a>
											{#if isPublic(c)}
												<a class="pill-secondary sm" href={resolve('/c/[slug]', { slug: c.slug })}>
													Campaign page
												</a>
											{/if}
										</div>
									</li>
								{/each}
							</ul>
						{/if}

						{#if myPages.length > 0}
							<section class="team-card" aria-labelledby="team-heading">
								<p class="eyebrow">Supporter pages</p>
								<h2 id="team-heading">Your team pages</h2>
								<ul>
									{#each myPages as p (p.slug)}
										<li>
											<a href={resolve('/t/[slug]', { slug: p.slug })}>{p.title}</a>
											<span>
												for {p.campaignTitle} · {formatGoal(p.raisedCents)} of {formatGoal(
													p.goalCents
												)}{p.hidden ? ' · hidden by the host' : ''}
											</span>
										</li>
									{/each}
								</ul>
							</section>
						{/if}
					</div>

					<aside class="live-side">
						<HostProfileCard />
						<NotificationList />
						<HostVerification />
						<button type="button" class="signout-btn" onclick={signOut}>Sign out</button>
					</aside>
				</div>
			{/if}
		</div>
	{/if}
</main>

<SiteFooter />

<style>
	.host-page {
		background: var(--paper);
		padding-bottom: clamp(48px, 6vw, 80px);
	}

	.host-page.auth-mode {
		padding-bottom: 0;
	}

	/* ---- Hero ---- */
	.host-hero {
		border-bottom: 1px solid var(--line);
		background:
			radial-gradient(ellipse 65% 95% at 50% -15%, rgb(5 163 155 / 10%), transparent 70%),
			var(--paper);
		padding-block: clamp(30px, 4.5vw, 48px) clamp(24px, 3.5vw, 36px);
	}

	.hero-row {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-end;
		justify-content: space-between;
		gap: var(--space-4);
	}

	.eyebrow {
		margin: 0 0 var(--space-1);
		color: var(--aqua-deep);
		font-size: var(--text-xs);
		font-weight: 800;
		letter-spacing: 0.08em;
		text-transform: uppercase;
	}

	h1 {
		margin: 0 0 var(--space-2);
		font-size: clamp(1.9rem, 4vw, 2.75rem);
		line-height: 1.08;
	}

	.hero-lede {
		margin: 0;
		max-width: 56ch;
		color: var(--ink-60);
		font-size: var(--text-base);
		line-height: 1.55;
	}

	.hero-actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-3);
	}

	/* ---- Content ---- */
	.content {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-5);
		padding-top: clamp(24px, 3.5vw, 36px);
	}

	.live-grid {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-6);
	}

	@media (min-width: 920px) {
		.live-grid {
			grid-template-columns: minmax(0, 1.45fr) minmax(300px, 0.85fr);
			align-items: start;
		}
	}

	.live-main,
	.live-side {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-5);
	}

	/* ---- Campaign Cards ---- */
	.campaign-list {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-4);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.campaign-card {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-4);
		padding: clamp(20px, 3vw, 26px);
		border: 1px solid var(--line);
		border-radius: var(--radius-lg);
		background: var(--surface);
		box-shadow: var(--shadow-sm);
	}

	.card-top {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-start;
		gap: var(--space-4);
	}

	.thumb {
		width: 88px;
		height: 66px;
		flex: none;
		border-radius: var(--radius-md);
		object-fit: cover;
		background: var(--paper-2);
	}

	.card-title-block {
		flex: 1 1 220px;
		min-width: 0;
	}

	.card-badges {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px;
		margin-bottom: 6px;
	}

	.meta-tag {
		color: var(--ink-60);
		font-size: var(--text-xs);
		font-weight: 600;
	}

	.cohost-pill {
		padding: 3px 10px;
		border-radius: var(--radius-full);
		background: var(--aqua-tint);
		color: var(--aqua-deep);
		font-size: var(--text-xs);
		font-weight: 700;
	}

	.card-title-block h2 {
		margin: 0;
		font-size: clamp(1.15rem, 2.2vw, 1.35rem);
		line-height: 1.2;
	}

	.status-note {
		margin: 4px 0 0;
		color: var(--ink-60);
		font-size: var(--text-xs);
		line-height: 1.45;
	}

	.pending-badge {
		padding: 5px 12px;
		border-radius: var(--radius-full);
		background: var(--gold);
		color: var(--ink);
		font-size: var(--text-xs);
		font-weight: 800;
		white-space: nowrap;
	}

	.review-note {
		margin: 0;
		padding: var(--space-3) var(--space-4);
		border-left: 3px solid var(--gold);
		border-radius: 0 var(--radius-md) var(--radius-md) 0;
		background: var(--gold-tint);
		color: #3d3522;
		font-size: var(--text-xs);
		overflow-wrap: anywhere;
	}

	.progress-wrap {
		display: grid;
		gap: 6px;
	}

	.figures {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: var(--space-3);
		margin: 0;
		color: var(--ink-60);
		font-size: var(--text-xs);
	}

	.figures strong {
		color: var(--ink);
		font-size: var(--text-sm);
	}

	.pct {
		color: var(--aqua-deep);
		font-weight: 800;
	}

	.card-actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
		padding-top: var(--space-2);
		border-top: 1px solid var(--line);
	}

	/* ---- Team Pages & Empty / State Cards ---- */
	.team-card,
	.empty-card,
	.state-card {
		display: grid;
		gap: var(--space-3);
		padding: clamp(22px, 3.5vw, 32px);
		border: 1px solid var(--line);
		border-radius: var(--radius-lg);
		background: var(--surface);
	}

	.empty-card {
		justify-items: start;
	}

	.team-card h2,
	.empty-card h2,
	.state-card h2 {
		margin: 0;
		font-size: var(--text-lg);
	}

	.empty-card p,
	.state-card p {
		margin: 0;
		color: var(--ink-60);
		font-size: var(--text-sm);
	}

	.team-card ul {
		display: grid;
		gap: var(--space-3);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.team-card li {
		display: grid;
		gap: 2px;
		padding-top: var(--space-3);
		border-top: 1px solid var(--line);
	}

	.team-card li:first-child {
		padding-top: 0;
		border-top: 0;
	}

	.team-card li a {
		color: var(--ink);
		font-weight: 700;
		text-decoration: none;
	}

	.team-card li a:hover {
		color: var(--aqua-deep);
		text-decoration: underline;
	}

	.team-card li span {
		color: var(--ink-60);
		font-size: var(--text-xs);
	}

	/* ---- Pill Buttons ---- */
	.pill-primary,
	.pill-secondary,
	.pill-ghost {
		display: inline-flex;
		min-height: 48px;
		align-items: center;
		justify-content: center;
		padding: 0 22px;
		border: 1.5px solid transparent;
		border-radius: var(--radius-full);
		font-family: var(--font-body);
		font-size: var(--text-sm);
		font-weight: 700;
		text-decoration: none;
		white-space: nowrap;
		cursor: pointer;
		transition:
			background-color var(--dur-fast) var(--ease),
			border-color var(--dur-fast) var(--ease);
	}

	.pill-primary.sm,
	.pill-secondary.sm,
	.pill-ghost.sm {
		min-height: 42px;
		padding: 0 18px;
		font-size: var(--text-xs);
	}

	.pill-primary {
		background: var(--aqua-deep);
		color: white;
	}

	.pill-primary:hover {
		background: var(--aqua-press);
	}

	.pill-secondary {
		border-color: var(--border-strong);
		background: var(--paper);
		color: var(--ink);
	}

	.pill-secondary:hover {
		border-color: var(--aqua-deep);
		background: var(--aqua-tint);
	}

	.pill-ghost {
		background: transparent;
		color: var(--aqua-deep);
	}

	.pill-ghost:hover {
		background: var(--aqua-tint);
	}

	.signout-btn {
		justify-self: start;
		min-height: 40px;
		padding: 0 16px;
		border: 1px solid var(--border);
		border-radius: var(--radius-full);
		background: var(--surface);
		color: var(--ink-60);
		font-family: var(--font-body);
		font-size: var(--text-xs);
		font-weight: 700;
		cursor: pointer;
	}

	.signout-btn:hover {
		border-color: var(--ink);
		color: var(--ink);
	}
</style>
