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
		confirmedCount: number;
		receivedCents: number;
		goalCents: number;
		updateCount?: number;
		toolkitAvailable?: boolean;
		onjump?: (target: HostNudgeTarget) => void;
	} = $props();

	const totalGifts = $derived(pendingCount + confirmedCount);
	const nudge = $derived(
		pickHostNudge({
			pendingCount,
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
			<p class="eyebrow">Campaign insights</p>
			<h2 id="insights-heading">Momentum &amp; next step</h2>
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
