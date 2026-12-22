<script lang="ts">
	/**
	 * Host Momentum & Insights card: privacy-safe page views, share clicks,
	 * reported gifts, and one smart "Next best step" coaching nudge.
	 */
	import { browser } from '$app/env';
	import { pickHostNudge, type HostNudgeTarget } from '#lib/hostNudges.ts';

	let {
		views,
		shares,
		pendingCount,
		overdueCount = 0,
		confirmedCount,
		receivedCents,
		goalCents,
		updateCount = 0,
		toolkitAvailable = true,
		onjump
	}: {
		views: number;
		shares: number;
		pendingCount: number;
		overdueCount?: number;
		confirmedCount: number;
		receivedCents: number;
		goalCents: number;
		updateCount?: number;
		toolkitAvailable?: boolean;
		onjump?: (target: HostNudgeTarget) => void;
	} = $props();

	const totalGifts = $derived(pendingCount + confirmedCount);
	const avgGiftCents = $derived(
		confirmedCount > 0 ? Math.round(receivedCents / confirmedCount) : 0
	);
	const funnelMax = $derived(Math.max(1, views, shares, totalGifts, confirmedCount));
	const funnelBars = $derived([
		{
			key: 'views',
			label: 'Page views',
			value: views,
			pct: Math.round((views / funnelMax) * 100),
			tone: 'teal'
		},
		{
			key: 'shares',
			label: 'Share clicks',
			value: shares,
			pct: Math.round((shares / funnelMax) * 100),
			tone: 'aqua'
		},
		{
			key: 'reported',
			label: 'Transfers reported',
			value: totalGifts,
			pct: Math.round((totalGifts / funnelMax) * 100),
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
	const nudge = $derived(
		pickHostNudge({
			pendingCount,
			overdueCount,
			confirmedCount,
			receivedCents,
			goalCents,
			updateCount,
			shareCount: shares,
			toolkitAvailable
		})
	);

	function handleJump() {
		if (onjump) {
			onjump(nudge.target);
			return;
		}
		if (!browser) return;
		const map: Record<HostNudgeTarget, string> = {
			inbox: 'inbox-heading',
			updates: 'host-updates',
			toolkit: 'host-toolkit'
		};
		document
			.getElementById(map[nudge.target])
			?.scrollIntoView({ behavior: 'smooth', block: 'start' });
	}
</script>

<section class="insights-card" aria-labelledby="insights-heading">
	<div class="head">
		<div>
			<p class="eyebrow">Campaign analytics</p>
			<h2 id="insights-heading">Momentum &amp; supporter funnel</h2>
		</div>
		<span class="privacy-pill">Privacy-safe · No visitor tracking</span>
	</div>

	<div class="metrics">
		<div class="metric">
			<span class="m-label">Page views</span>
			<strong class="m-val tabular">{views.toLocaleString('en-BS')}</strong>
			<span class="m-sub">Visits to your link</span>
		</div>
		<div class="metric">
			<span class="m-label">Share clicks</span>
			<strong class="m-val tabular">{shares.toLocaleString('en-BS')}</strong>
			<span class="m-sub">WhatsApp, Facebook &amp; copy</span>
		</div>
		<div class="metric">
			<span class="m-label">Gifts reported</span>
			<strong class="m-val tabular">{totalGifts.toLocaleString('en-BS')}</strong>
			<span class="m-sub tabular">
				{confirmedCount} confirmed{pendingCount > 0 ? ` · ${pendingCount} waiting` : ''}
			</span>
		</div>
	</div>

	<div class="funnel-box">
		<div class="funnel-top">
			<span class="funnel-label">Conversion funnel</span>
			{#if avgGiftCents > 0}
				<span class="avg-pill tabular">
					Avg confirmed gift: BSD ${Math.round(avgGiftCents / 100).toLocaleString('en-BS')}
				</span>
			{/if}
		</div>
		<div class="funnel-bars">
			{#each funnelBars as bar (bar.key)}
				<div class="funnel-row">
					<div class="funnel-meta">
						<span>{bar.label}</span>
						<strong class="tabular">{bar.value.toLocaleString('en-BS')}</strong>
					</div>
					<div class="funnel-track">
						<span
							class={`funnel-fill tone-${bar.tone}`}
							style={`width: ${bar.value > 0 ? Math.max(8, bar.pct) : 0}%`}
						></span>
					</div>
				</div>
			{/each}
		</div>
	</div>

	<div class="nudge tone-{nudge.tone}">
		<div class="nudge-copy">
			<div class="nudge-top">
				<span class="nudge-badge">{nudge.badge}</span>
				<strong>{nudge.headline}</strong>
			</div>
			<p>{nudge.body}</p>
		</div>
		<button type="button" class="nudge-cta" onclick={handleJump}>
			{nudge.ctaLabel} →
		</button>
	</div>
</section>

<style>
	.insights-card {
		display: grid;
		gap: var(--space-4);
		padding: clamp(20px, 3vw, 26px);
		border: 1px solid var(--line);
		border-radius: var(--radius-lg);
		background: var(--surface);
		box-shadow: var(--shadow-sm);
	}

	.head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 8px 14px;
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
		font-size: clamp(1.2rem, 2vw, 1.4rem);
		letter-spacing: -0.02em;
	}

	.privacy-pill {
		padding: 4px 10px;
		border: 1px solid var(--line);
		border-radius: var(--radius-full);
		background: var(--paper);
		color: var(--ink-60);
		font-size: 0.72rem;
		font-weight: 600;
	}

	.metrics {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 12px;
	}

	.metric {
		display: grid;
		gap: 3px;
		padding: 14px 16px;
		border: 1px solid var(--line);
		border-radius: var(--radius-md);
		background: var(--paper);
	}

	.m-label {
		color: var(--ink-60);
		font-size: var(--text-xs);
		font-weight: 700;
		text-transform: uppercase;
		letter-spacing: 0.04em;
	}

	.m-val {
		font-family: var(--font-display);
		font-size: clamp(1.45rem, 2.5vw, 1.85rem);
		font-weight: 800;
		line-height: 1.1;
		color: var(--ink);
	}

	.m-sub {
		color: var(--ink-60);
		font-size: var(--text-xs);
	}

	.funnel-box {
		display: grid;
		gap: 12px;
		padding: 16px 18px;
		border: 1px solid var(--line);
		border-radius: var(--radius-md);
		background: var(--paper);
	}

	.funnel-top {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
	}

	.funnel-label {
		color: var(--ink);
		font-size: var(--text-xs);
		font-weight: 800;
		letter-spacing: 0.05em;
		text-transform: uppercase;
	}

	.avg-pill {
		padding: 3px 10px;
		border: 1px solid var(--line);
		border-radius: var(--radius-full);
		background: var(--surface);
		color: var(--aqua-deep);
		font-size: 11px;
		font-weight: 700;
	}

	.funnel-bars {
		display: grid;
		gap: 9px;
	}

	.funnel-row {
		display: grid;
		gap: 4px;
	}

	.funnel-meta {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: 8px;
		font-size: 12px;
	}

	.funnel-meta span {
		color: var(--ink-60);
		font-weight: 600;
	}

	.funnel-meta strong {
		color: var(--ink);
		font-weight: 800;
	}

	.funnel-track {
		height: 8px;
		border-radius: var(--radius-full);
		background: var(--line);
		overflow: hidden;
	}

	.funnel-fill {
		display: block;
		height: 100%;
		border-radius: inherit;
		transition: width 360ms var(--ease);
	}

	.funnel-fill.tone-teal {
		background: linear-gradient(90deg, #0d9488, #14beb2);
	}

	.funnel-fill.tone-aqua {
		background: linear-gradient(90deg, #067a73, #05a39b);
	}

	.funnel-fill.tone-gold {
		background: linear-gradient(90deg, #d98f00, #f5b700);
	}

	.funnel-fill.tone-deep {
		background: linear-gradient(90deg, #043f3e, #066e68);
	}

	.nudge {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 14px 18px;
		padding: 16px 18px;
		border: 1px solid var(--line);
		border-radius: var(--radius-md);
	}

	.nudge.tone-aqua {
		border-color: rgb(5 163 155 / 26%);
		background: #f2f9f8;
	}

	.nudge.tone-gold,
	.nudge.tone-urgent {
		border-color: rgb(217 151 26 / 35%);
		background: #fef8e8;
	}

	.nudge.tone-celebrate {
		border-color: rgb(22 102 61 / 28%);
		background: #edf7f1;
	}

	.nudge-copy {
		display: grid;
		gap: 4px;
		flex: 1 1 280px;
		min-width: 0;
	}

	.nudge-top {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px;
	}

	.nudge-badge {
		padding: 2px 9px;
		border-radius: var(--radius-full);
		font-size: 0.68rem;
		font-weight: 800;
		letter-spacing: 0.04em;
		text-transform: uppercase;
	}

	.tone-aqua .nudge-badge {
		background: var(--aqua-deep);
		color: #fff;
	}

	.tone-urgent .nudge-badge,
	.tone-gold .nudge-badge {
		background: var(--gold);
		color: var(--ink);
	}

	.tone-celebrate .nudge-badge {
		background: var(--status-received);
		color: #fff;
	}

	.nudge-top strong {
		font-family: var(--font-display);
		font-size: var(--text-base);
		color: var(--ink);
	}

	.nudge-copy p {
		margin: 0;
		color: var(--ink-60);
		font-size: var(--text-sm);
		line-height: 1.45;
	}

	.nudge-cta {
		display: inline-flex;
		min-height: 40px;
		flex: none;
		align-items: center;
		justify-content: center;
		padding: 0 18px;
		border: none;
		border-radius: var(--radius-full);
		background: var(--ink);
		color: #fff;
		font: inherit;
		font-size: var(--text-sm);
		font-weight: 700;
		cursor: pointer;
		transition: background-color var(--dur-fast) var(--ease);
	}

	.nudge-cta:hover {
		background: var(--aqua-deep);
	}

	@media (max-width: 640px) {
		.metrics {
			grid-template-columns: minmax(0, 1fr);
		}

		.nudge-cta {
			width: 100%;
		}
	}
</style>
