<script lang="ts">
	/**
	 * Super Admin platform analytics inside /admin: headline numbers with trend
	 * lines, daily activity, the look → share → give funnel, where campaigns
	 * sit, island and cause breakdowns, and the live activity feed.
	 *
	 * Every number comes from owner-only RPCs that also need an authenticator
	 * session (public.is_admin()), so nobody else can load this data.
	 */
	import { resolve } from '$app/paths';
	import { categoryLabel } from '#lib/categories.ts';
	import type { AdminPlatformOverview, AdminPlatformTrends } from '#lib/backend/adminAnalytics.ts';
	import { CAMPAIGN_ISLANDS, type CampaignIsland } from '#lib/prototype/campaigns.ts';
	import { formatBsd } from '#lib/prototype/reports.ts';
	import { compactNumber, groupStatuses, periodChange, stepRate } from '#lib/adminCharts.ts';
	import Sparkline from '#lib/components/admin/Sparkline.svelte';
	import TrendChart from '#lib/components/admin/TrendChart.svelte';
	import FunnelChart from '#lib/components/admin/FunnelChart.svelte';
	import StatusBar from '#lib/components/admin/StatusBar.svelte';

	let {
		overview,
		trends = null,
		range = 30,
		loading = false,
		error = '',
		trendsError = '',
		onrefresh,
		onrange
	}: {
		overview: AdminPlatformOverview | null;
		trends?: AdminPlatformTrends | null;
		range?: number;
		loading?: boolean;
		error?: string;
		trendsError?: string;
		onrefresh?: () => void | Promise<void>;
		onrange?: (days: number) => void;
	} = $props();

	const RANGES = [7, 30, 90];

	type Metric = 'views' | 'shares' | 'signups' | 'reports' | 'reportedCents' | 'campaigns';
	const METRICS: { key: Metric; label: string; tab: string; money?: boolean }[] = [
		{ key: 'views', label: 'Page views', tab: 'Views' },
		{ key: 'shares', label: 'Shares', tab: 'Shares' },
		{ key: 'signups', label: 'New accounts', tab: 'Signups' },
		{ key: 'campaigns', label: 'Campaigns started', tab: 'Campaigns' },
		{ key: 'reports', label: 'Gifts reported', tab: 'Gifts' },
		{ key: 'reportedCents', label: 'BSD reported', tab: 'BSD', money: true }
	];
	let metric = $state<Metric>('views');
	const metricInfo = $derived(METRICS.find((m) => m.key === metric) ?? METRICS[0]);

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

	function money(cents: number): string {
		return formatBsd(Math.round(cents));
	}

	const series = $derived(trends?.series ?? []);
	function sum(key: Metric): number {
		return series.reduce((a, d) => a + (d[key] ?? 0), 0);
	}
	function col(key: Metric): number[] {
		return series.map((d) => d[key] ?? 0);
	}

	const kpis = $derived(
		trends
			? [
					{
						key: 'signups',
						label: 'New accounts',
						value: compactNumber(sum('signups')),
						change: periodChange(sum('signups'), trends.previous.signups),
						spark: col('signups'),
						sub: `${compactNumber(overview?.totals.totalUsers ?? 0)} accounts in total`
					},
					{
						key: 'views',
						label: 'Page views',
						value: compactNumber(sum('views')),
						change: periodChange(sum('views'), trends.previous.views),
						spark: col('views'),
						sub: 'Counted without cookies or visitor IDs'
					},
					{
						key: 'shares',
						label: 'Shares',
						value: compactNumber(sum('shares')),
						change: periodChange(sum('shares'), trends.previous.shares),
						spark: col('shares'),
						sub: 'WhatsApp, Facebook and copy-link'
					},
					{
						key: 'reports',
						label: 'Gifts reported',
						value: compactNumber(sum('reports')),
						change: periodChange(sum('reports'), trends.previous.reports),
						spark: col('reports'),
						sub: `${money(sum('reportedCents'))} reported by donors`
					}
				]
			: []
	);

	const funnelSteps = $derived.by(() => {
		if (!trends) return [];
		const f = trends.funnel;
		const per100 = f.views > 0 ? (f.reports / f.views) * 100 : null;
		const confirmedRate = stepRate(f.confirmed, f.reports);
		return [
			{ label: 'Viewed a campaign', hint: 'Campaign page visits', value: f.views },
			{ label: 'Shared it', hint: 'Share button taps, counted on their own', value: f.shares },
			{
				label: 'Reported a gift',
				hint: 'Donor said they sent money',
				value: f.reports,
				rate:
					per100 === null
						? undefined
						: `${per100 < 10 ? per100.toFixed(1) : Math.round(per100)} per 100 views`
			},
			{
				label: 'Host confirmed',
				hint: 'Host saw it in their bank',
				value: f.confirmed,
				rate: confirmedRate === null ? undefined : `${confirmedRate}% of reported gifts`
			}
		];
	});

	const statusGroups = $derived(groupStatuses(trends?.statusBreakdown ?? []));

	const maxIslandCount = $derived(
		Math.max(1, ...(overview?.byIsland.map((r) => r.campaigns) ?? [1]))
	);
	const maxCategoryCount = $derived(
		Math.max(1, ...(overview?.byCategory.map((r) => r.campaigns) ?? [1]))
	);

	function changeText(c: { pct: number | null; direction: string }): string {
		if (c.direction === 'flat') return c.pct === null ? 'None yet' : 'No change';
		if (c.pct === null) return c.direction === 'up' ? 'New' : 'Down';
		return `${c.pct > 0 ? '+' : ''}${c.pct}%`;
	}
</script>

<section
	class="analytics-wrap"
	class:refreshing={loading}
	aria-label="Super Admin platform analytics"
>
	<header class="analytics-head">
		<div>
			<p class="eyebrow"><span class="lock" aria-hidden="true">●</span> Only visible to you</p>
			<h2>How people use ChipIn</h2>
			<p class="sub">
				Signups, campaign visits, shares and gifts across The Bahamas, updated whenever you refresh.
			</p>
		</div>
		<div class="head-actions">
			{#if onrefresh}
				<button type="button" class="btn-outline" onclick={onrefresh} disabled={loading}>
					{loading ? 'Refreshing…' : 'Refresh'}
				</button>
			{/if}
			<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- external Vercel Analytics dashboard -->
			<a
				class="btn-primary"
				href="https://vercel.com/nardog03hotmailcoms-projects/chipin/analytics"
				target="_blank"
				rel="noopener noreferrer"
			>
				Whole-site traffic ↗
			</a>
		</div>
	</header>

	{#if error && !overview}
		<div class="notice-card" role="alert">
			<h3>Couldn't load the platform numbers</h3>
			<p>Check your connection and try again. If it keeps happening, sign out and back in.</p>
			{#if onrefresh}
				<button type="button" class="btn-outline fit" onclick={onrefresh}>Try again</button>
			{/if}
			<p class="err-detail">{error}</p>
		</div>
	{:else if overview}
		{#if onrange}
			<div class="range" role="group" aria-label="Time period">
				<span class="range-label">Showing the last</span>
				{#each RANGES as d (d)}
					<button
						type="button"
						class:on={range === d}
						aria-pressed={range === d}
						onclick={() => onrange?.(d)}
						disabled={loading}>{d} days</button
					>
				{/each}
				{#if trends}
					<span class="range-note">compared with the {range} days before</span>
				{/if}
			</div>
		{/if}

		{#if trends}
			<div class="kpi-grid">
				{#each kpis as k (k.key)}
					<article class="kpi-card">
						<p class="kpi-label">{k.label}</p>
						<div class="kpi-row">
							<p class="kpi-val tabular">{k.value}</p>
							<span
								class="delta"
								class:up={k.change.direction === 'up'}
								class:down={k.change.direction === 'down'}
							>
								<span aria-hidden="true"
									>{k.change.direction === 'up'
										? '▲'
										: k.change.direction === 'down'
											? '▼'
											: '•'}</span
								>
								{changeText(k.change)}
							</span>
						</div>
						<Sparkline values={k.spark} />
						<p class="kpi-sub">{k.sub}</p>
					</article>
				{/each}
			</div>
		{:else if trendsError}
			<div class="notice-card slim">
				<p>Daily charts aren't switched on yet. The totals below are live.</p>
			</div>
		{/if}

		<div class="pulse" aria-label="Right now">
			<div>
				<span class="pulse-val tabular">{compactNumber(overview.totals.totalUsers)}</span>
				<span class="pulse-label">accounts</span>
			</div>
			{#if trends}
				<div>
					<span class="pulse-val tabular">{compactNumber(trends.people.activeAccounts7d)}</span>
					<span class="pulse-label">signed in this week</span>
				</div>
				<div>
					<span class="pulse-val tabular"
						>{trends.people.hostsWithCampaign}<span class="of">/{trends.people.hosts}</span></span
					>
					<span class="pulse-label">hosts with a campaign</span>
				</div>
			{/if}
			<div>
				<span class="pulse-val tabular">{overview.totals.activeCampaigns}</span>
				<span class="pulse-label">live campaigns</span>
			</div>
			<div>
				<span class="pulse-val tabular">{overview.totals.pendingReviewCampaigns}</span>
				<span class="pulse-label">waiting for review</span>
			</div>
			<div class="gold">
				<span class="pulse-val tabular">{formatBsd(overview.totals.totalConfirmedCents)}</span>
				<span class="pulse-label">confirmed by hosts</span>
			</div>
			{#if trends}
				<div>
					<span class="pulse-val tabular">{compactNumber(trends.people.confirmedFollowers)}</span>
					<span class="pulse-label">host followers</span>
				</div>
			{/if}
		</div>

		{#if trends}
			<section class="panel" aria-labelledby="activity-h">
				<div class="panel-head">
					<h3 id="activity-h">Activity, day by day</h3>
					<div class="metric-tabs" role="tablist" aria-label="Measure">
						{#each METRICS as m (m.key)}
							<button
								type="button"
								role="tab"
								aria-selected={metric === m.key}
								onclick={() => (metric = m.key)}>{m.tab}</button
							>
						{/each}
					</div>
				</div>
				<TrendChart
					points={series.map((d) => ({ day: d.day, value: d[metric] }))}
					label={metricInfo.label}
					format={metricInfo.money ? money : (v: number) => compactNumber(v)}
				/>
			</section>

			<div class="split-bars">
				<section class="panel" aria-labelledby="funnel-h">
					<h3 id="funnel-h">From looking to giving</h3>
					<p class="panel-sub">
						Last {range} days. Each stage is counted on its own; a donor can give without sharing.
					</p>
					<FunnelChart steps={funnelSteps} />
				</section>
				<section class="panel" aria-labelledby="status-h">
					<h3 id="status-h">Where campaigns are</h3>
					<p class="panel-sub">Every campaign on ChipIn, by its status today.</p>
					<StatusBar groups={statusGroups} />
				</section>
			</div>
		{/if}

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
		grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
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

	.analytics-wrap.refreshing .kpi-grid,
	.analytics-wrap.refreshing .panel,
	.analytics-wrap.refreshing .pulse {
		opacity: 0.6;
		transition: opacity var(--dur-base) var(--ease);
	}

	.fit {
		width: fit-content;
	}

	.notice-card.slim {
		padding: var(--space-3) var(--space-4);
	}

	.range {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px;
	}

	.range-label,
	.range-note {
		color: var(--ink-60);
		font-size: var(--text-xs);
		font-weight: 700;
	}

	.range button {
		min-height: 36px;
		padding: 0 14px;
		border: 1px solid var(--border);
		border-radius: var(--radius-full);
		background: var(--surface);
		color: var(--ink);
		font-family: var(--font-body);
		font-size: var(--text-xs);
		font-weight: 800;
		cursor: pointer;
	}

	.range button:hover:not(:disabled):not(.on) {
		border-color: var(--aqua);
		background: var(--aqua-tint);
		color: var(--aqua-deep);
	}

	.range button.on {
		border-color: var(--ink);
		background: var(--ink);
		color: white;
	}

	.kpi-row {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		justify-content: space-between;
		gap: 6px;
	}

	.delta {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		padding: 2px 8px;
		border-radius: var(--radius-full);
		background: var(--paper-2);
		color: var(--ink-60);
		font-size: 0.7rem;
		font-weight: 800;
		white-space: nowrap;
	}

	.delta.up {
		background: var(--aqua-tint);
		color: var(--aqua-deep);
	}

	.delta.down {
		background: var(--gold-tint);
		color: var(--status-pending);
	}

	.delta span {
		font-size: 0.6rem;
	}

	.pulse {
		display: flex;
		flex-wrap: wrap;
		gap: 1px;
		overflow: hidden;
		border-radius: var(--radius-lg);
		background: var(--line);
		box-shadow: var(--shadow-sm);
	}

	.pulse > div {
		display: grid;
		flex: 1 1 140px;
		gap: 2px;
		padding: var(--space-3) var(--space-4);
		background: var(--ink);
	}

	.pulse > div.gold .pulse-val {
		color: var(--gold);
	}

	.pulse-val {
		color: white;
		font-family: var(--font-display);
		font-size: var(--text-lg);
		font-weight: 800;
		line-height: 1.15;
	}

	.pulse-val .of {
		color: var(--on-ink-soft);
		font-size: var(--text-sm);
	}

	.pulse-label {
		color: var(--on-ink-soft);
		font-size: var(--text-xs);
	}

	.panel-head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3);
	}

	.panel-sub {
		margin: -6px 0 var(--space-2);
		color: var(--ink-60);
		font-size: var(--text-xs);
	}

	.lock {
		display: inline-block;
		margin-right: 2px;
		color: var(--aqua);
		font-size: 0.6rem;
		vertical-align: 1px;
	}

	.metric-tabs {
		display: flex;
		flex-wrap: wrap;
		gap: 4px;
		padding: 3px;
		border-radius: var(--radius-full);
		background: var(--paper-2);
	}

	.metric-tabs button {
		min-height: 32px;
		padding: 0 12px;
		border: 0;
		border-radius: var(--radius-full);
		background: transparent;
		color: var(--ink-60);
		font-family: var(--font-body);
		font-size: var(--text-xs);
		font-weight: 800;
		cursor: pointer;
	}

	.metric-tabs button:hover:not([aria-selected='true']) {
		color: var(--aqua-deep);
	}

	.metric-tabs button[aria-selected='true'] {
		background: var(--surface);
		color: var(--ink);
		box-shadow: var(--shadow-sm);
	}

	@media (max-width: 640px) {
		.analytics-wrap {
			gap: var(--space-4);
		}

		.analytics-head {
			align-items: stretch;
		}

		.head-actions {
			display: grid;
			grid-template-columns: 1fr 1fr;
			width: 100%;
		}

		.kpi-grid {
			grid-template-columns: 1fr 1fr;
			gap: var(--space-2);
		}

		.kpi-card {
			gap: 4px;
			padding: var(--space-3);
		}

		.kpi-val {
			font-size: 1.45rem;
		}

		.kpi-sub {
			font-size: 0.7rem;
		}

		.pulse > div {
			flex-basis: 45%;
			padding: var(--space-3);
		}

		.panel,
		.notice-card {
			padding: var(--space-4);
			border-radius: var(--radius-md);
		}

		.panel-head {
			display: grid;
			justify-content: stretch;
		}

		/* Measures scroll sideways in one row rather than stacking. */
		.metric-tabs {
			display: grid;
			grid-template-columns: repeat(3, 1fr);
			width: 100%;
			border-radius: var(--radius-md);
		}

		.metric-tabs button {
			border-radius: var(--radius-sm);
		}

		.range {
			gap: 6px;
		}

		.range-label {
			flex-basis: 100%;
		}

		.range button {
			flex: 1 1 0;
			padding: 0 10px;
		}

		.range-note {
			display: none;
		}

		.split-bars,
		.feed-grid {
			grid-template-columns: 1fr;
			gap: var(--space-3);
		}
	}

	@media (max-width: 360px) {
		.kpi-grid {
			grid-template-columns: 1fr;
		}
	}
</style>
