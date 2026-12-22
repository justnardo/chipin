<script lang="ts">
	import { browser } from '$app/env';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import AttestationRow from '#lib/components/AttestationRow.svelte';
	import SiteFooter from '#lib/components/SiteFooter.svelte';
	import SiteHeader from '#lib/components/SiteHeader.svelte';
	import ProgressCoinBar from '#lib/components/ProgressCoinBar.svelte';
	import ShareButtons from '#lib/components/ShareButtons.svelte';
	import SupportWall from '#lib/components/SupportWall.svelte';
	import UpdateFeed from '#lib/components/UpdateFeed.svelte';
	import HostSignIn from '#lib/components/HostSignIn.svelte';
	import HostInsightsCard from '#lib/components/HostInsightsCard.svelte';
	import ManageCampaignCard from '#lib/components/ManageCampaignCard.svelte';
	import ScreenshotChecks from '#lib/components/ScreenshotChecks.svelte';
	import CohostsCard from '#lib/components/CohostsCard.svelte';
	import TeamPagesCard from '#lib/components/TeamPagesCard.svelte';
	import OverdueNudgeBanner from '#lib/components/OverdueNudgeBanner.svelte';
	import VerificationWalkthrough from '#lib/components/VerificationWalkthrough.svelte';
	import WhatsAppToolkit from '#lib/components/WhatsAppToolkit.svelte';
	import { countOverduePending, type HostNudgeTarget } from '#lib/hostNudges.ts';
	import {
		campaignAttestedCents,
		formatBsd,
		unmatchedCents,
		type HostAction
	} from '#lib/prototype/reports.ts';
	import {
		dataMode,
		hostSignOut,
		loadCampaignInsights,
		loadHostCampaign,
		loadUpdates,
		recordCampaignSignal,
		runHostAction,
		type CampaignInsights,
		type CampaignView,
		type ReportView
	} from '#lib/data/index.ts';

	const live = dataMode === 'live';

	let campaign = $state<CampaignView | null>(null);
	let reports = $state<ReportView[]>([]);
	let insights = $state<CampaignInsights>({ views: 0, shares: 0 });
	let updateCount = $state(0);
	let manageEditing = $state(false);
	let access = $state<'loading' | 'ok' | 'signed_out' | 'not_yours' | 'missing' | 'error'>(
		'loading'
	);

	function openManageEdit() {
		manageEditing = true;
	}

	type ReportFilter = 'all' | 'pending' | 'confirmed' | 'other';
	let filter = $state<ReportFilter>('all');

	const slug = $derived(page.params.slug ?? '');

	async function load(wanted: string) {
		try {
			const result = await loadHostCampaign(wanted);
			if (wanted !== slug) return;
			access = result.state;
			campaign = result.state === 'ok' ? result.campaign : null;
			reports = result.state === 'ok' ? result.reports : [];
			if (result.state === 'ok') {
				void loadCampaignInsights(wanted, result.campaign.id).then((data) => {
					if (wanted === slug) insights = data;
				});
				void loadUpdates({ slug: wanted, campaignId: result.campaign.id })
					.then((list) => {
						if (wanted === slug) updateCount = list.length;
					})
					.catch(() => {});
			}
		} catch {
			access = 'error';
		}
	}

	function recordHostShare() {
		if (!campaign) return;
		recordCampaignSignal(campaign.slug, 'share');
		insights = { ...insights, shares: insights.shares + 1 };
	}

	function jumpToSection(target: HostNudgeTarget) {
		if (!browser) return;
		if (target === 'inbox' && pendingCount > 0) {
			filter = 'pending';
		}
		const id =
			target === 'inbox' ? 'inbox-heading' : target === 'updates' ? 'host-updates' : 'host-toolkit';
		document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
	}

	$effect(() => {
		if (!browser) return;
		access = 'loading';
		filter = 'all';
		insights = { views: 0, shares: 0 };
		updateCount = 0;
		void load(slug);
	});

	async function signOut() {
		await hostSignOut();
		campaign = null;
		reports = [];
		access = 'signed_out';
	}

	const baselineReceivedCents = $derived(!live && campaign?.slug === 'rainbow' ? 524_000 : 0);

	/** Live: the server's attested total. Prototype: summed from this browser's reports. */
	const receivedCents = $derived(
		live ? (campaign?.attestedCents ?? 0) : baselineReceivedCents + campaignAttestedCents(reports)
	);

	const goalPercent = $derived(
		campaign?.goalCents ? Math.min(100, Math.round((receivedCents / campaign.goalCents) * 100)) : 0
	);

	const pendingReports = $derived(
		reports.filter((r) => r.status === 'submitted' || r.status === 'clarification_requested')
	);
	const confirmedReports = $derived(
		reports.filter((r) => r.status === 'marked_received' || r.status === 'partially_matched')
	);
	const otherReports = $derived(
		reports.filter((r) => r.status === 'marked_not_found' || r.status === 'confirmation_voided')
	);
	const pendingCount = $derived(pendingReports.length);
	const overdueStats = $derived(
		countOverduePending(reports, campaign?.receivingAccounts[0]?.bankId || 'other')
	);

	const visibleReports = $derived(
		filter === 'pending'
			? pendingReports
			: filter === 'confirmed'
				? confirmedReports
				: filter === 'other'
					? otherReports
					: reports
	);

	/** Money a donor reported that the host has not accounted for either way. */
	const unaccountedCents = $derived(
		reports
			.filter((r) => r.status !== 'marked_not_found')
			.reduce((sum, r) => sum + unmatchedCents(r), 0)
	);

	async function handleAction(id: string, action: HostAction, key: string): Promise<string> {
		if (!campaign) return 'Campaign not found.';
		const result = await runHostAction(campaign, id, action, key);
		if (result.error) return result.error;
		if (result.reports) reports = result.reports;
		// Refresh the public total the server now holds (and the list, if the
		// post-save refresh failed).
		if (live) void load(campaign.slug);
		return '';
	}
</script>

<svelte:head>
	<title>Host dashboard | {campaign?.title ?? 'Campaign'}</title>
	<meta name="description" content="ChipIn host dashboard: review reported transfers." />
	<meta name="robots" content="noindex,nofollow" />
</svelte:head>

<SiteHeader
	links={campaign
		? [
				{ label: 'Campaign', href: resolve('/c/[slug]', { slug: campaign.slug }) },
				{ label: 'Chip-in flow', href: resolve('/c/[slug]/chip-in', { slug: campaign.slug }) }
			]
		: []}
	showStartAction={false}
/>

<main class="cockpit-page">
	<div class="shell cockpit-shell">
		{#if access === 'loading'}
			<div class="state-card" role="status">
				<p>Loading host dashboard…</p>
			</div>
		{:else if access === 'signed_out'}
			<div class="signin-wrap">
				<HostSignIn onsignedin={() => load(slug)} />
			</div>
		{:else if access === 'error'}
			<section class="state-card">
				<h2>Could not load your dashboard</h2>
				<p>Check your connection and reload the page.</p>
			</section>
		{:else if access === 'not_yours'}
			<section class="state-card">
				<h2>Not on this account</h2>
				<p>You are signed in, but this campaign belongs to a different host account.</p>
				<button type="button" class="pill-secondary" onclick={signOut}>
					Sign in with a different email
				</button>
			</section>
		{:else if !campaign}
			<section class="state-card">
				<h2>Campaign not found</h2>
				{#if live}
					<p>Check your host link or return to your fundraisers list.</p>

					<a class="pill-primary" href={resolve('host')}>Back to your fundraisers</a>
				{:else}
					<p>This campaign could not be found.</p>

					<a class="pill-primary" href={resolve('start')}>Start a ChipIn</a>
				{/if}
			</section>
		{:else}
			<nav class="crumb" aria-label="Breadcrumb">
				<a href={resolve('host')}>
					<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M12.5 5 7.5 10l5 5"></path></svg>
					Your fundraisers
				</a>
				<span aria-hidden="true">/</span>
				<span>Host dashboard</span>
			</nav>

			<header class="cockpit-head">
				<div class="head-identity">
					{#if campaign.coverImage}
						<img class="head-thumb" src={campaign.coverImage} alt="" width="72" height="54" />
					{/if}
					<div class="head-text">
						<p class="eyebrow">Host cockpit · 0% platform fee</p>
						<h1>{campaign.title}</h1>
						<p class="head-lede">
							Confirm what actually arrived in your bank. Public progress moves only when you mark a
							transfer received.
						</p>
					</div>
				</div>

				<div class="head-actions">
					{#if campaign.role !== 'cohost' && campaign.status !== 'withdrawn' && campaign.status !== 'closed' && (live || campaign.source === 'session')}
						<button type="button" class="pill-secondary sm" onclick={openManageEdit}>
							Edit fundraiser
						</button>
					{/if}
					<a class="pill-secondary sm" href={resolve('/c/[slug]', { slug: campaign.slug })}>
						View campaign page
					</a>
					{#if !live}
						<a class="pill-primary sm" href={resolve('/c/[slug]/chip-in', { slug: campaign.slug })}>
							Chip-in flow
						</a>
					{:else}
						<button type="button" class="pill-ghost sm" onclick={signOut}>Sign out</button>
					{/if}
				</div>
			</header>

			{#if live && campaign.id && campaign.role === 'cohost'}
				<p class="role-note">
					You’re a co-host on this fundraiser. You can confirm incoming transfers, post updates, and
					reply to supporter notes.
				</p>
			{/if}

			<section class="kpi-grid" aria-label="Progress summary">
				<div class="kpi-card primary-kpi">
					<div class="kpi-top">
						<p class="kpi-label">Marked received</p>
						<span class="pct-pill tabular">{goalPercent}%</span>
					</div>
					<p class="kpi-amount tabular">{formatBsd(receivedCents)}</p>
					<ProgressCoinBar
						received={receivedCents / 100}
						goal={campaign.goalCents / 100}
						showLabel={false}
					/>
					<p class="kpi-sub tabular">of {formatBsd(campaign.goalCents)} goal</p>
				</div>

				<div class="kpi-card" class:attention={pendingCount > 0}>
					<p class="kpi-label">Waiting on you</p>
					<p class="kpi-big tabular">{pendingCount}</p>
					<p class="kpi-sub">
						{#if pendingCount > 0}
							report{pendingCount === 1 ? '' : 's'} to verify against your bank statement
						{:else}
							All caught up — no transfers waiting
						{/if}
					</p>
				</div>

				<div class="kpi-card">
					{#if unaccountedCents > 0}
						<p class="kpi-label">Unaccounted reported</p>
						<p class="kpi-big tabular">{formatBsd(unaccountedCents)}</p>
						<p class="kpi-sub">Reported by donors but not yet confirmed either way</p>
					{:else}
						<p class="kpi-label">Confirmed transfers</p>
						<p class="kpi-big tabular">{confirmedReports.length}</p>
						<p class="kpi-sub">
							{confirmedReports.length === 1 ? 'transfer' : 'transfers'} marked received in this view
						</p>
					{/if}
				</div>
			</section>

			<OverdueNudgeBanner
				overdueCount={overdueStats.count}
				overdueCents={overdueStats.cents}
				{pendingCount}
				onreview={() => jumpToSection('inbox')}
			/>

			<HostInsightsCard
				views={insights.views}
				shares={insights.shares}
				{pendingCount}
				overdueCount={overdueStats.count}
				confirmedCount={confirmedReports.length}
				{receivedCents}
				goalCents={campaign.goalCents}
				{updateCount}
				toolkitAvailable={!live ||
					Boolean(campaign.id && (campaign.status === 'active' || campaign.status === 'goal_met'))}
				onjump={jumpToSection}
			/>

			<section class="inbox-section" aria-labelledby="inbox-heading">
				<div class="inbox-head">
					<div>
						<p class="eyebrow">Verification queue</p>
						<h2 id="inbox-heading">Reported transfers</h2>
					</div>

					<div class="inbox-controls">
						<VerificationWalkthrough />
						{#if reports.length > 0}
							<div class="filter-pills" role="group" aria-label="Filter reported transfers">
								<button
									type="button"
									class="filter-pill"
									class:active={filter === 'all'}
									aria-pressed={filter === 'all'}
									onclick={() => (filter = 'all')}
									>All <span class="tabular">{reports.length}</span></button
								>

								<button
									type="button"
									class="filter-pill"
									class:active={filter === 'pending'}
									aria-pressed={filter === 'pending'}
									onclick={() => (filter = 'pending')}
								>
									Waiting <span class="tabular">{pendingCount}</span>
								</button>
								<button
									type="button"
									class="filter-pill"
									class:active={filter === 'confirmed'}
									aria-pressed={filter === 'confirmed'}
									onclick={() => (filter = 'confirmed')}
								>
									Confirmed <span class="tabular">{confirmedReports.length}</span>
								</button>
								{#if otherReports.length > 0}
									<button
										type="button"
										class="filter-pill"
										class:active={filter === 'other'}
										aria-pressed={filter === 'other'}
										onclick={() => (filter = 'other')}
									>
										Closed / not found <span class="tabular">{otherReports.length}</span>
									</button>
								{/if}
							</div>
						{/if}
					</div>
				</div>

				{#if reports.length === 0}
					<div class="empty-inbox">
						{#if live}
							<p>No transfer reports yet. Share your campaign link on WhatsApp to get started.</p>
						{:else}
							<p>
								No transfer reports in this browser yet. Run the chip-in walkthrough to test
								confirming a gift.
							</p>
							<a
								class="pill-primary sm"
								href={resolve('/c/[slug]/chip-in', { slug: campaign.slug })}
							>
								View the chip-in page →
							</a>
						{/if}
					</div>
				{:else if visibleReports.length === 0}
					<div class="empty-inbox">
						<p>No transfers in this filter.</p>

						<button type="button" class="pill-secondary sm" onclick={() => (filter = 'all')}
							>Show all {reports.length} reports</button
						>
					</div>
				{:else}
					<div class="report-list">
						{#each visibleReports as report (report.id)}
							<div class="report-wrap">
								{#if live}
									{#if report.donorName}
										<p class="donor">From {report.donorName}</p>
									{/if}
									<ScreenshotChecks {report} />
								{/if}
								<AttestationRow
									{report}
									{live}
									campaignTitle={campaign.title}
									campaignUrl={browser
										? `${window.location.origin}${resolve('/c/[slug]', { slug: campaign.slug })}`
										: `https://www.chipin242.com${resolve('/c/[slug]', { slug: campaign.slug })}`}
									donorName={report.donorName ?? ''}
									recipientBankId={report.recipientBankId ||
										campaign.receivingAccounts[0]?.bankId ||
										'other'}
									statusHref={report.statusToken
										? resolve('/c/[slug]/status/[token]', {
												slug: campaign.slug,
												token: report.statusToken
											})
										: ''}
									onattest={(action, key) => handleAction(report.id, action, key)}
								/>
							</div>
						{/each}
					</div>
				{/if}
			</section>

			{#if !live}
				<section class="share-card" id="host-toolkit" aria-labelledby="quick-share-heading">
					<div>
						<p class="eyebrow">Spread the word</p>
						<h2 id="quick-share-heading">Share your campaign link</h2>
						<p class="share-copy">
							Most early gifts come from family, church, and community WhatsApp groups.
						</p>
					</div>
					<ShareButtons
						url={resolve('/c/[slug]', { slug: campaign.slug })}
						message={`${campaign.title}: chip in here`}
						emphasis
						onshare={recordHostShare}
					/>
				</section>
			{/if}

			<div class="tools">
				{#if live && campaign.id && (campaign.status === 'active' || campaign.status === 'goal_met')}
					<div id="host-toolkit">
						<WhatsAppToolkit {campaign} onshare={recordHostShare} />
					</div>
				{/if}

				{#if live && campaign.id}
					<CohostsCard
						campaignId={campaign.id}
						campaignTitle={campaign.title}
						isOwner={campaign.role !== 'cohost'}
					/>
					<TeamPagesCard
						campaignId={campaign.id}
						campaignSlug={campaign.slug}
						campaignTitle={campaign.title}
						allowed={campaign.allowTeamPages === true}
						isOwner={campaign.role !== 'cohost'}
						onchange={(on) => {
							if (campaign) campaign = { ...campaign, allowTeamPages: on };
						}}
					/>
				{/if}
			</div>

			{#if campaign.role !== 'cohost'}
				<ManageCampaignCard
					{campaign}
					bind:editing={manageEditing}
					onupdate={(updated) => {
						campaign = updated;
					}}
					onstatuschange={(nextStatus) => {
						if (campaign) campaign = { ...campaign, status: nextStatus };
					}}
					ondelete={() => goto(resolve('host'))}
				/>
			{/if}

			<div id="host-updates">
				<UpdateFeed
					campaignSlug={campaign.slug}
					campaignId={live ? campaign.id : undefined}
					isHost
					oncountchange={(count) => (updateCount = count)}
				/>
			</div>
			<SupportWall
				campaignSlug={campaign.slug}
				campaignId={live ? campaign.id : undefined}
				isHost
				hostName={campaign.hostName}
				hostAvatar={campaign.hostAvatar}
				hostKind={campaign.hostKind}
			/>
		{/if}
	</div>
</main>

<SiteFooter />

<style>
	.cockpit-page {
		background: var(--paper);
		padding-block: clamp(20px, 3vw, 32px) clamp(48px, 6vw, 80px);
	}

	.cockpit-shell {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-6);
		max-width: 960px;
	}

	/* ---- Breadcrumb & Header ---- */
	.crumb {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px;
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

	.cockpit-head {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-start;
		justify-content: space-between;
		gap: var(--space-4);
		padding: clamp(20px, 3vw, 28px);
		border: 1px solid var(--line);
		border-radius: var(--radius-lg);
		background: var(--surface);
		box-shadow: var(--shadow-sm);
	}

	.head-identity {
		display: flex;
		align-items: flex-start;
		gap: var(--space-4);
		flex: 1 1 320px;
		min-width: 0;
	}

	.head-thumb {
		width: 76px;
		height: 58px;
		flex: none;
		border-radius: var(--radius-md);
		object-fit: cover;
		background: var(--paper-2);
	}

	.head-text {
		min-width: 0;
	}

	.eyebrow {
		margin: 0 0 4px;
		color: var(--aqua-deep);
		font-size: var(--text-xs);
		font-weight: 800;
		letter-spacing: 0.08em;
		text-transform: uppercase;
	}

	h1 {
		margin: 0 0 6px;
		font-size: clamp(1.45rem, 3vw, 2rem);
		line-height: 1.12;
	}

	.head-lede {
		margin: 0;
		max-width: 56ch;
		color: var(--ink-60);
		font-size: var(--text-sm);
		line-height: 1.5;
	}

	.head-actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}

	.role-note {
		margin: 0;
		padding: var(--space-3) var(--space-4);
		border-left: 3px solid var(--aqua-deep);
		border-radius: 0 var(--radius-md) var(--radius-md) 0;
		color: var(--ink);
		background: var(--aqua-tint);
		font-size: var(--text-sm);
		font-weight: 600;
	}

	/* ---- KPI Grid ---- */
	.kpi-grid {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-4);
	}

	@media (min-width: 720px) {
		.kpi-grid {
			grid-template-columns: minmax(0, 1.35fr) repeat(2, minmax(0, 1fr));
		}
	}

	.kpi-card {
		display: grid;
		align-content: start;
		gap: 8px;
		padding: var(--space-5);
		border: 1px solid var(--line);
		border-radius: var(--radius-lg);
		background: var(--surface);
		box-shadow: var(--shadow-sm);
	}

	.kpi-card.attention {
		border-color: rgb(242 176 30 / 45%);
		background: var(--gold-tint);
	}

	.kpi-top {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2);
	}

	.kpi-label {
		margin: 0;
		color: var(--ink-60);
		font-size: var(--text-xs);
		font-weight: 700;
		text-transform: uppercase;
		letter-spacing: 0.05em;
	}

	.pct-pill {
		padding: 3px 9px;
		border-radius: var(--radius-full);
		background: var(--aqua-tint);
		color: var(--aqua-deep);
		font-size: 11px;
		font-weight: 800;
	}

	.kpi-amount,
	.kpi-big {
		margin: 0;
		font-family: var(--font-display);
		font-size: clamp(1.65rem, 3vw, 2.1rem);
		font-weight: 800;
		line-height: 1.05;
		color: var(--ink);
	}

	.kpi-sub {
		margin: 0;
		color: var(--ink-60);
		font-size: var(--text-xs);
		line-height: 1.45;
	}

	/* ---- Inbox Section ---- */
	.inbox-section {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-4);
	}

	.inbox-head {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-end;
		justify-content: space-between;
		gap: var(--space-3);
	}

	.inbox-controls {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 10px;
	}

	h2 {
		margin: 0;
		font-size: clamp(1.25rem, 2.4vw, 1.55rem);
	}

	.filter-pills {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}

	.filter-pill {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		min-height: 36px;
		padding: 0 13px;
		border: 1px solid var(--border);
		border-radius: var(--radius-full);
		background: var(--surface);
		color: var(--ink);
		font-family: var(--font-body);
		font-size: var(--text-xs);
		font-weight: 700;
		cursor: pointer;
	}

	.filter-pill span {
		padding: 1px 6px;
		border-radius: var(--radius-full);
		background: var(--paper-2);
		font-size: 11px;
	}

	.filter-pill.active {
		border-color: var(--ink);
		background: var(--ink);
		color: var(--paper);
	}

	.filter-pill.active span {
		background: rgb(251 247 238 / 18%);
		color: var(--paper);
	}

	.report-list {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-4);
	}

	.report-wrap {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-2);
	}

	.donor {
		margin: 0;
		color: var(--ink-60);
		font-size: var(--text-sm);
		font-weight: 700;
	}

	.empty-inbox {
		display: grid;
		justify-items: center;
		gap: var(--space-3);
		padding: clamp(28px, 4vw, 44px) var(--space-5);
		border: 1px dashed var(--border-strong);
		border-radius: var(--radius-lg);
		background: var(--surface);
		text-align: center;
	}

	.empty-inbox p {
		margin: 0;
		max-width: 46ch;
		color: var(--ink-60);
		font-size: var(--text-sm);
	}

	/* ---- Share & Tools ---- */
	.share-card {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-4);
		padding: clamp(20px, 3vw, 28px);
		border: 1px solid var(--line);
		border-radius: var(--radius-lg);
		background: var(--surface);
	}

	.share-copy {
		margin: 4px 0 0;
		color: var(--ink-60);
		font-size: var(--text-sm);
	}

	.tools {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-5);
	}

	.tools:empty {
		display: none;
	}

	/* ---- State / Sign-in ---- */
	.state-card {
		display: grid;
		justify-items: start;
		gap: var(--space-3);
		padding: clamp(24px, 4vw, 36px);
		border: 1px solid var(--line);
		border-radius: var(--radius-lg);
		background: var(--surface);
	}

	.state-card p {
		margin: 0;
		color: var(--ink-60);
		font-size: var(--text-sm);
	}

	.signin-wrap {
		max-width: 560px;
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
		border-color: var(--border);
		background: transparent;
		color: var(--ink-60);
	}

	.pill-ghost:hover {
		border-color: var(--ink);
		color: var(--ink);
	}
</style>
