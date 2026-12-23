<script lang="ts">
	/**
	 * Super Admin Platform Analytics & Live Activity Feed inside /admin.
	 *
	 * Displays platform-wide KPIs, island & category breakdowns, recent signups,
	 * recent campaigns, and recent transfer reports, plus a quick link to Vercel
	 * Web Analytics for anonymous visitor traffic.
	 */
	import { resolve } from '$app/paths';
	import { categoryLabel } from '#lib/categories.ts';
	import type { AdminPlatformOverview } from '#lib/backend/adminAnalytics.ts';
	import { CAMPAIGN_ISLANDS, type CampaignIsland } from '#lib/prototype/campaigns.ts';
	import { formatBsd } from '#lib/prototype/reports.ts';

	let {
		overview,
		loading = false,
		error = '',
		onrefresh
	}: {
		overview: AdminPlatformOverview | null;
		loading?: boolean;
		error?: string;
		onrefresh?: () => void | Promise<void>;
	} = $props();

	function islandName(code: string): string {
		return CAMPAIGN_ISLANDS[code as CampaignIsland] ?? code;
	}

	function shortWhen(iso: string): string {
		if (!iso) return '';
		return new Date(iso).toLocaleString('en-BS', {
			day: 'numeric',
			month: 'short',
			hour: 'numeric',
			minute: '2-digit'
		});
	}

	function statusLabel(status: string): string {
		return status.replace(/_/g, ' ');
	}

	const maxIslandCount = $derived(
		Math.max(1, ...(overview?.byIsland.map((r) => r.campaigns) ?? [1]))
	);
	const maxCategoryCount = $derived(
		Math.max(1, ...(overview?.byCategory.map((r) => r.campaigns) ?? [1]))
	);
</script>

<section class="analytics-wrap" aria-label="Super Admin platform analytics">
	<header class="analytics-head">
		<div>
			<p class="eyebrow">Super Admin · Platform pulse</p>
			<h2>ChipIn Overview &amp; Live Activity</h2>
			<p class="sub">
				Real-time host signups, campaign volume, confirmed BSD totals, and engagement across The
				Bahamas.
			</p>
		</div>
		<div class="head-actions">
			{#if onrefresh}
				<button type="button" class="btn-outline" onclick={onrefresh} disabled={loading}>
					{loading ? 'Refreshing…' : 'Refresh stats'}
				</button>
			{/if}
			<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- external Vercel Analytics dashboard -->
			<a
				class="btn-primary"
				href="https://vercel.com/nardog03hotmailcoms-projects/chipin/analytics"
				target="_blank"
				rel="noopener noreferrer"
			>
				Vercel Web Traffic ↗
			</a>
		</div>
	</header>

	{#if error && !overview}
		<div class="notice-card">
			<h3>Run the Super Admin SQL migration to activate live metrics</h3>
			<p>
				Paste <code>supabase/migrations/20261223000023_super_admin_analytics_and_alerts.sql</code>
				into your Supabase SQL Editor, then click <strong>Refresh stats</strong>.
			</p>
			<p class="err-detail">{error}</p>
		</div>
	{:else if overview}
		<div class="kpi-grid">
			<article class="kpi-card">
				<p class="kpi-label">Signed-up accounts</p>
				<p class="kpi-val tabular">{overview.totals.totalUsers.toLocaleString('en-US')}</p>
				<p class="kpi-sub">
					<span class="pill-aqua">+{overview.totals.newUsers7d} last 7 days</span>
				</p>
			</article>

			<article class="kpi-card">
				<p class="kpi-label">Campaigns</p>
				<p class="kpi-val tabular">{overview.totals.totalCampaigns.toLocaleString('en-US')}</p>
				<p class="kpi-sub">
					{overview.totals.activeCampaigns} live · {overview.totals.pendingReviewCampaigns} waiting review
				</p>
			</article>

			<article class="kpi-card highlight">
				<p class="kpi-label">Host-confirmed total</p>
				<p class="kpi-val tabular">{formatBsd(overview.totals.totalConfirmedCents)}</p>
				<p class="kpi-sub">
					{overview.totals.confirmedReports} confirmed {overview.totals.confirmedReports === 1
						? 'transfer'
						: 'transfers'}
				</p>
			</article>

			<article class="kpi-card">
				<p class="kpi-label">Donor-reported total</p>
				<p class="kpi-val tabular">{formatBsd(overview.totals.totalReportedCents)}</p>
				<p class="kpi-sub">
					{overview.totals.pendingReports} awaiting host confirmation
				</p>
			</article>

			<article class="kpi-card">
				<p class="kpi-label">Campaign page views</p>
				<p class="kpi-val tabular">{overview.totals.totalViews.toLocaleString('en-US')}</p>
				<p class="kpi-sub">Privacy-safe views across all fundraisers</p>
			</article>

			<article class="kpi-card">
				<p class="kpi-label">Share clicks</p>
				<p class="kpi-val tabular">{overview.totals.totalShares.toLocaleString('en-US')}</p>
				<p class="kpi-sub">WhatsApp, Facebook &amp; copy-link shares</p>
			</article>
		</div>

		<div class="split-bars">
			<section class="panel" aria-labelledby="by-island-h">
				<h3 id="by-island-h">By island</h3>
				{#if overview.byIsland.length === 0}
					<p class="empty">No campaigns yet.</p>
				{:else}
					<ul class="bar-list">
						{#each overview.byIsland as row (row.island)}
							<li>
								<div class="bar-meta">
									<strong>{islandName(row.island)}</strong>
									<span class="tabular">
										{row.campaigns}
										{row.campaigns === 1 ? 'campaign' : 'campaigns'} · {formatBsd(
											row.confirmedCents
										)}
									</span>
								</div>
								<div class="bar-track">
									<div
										class="bar-fill aqua"
										style:width={`${Math.max(8, Math.round((row.campaigns / maxIslandCount) * 100))}%`}
									></div>
								</div>
							</li>
						{/each}
					</ul>
				{/if}
			</section>

			<section class="panel" aria-labelledby="by-cat-h">
				<h3 id="by-cat-h">By cause</h3>
				{#if overview.byCategory.length === 0}
					<p class="empty">No campaigns yet.</p>
				{:else}
					<ul class="bar-list">
						{#each overview.byCategory as row (row.category)}
							<li>
								<div class="bar-meta">
									<strong>{categoryLabel(row.category)}</strong>
									<span class="tabular">
										{row.campaigns}
										{row.campaigns === 1 ? 'campaign' : 'campaigns'} · {formatBsd(
											row.confirmedCents
										)}
									</span>
								</div>
								<div class="bar-track">
									<div
										class="bar-fill gold"
										style:width={`${Math.max(8, Math.round((row.campaigns / maxCategoryCount) * 100))}%`}
									></div>
								</div>
							</li>
						{/each}
					</ul>
				{/if}
			</section>
		</div>

		<div class="feed-grid">
			<section class="panel" aria-labelledby="recent-signups-h">
				<h3 id="recent-signups-h">Recent signups</h3>
				{#if overview.recentSignups.length === 0}
					<p class="empty">No signups recorded yet.</p>
				{:else}
					<ul class="feed-list">
						{#each overview.recentSignups as u (u.id)}
							<li>
								<p class="feed-main">
									<strong>{u.displayName || u.email || 'New user'}</strong>
									{#if u.displayName && u.email}
										<span class="feed-muted">{u.email}</span>
									{/if}
								</p>
								<p class="feed-time">{shortWhen(u.createdAt)}</p>
							</li>
						{/each}
					</ul>
				{/if}
			</section>

			<section class="panel" aria-labelledby="recent-campaigns-h">
				<h3 id="recent-campaigns-h">Recent campaigns</h3>
				{#if overview.recentCampaigns.length === 0}
					<p class="empty">No campaigns created yet.</p>
				{:else}
					<ul class="feed-list">
						{#each overview.recentCampaigns as c (c.id)}
							<li>
								<p class="feed-main">
									<a href={resolve('/c/[slug]', { slug: c.slug })}>{c.title}</a>
									<span class="status-tag">{statusLabel(c.status)}</span>
								</p>
								<p class="feed-time tabular">
									{c.hostName} · {formatBsd(c.attestedCents)} of {formatBsd(c.goalCents)} · {shortWhen(
										c.createdAt
									)}
								</p>
							</li>
						{/each}
					</ul>
				{/if}
			</section>

			<section class="panel" aria-labelledby="recent-reports-h">
				<h3 id="recent-reports-h">Recent transfer reports</h3>
				{#if overview.recentReports.length === 0}
					<p class="empty">No transfers reported yet.</p>
				{:else}
					<ul class="feed-list">
						{#each overview.recentReports as r (r.id)}
							<li>
								<p class="feed-main">
									<strong class="tabular">{formatBsd(r.reportedCents)}</strong>
									<span>from {r.donorName}</span>
									<span class="status-tag">{statusLabel(r.status)}</span>
								</p>
								<p class="feed-time">
									<a href={resolve('/c/[slug]', { slug: r.campaignSlug })}>{r.campaignTitle}</a> · {shortWhen(
										r.createdAt
									)}
								</p>
							</li>
						{/each}
					</ul>
				{/if}
			</section>
		</div>
	{:else}
		<div class="panel">
			<p class="empty">Loading platform metrics…</p>
		</div>
	{/if}
</section>

<style>
	.analytics-wrap {
		display: grid;
		gap: var(--space-5);
	}

	.analytics-head {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-end;
		justify-content: space-between;
		gap: var(--space-4);
	}

	.eyebrow {
		margin: 0 0 4px;
		color: var(--aqua-deep);
		font-size: var(--text-xs);
		font-weight: 800;
		letter-spacing: 0.08em;
		text-transform: uppercase;
	}

	h2 {
		margin: 0 0 4px;
		font-size: clamp(1.35rem, 2.5vw, 1.75rem);
		letter-spacing: -0.02em;
	}

	.sub {
		margin: 0;
		color: var(--ink-60);
		font-size: var(--text-sm);
	}

	.head-actions {
		display: flex;
		flex-wrap: wrap;
		gap: 10px;
	}

	.btn-outline,
	.btn-primary {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		min-height: 40px;
		padding: 0 16px;
		border-radius: var(--radius-full);
		font-family: var(--font-body);
		font-size: var(--text-xs);
		font-weight: 800;
		text-decoration: none;
		cursor: pointer;
	}

	.btn-outline {
		border: 1px solid var(--border-strong);
		background: var(--surface);
		color: var(--ink);
	}

	.btn-outline:hover:not(:disabled) {
		border-color: var(--aqua);
		background: var(--aqua-tint);
		color: var(--aqua-deep);
	}

	.btn-primary {
		border: 0;
		background: var(--aqua-deep);
		color: white;
	}

	.btn-primary:hover {
		background: var(--ink);
		color: white;
	}

	.kpi-grid {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(195px, 1fr));
		gap: var(--space-3);
	}

	.kpi-card {
		display: grid;
		gap: 6px;
		padding: var(--space-4);
		border: 1px solid var(--line);
		border-radius: var(--radius-md);
		background: var(--surface);
		box-shadow: var(--shadow-sm);
	}

	.kpi-card.highlight {
		border-color: #b8dfda;
		background: linear-gradient(145deg, #f0fbf9 0%, #fffaf0 100%);
	}

	.kpi-label {
		margin: 0;
		color: var(--ink-60);
		font-size: var(--text-xs);
		font-weight: 700;
		text-transform: uppercase;
		letter-spacing: 0.05em;
	}

	.kpi-val {
		margin: 0;
		color: var(--ink);
		font-family: var(--font-display);
		font-size: clamp(1.45rem, 2.4vw, 1.85rem);
		font-weight: 800;
		line-height: 1.1;
	}

	.kpi-sub {
		margin: 0;
		color: var(--ink-60);
		font-size: var(--text-xs);
		line-height: 1.4;
	}

	.pill-aqua {
		display: inline-block;
		padding: 2px 8px;
		border-radius: var(--radius-full);
		background: var(--aqua-tint);
		color: var(--aqua-deep);
		font-weight: 700;
	}

	.split-bars {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
		gap: var(--space-4);
	}

	.feed-grid {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(290px, 1fr));
		gap: var(--space-4);
	}

	.panel,
	.notice-card {
		display: grid;
		align-content: start;
		gap: var(--space-3);
		padding: var(--space-5);
		border: 1px solid var(--line);
		border-radius: var(--radius-lg);
		background: var(--surface);
		box-shadow: var(--shadow-sm);
	}

	.notice-card {
		background: var(--gold-tint);
		border-color: #e6c989;
	}

	.notice-card h3,
	.panel h3 {
		margin: 0;
		font-size: var(--text-md);
	}

	.notice-card p {
		margin: 0;
		font-size: var(--text-sm);
		line-height: 1.5;
	}

	.err-detail {
		color: var(--ink-60);
		font-family: var(--font-mono);
		font-size: var(--text-xs) !important;
	}

	.empty {
		margin: 0;
		color: var(--ink-60);
		font-size: var(--text-sm);
	}

	.bar-list,
	.feed-list {
		display: grid;
		gap: var(--space-3);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.bar-meta {
		display: flex;
		justify-content: space-between;
		gap: var(--space-2);
		margin-bottom: 5px;
		font-size: var(--text-xs);
	}

	.bar-meta span {
		color: var(--ink-60);
	}

	.bar-track {
		height: 8px;
		border-radius: var(--radius-full);
		background: var(--paper-2);
		overflow: hidden;
	}

	.bar-fill {
		height: 100%;
		border-radius: var(--radius-full);
	}

	.bar-fill.aqua {
		background: linear-gradient(90deg, var(--aqua-deep), var(--aqua));
	}

	.bar-fill.gold {
		background: linear-gradient(90deg, #d9971a, var(--gold));
	}

	.feed-list li {
		display: grid;
		gap: 3px;
		padding-bottom: var(--space-3);
		border-bottom: 1px solid var(--line);
	}

	.feed-list li:last-child {
		padding-bottom: 0;
		border-bottom: 0;
	}

	.feed-main {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 6px;
		margin: 0;
		font-size: var(--text-sm);
		line-height: 1.35;
	}

	.feed-main a,
	.feed-time a {
		color: var(--aqua-deep);
		font-weight: 700;
		text-decoration: none;
	}

	.feed-main a:hover,
	.feed-time a:hover {
		text-decoration: underline;
	}

	.feed-muted {
		color: var(--ink-60);
		font-size: var(--text-xs);
	}

	.feed-time {
		margin: 0;
		color: var(--ink-60);
		font-size: var(--text-xs);
	}

	.status-tag {
		padding: 2px 8px;
		border-radius: var(--radius-full);
		background: var(--paper-2);
		color: var(--ink);
		font-size: 0.68rem;
		font-weight: 700;
		text-transform: capitalize;
	}
</style>
