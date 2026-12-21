<script lang="ts">
	/**
	 * Multi-campaign visual analytics hub for `/host`.
	 *
	 * Hosts with multiple fundraisers can switch between campaigns via pill tabs
	 * (or a clean selector when they have more than 4) and inspect goal progress,
	 * privacy-safe engagement funnel bars, average confirmed gift, and jump
	 * straight to that campaign's verification queue.
	 */
	import { resolve } from '$app/paths';
	import VerificationWalkthrough from '#lib/components/VerificationWalkthrough.svelte';
	import {
		loadCampaignInsights,
		loadHostCampaign,
		type CampaignInsights
	} from '#lib/data/index.ts';
	import { formatBsd } from '#lib/prototype/reports.ts';

	export type AnalyticsCampaignOption = {
		id?: string;
		slug: string;
		title: string;
		receivedCents: number;
		goalCents: number;
		statusLabel?: string;
		pendingCount?: number;
		confirmedCount?: number;
	};

	let {
		campaigns
	}: {
		campaigns: AnalyticsCampaignOption[];
	} = $props();

	const uid = $props.id();
	const RING_R = 46;
	const RING_C = 2 * Math.PI * RING_R;

	let selectedSlug = $state('');
	let loading = $state(false);
	let insights = $state<CampaignInsights>({ views: 0, shares: 0 });
	let livePending = $state<number | null>(null);
	let liveConfirmed = $state<number | null>(null);
	let liveTotal = $state<number | null>(null);

	// Keep selectedSlug valid whenever the campaign list updates.
	$effect(() => {
		if (campaigns.length === 0) {
			selectedSlug = '';
			return;
		}
		if (!campaigns.some((c) => c.slug === selectedSlug)) {
			selectedSlug = campaigns[0].slug;
		}
	});

	const selected = $derived(campaigns.find((c) => c.slug === selectedSlug) ?? campaigns[0] ?? null);

	// Fetch fresh insights (with campaignId for live mode) and report counts when selection changes.
	$effect(() => {
		const slug = selected?.slug;
		const knownId = selected?.id;
		if (!slug) return;
		let cancelled = false;
		loading = true;
		livePending = null;
		liveConfirmed = null;
		liveTotal = null;

		void (async () => {
			const hostRes = await loadHostCampaign(slug).catch(() => null);
			if (cancelled) return;
			const campaignId =
				knownId ?? (hostRes && hostRes.state === 'ok' ? hostRes.campaign.id : undefined);
			const ins = await loadCampaignInsights(slug, campaignId).catch(() => ({
				views: 0,
				shares: 0
			}));
			if (cancelled) return;
			insights = ins;
			if (hostRes && hostRes.state === 'ok') {
				liveTotal = hostRes.reports.length;
				livePending = hostRes.reports.filter(
					(r) => r.status === 'submitted' || r.status === 'clarification_requested'
				).length;
				liveConfirmed = hostRes.reports.filter(
					(r) => r.status === 'marked_received' || r.status === 'partially_matched'
				).length;
			}
			loading = false;
		})();

		return () => {
			cancelled = true;
		};
	});

	const pendingCount = $derived(livePending ?? selected?.pendingCount ?? 0);
	const confirmedCount = $derived(liveConfirmed ?? selected?.confirmedCount ?? 0);
	const totalReported = $derived(liveTotal ?? pendingCount + confirmedCount);
	const goalPct = $derived(
		selected && selected.goalCents > 0
			? Math.min(100, Math.round((selected.receivedCents / selected.goalCents) * 100))
			: 0
	);
	const remainingCents = $derived(
		selected ? Math.max(0, selected.goalCents - selected.receivedCents) : 0
	);
	const avgGiftCents = $derived(
		selected && confirmedCount > 0 ? Math.round(selected.receivedCents / confirmedCount) : 0
	);
	const ringOffset = $derived(RING_C * (1 - goalPct / 100));

	const funnelMax = $derived(
		Math.max(1, insights.views, insights.shares, totalReported, confirmedCount)
	);
	const funnelRows = $derived([
		{
			key: 'views',
			label: 'Page views',
			value: insights.views,
			pct: Math.round((insights.views / funnelMax) * 100),
			tone: 'teal'
		},
		{
			key: 'shares',
			label: 'Link shares',
			value: insights.shares,
			pct: Math.round((insights.shares / funnelMax) * 100),
			tone: 'aqua'
		},
		{
			key: 'reported',
			label: 'Transfers reported',
			value: totalReported,
			pct: Math.round((totalReported / funnelMax) * 100),
			tone: 'gold'
		},
		{
			key: 'confirmed',
			label: 'Confirmed in bank',
			value: confirmedCount,
			pct: Math.round((confirmedCount / funnelMax) * 100),
			tone: 'deep'
		}
	]);

	const shareRate = $derived(
		insights.views > 0 ? `${Math.round((insights.shares / insights.views) * 100)}%` : '—'
	);
	const confirmRate = $derived(
		totalReported > 0 ? `${Math.round((confirmedCount / totalReported) * 100)}%` : '—'
	);
</script>

{#if selected}
	<section class="analytics-card" aria-labelledby={`${uid}-heading`}>
		<div class="top-row">
			<div>
				<p class="eyebrow">Campaign analytics</p>
				<h2 id={`${uid}-heading`}>Performance &amp; momentum</h2>
			</div>

			{#if campaigns.length > 1}
				{#if campaigns.length <= 4}
					<div class="picker-pills" role="tablist" aria-label="Select campaign analytics">
						{#each campaigns as c (c.slug)}
							<button
								type="button"
								role="tab"
								aria-selected={c.slug === selected.slug}
								class="picker-pill"
								class:active={c.slug === selected.slug}
								onclick={() => (selectedSlug = c.slug)}
							>
								<span>{c.title}</span>
							</button>
						{/each}
					</div>
				{:else}
					<label class="picker-select-wrap">
						<span class="sr-only">Choose fundraiser</span>
						<select bind:value={selectedSlug} class="picker-select">
							{#each campaigns as c (c.slug)}
								<option value={c.slug}>{c.title}</option>
							{/each}
						</select>
					</label>
				{/if}
			{/if}
		</div>

		<div class="analytics-grid" class:loading>
			<!-- Left: Goal Progress Ring -->
			<div class="ring-panel">
				<div class="ring-wrap">
					<svg class="ring-svg" viewBox="0 0 112 112" aria-hidden="true">
						<defs>
							<linearGradient id={`${uid}-ring`} x1="0" y1="0" x2="1" y2="1">
								<stop offset="0%" stop-color="#05A39B" />
								<stop offset="100%" stop-color="#F2B01E" />
							</linearGradient>
						</defs>
						<circle class="ring-track" cx="56" cy="56" r={RING_R} />
						<circle
							class="ring-fill"
							cx="56"
							cy="56"
							r={RING_R}
							stroke={`url(#${uid}-ring)`}
							stroke-dasharray={RING_C}
							stroke-dashoffset={ringOffset}
						/>
					</svg>
					<div class="ring-center">
						<strong class="tabular">{goalPct}%</strong>
						<span>of goal</span>
					</div>
				</div>

				<div class="ring-stats">
					<p class="selected-title">{selected.title}</p>
					<p class="raised-line tabular">
						<strong>{formatBsd(selected.receivedCents)}</strong>
						<span>of {formatBsd(selected.goalCents)}</span>
					</p>
					<div class="mini-chips">
						<span class="mini-chip tabular">
							{remainingCents > 0 ? `${formatBsd(remainingCents)} to go` : 'Goal reached!'}
						</span>
						{#if avgGiftCents > 0}
							<span class="mini-chip tabular">Avg gift {formatBsd(avgGiftCents)}</span>
						{/if}
						{#if pendingCount > 0}
							<span class="mini-chip warn tabular">{pendingCount} waiting to verify</span>
						{/if}
					</div>
				</div>
			</div>

			<!-- Right: Visual Engagement Funnel -->
			<div class="funnel-panel">
				<div class="funnel-head">
					<h3>Supporter funnel</h3>
					<span class="rates tabular">Share rate {shareRate} · Confirmed {confirmRate}</span>
				</div>

				<div class="bars">
					{#each funnelRows as row (row.key)}
						<div class="bar-row">
							<div class="bar-meta">
								<span>{row.label}</span>
								<strong class="tabular">{row.value.toLocaleString('en-BS')}</strong>
							</div>
							<div class="bar-track">
								<span
									class={`bar-fill tone-${row.tone}`}
									style={`width: ${row.value > 0 ? Math.max(8, row.pct) : 0}%`}
								></span>
							</div>
						</div>
					{/each}
				</div>
			</div>
		</div>

		<footer class="analytics-foot">
			<a class="open-link" href={resolve('/c/[slug]/host', { slug: selected.slug })}>
				{pendingCount > 0
					? `Verify ${pendingCount} waiting transfer${pendingCount === 1 ? '' : 's'} →`
					: 'Open campaign dashboard →'}
			</a>
			<VerificationWalkthrough compact />
		</footer>
	</section>
{/if}

<style>
	.analytics-card {
		display: grid;
		gap: var(--space-4);
		padding: clamp(20px, 3vw, 28px);
		border: 1px solid var(--line);
		border-radius: var(--radius-lg);
		background:
			radial-gradient(90% 90% at 100% 0%, rgb(5 163 155 / 7%), transparent 60%), var(--surface);
		box-shadow: var(--shadow-sm);
	}

	.top-row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 12px 16px;
	}

	.eyebrow {
		margin: 0;
		color: var(--aqua-deep);
		font-size: var(--text-xs);
		font-weight: 800;
		letter-spacing: 0.08em;
		text-transform: uppercase;
	}

	h2 {
		margin: 2px 0 0;
		font-size: clamp(1.25rem, 2.2vw, 1.5rem);
		letter-spacing: -0.02em;
	}

	.picker-pills {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
	}

	.picker-pill {
		max-width: 210px;
		padding: 7px 13px;
		border: 1.5px solid var(--line);
		border-radius: var(--radius-full);
		background: var(--paper);
		color: var(--ink-60);
		font: inherit;
		font-size: var(--text-xs);
		font-weight: 700;
		cursor: pointer;
		transition:
			border-color var(--dur-fast) var(--ease),
			background-color var(--dur-fast) var(--ease),
			color var(--dur-fast) var(--ease);
	}

	.picker-pill span {
		display: block;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.picker-pill.active {
		border-color: var(--aqua-deep);
		background: var(--aqua-deep);
		color: #fff;
	}

	.picker-pill:hover:not(.active) {
		border-color: var(--aqua);
		color: var(--ink);
	}

	.picker-select {
		max-width: 280px;
		padding: 8px 12px;
		border: 1.5px solid var(--border-strong);
		border-radius: var(--radius-full);
		background: var(--paper);
		color: var(--ink);
		font: inherit;
		font-size: var(--text-xs);
		font-weight: 700;
	}

	.analytics-grid {
		display: grid;
		gap: var(--space-4);
		transition: opacity var(--dur-fast) var(--ease);
	}

	.analytics-grid.loading {
		opacity: 0.72;
	}

	@media (min-width: 820px) {
		.analytics-grid {
			grid-template-columns: minmax(0, 1.05fr) minmax(0, 1.15fr);
			align-items: stretch;
		}
	}

	.ring-panel,
	.funnel-panel {
		padding: 18px;
		border: 1px solid var(--line);
		border-radius: var(--radius-md);
		background: var(--paper);
	}

	.ring-panel {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 18px;
	}

	.ring-wrap {
		position: relative;
		width: 112px;
		height: 112px;
		flex: none;
	}

	.ring-svg {
		width: 112px;
		height: 112px;
		transform: rotate(-90deg);
	}

	.ring-track {
		fill: none;
		stroke: var(--line);
		stroke-width: 10;
	}

	.ring-fill {
		fill: none;
		stroke-width: 10;
		stroke-linecap: round;
		transition: stroke-dashoffset 400ms var(--ease);
	}

	.ring-center {
		position: absolute;
		inset: 0;
		display: grid;
		place-content: center;
		text-align: center;
		line-height: 1.1;
	}

	.ring-center strong {
		font-family: var(--font-display);
		font-size: 1.35rem;
		font-weight: 800;
		color: var(--ink);
	}

	.ring-center span {
		font-size: 11px;
		font-weight: 700;
		color: var(--ink-60);
	}

	.ring-stats {
		display: grid;
		gap: 6px;
		min-width: 0;
		flex: 1;
	}

	.selected-title {
		margin: 0;
		font-family: var(--font-display);
		font-size: var(--text-base);
		font-weight: 700;
		color: var(--ink);
		line-height: 1.25;
	}

	.raised-line {
		margin: 0;
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: 6px;
		font-size: var(--text-sm);
		color: var(--ink-60);
	}

	.raised-line strong {
		font-family: var(--font-display);
		font-size: 1.25rem;
		color: var(--ink);
	}

	.mini-chips {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
		margin-top: 2px;
	}

	.mini-chip {
		padding: 3px 9px;
		border: 1px solid var(--line);
		border-radius: var(--radius-full);
		background: var(--surface);
		color: var(--ink-60);
		font-size: 11px;
		font-weight: 700;
	}

	.mini-chip.warn {
		border-color: rgb(242 176 30 / 50%);
		background: var(--gold-tint);
		color: #8a5a00;
	}

	.funnel-panel {
		display: grid;
		gap: 14px;
		align-content: start;
	}

	.funnel-head {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		justify-content: space-between;
		gap: 6px 12px;
	}

	.funnel-head h3 {
		margin: 0;
		font-size: var(--text-sm);
		font-weight: 800;
		color: var(--ink);
	}

	.rates {
		color: var(--ink-60);
		font-size: 11.5px;
		font-weight: 600;
	}

	.bars {
		display: grid;
		gap: 10px;
	}

	.bar-row {
		display: grid;
		gap: 4px;
	}

	.bar-meta {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: 8px;
		font-size: 12px;
	}

	.bar-meta span {
		color: var(--ink-60);
		font-weight: 600;
	}

	.bar-meta strong {
		color: var(--ink);
		font-weight: 800;
	}

	.bar-track {
		height: 8px;
		border-radius: var(--radius-full);
		background: var(--line);
		overflow: hidden;
	}

	.bar-fill {
		display: block;
		height: 100%;
		border-radius: inherit;
		transition: width 360ms var(--ease);
	}

	.bar-fill.tone-teal {
		background: linear-gradient(90deg, #0d9488, #14beb2);
	}

	.bar-fill.tone-aqua {
		background: linear-gradient(90deg, #067a73, #05a39b);
	}

	.bar-fill.tone-gold {
		background: linear-gradient(90deg, #d98f00, #f5b700);
	}

	.bar-fill.tone-deep {
		background: linear-gradient(90deg, #043f3e, #066e68);
	}

	.analytics-foot {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 10px 14px;
		padding-top: var(--space-3);
		border-top: 1px solid var(--line);
	}

	.open-link {
		color: var(--aqua-deep);
		font-size: var(--text-sm);
		font-weight: 700;
		text-decoration: none;
	}

	.open-link:hover {
		text-decoration: underline;
	}

	.sr-only {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
	}
</style>
