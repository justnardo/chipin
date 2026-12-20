<script lang="ts">
	/**
	 * GoFundMe-inspired sticky money card in ChipIn's palette.
	 *
	 * Replaces the flat 3-column stat strip with a semicircular aqua progress
	 * gauge, prominent raised total, supporter count, primary Chip in + Share
	 * CTAs, and Top / Recent gift highlights — while keeping ChipIn's
	 * non-custodial "Confirmed by host" disclosure front and centre.
	 */
	import type { Snippet } from 'svelte';
	import { browser } from '$app/env';
	import ShareButtons from './ShareButtons.svelte';

	export type GiftPreview = {
		name: string;
		amount: number;
		when: string;
		confirmed?: boolean;
	};

	let {
		received,
		goal,
		supporters = null,
		deadlineLabel = '',
		deadlineEnded = false,
		gifts = [],
		chipInHref,
		shareUrl,
		shareMessage,
		showGifts = true,
		onshare,
		extras
	}: {
		/** Host-confirmed amount received, in whole BSD dollars. */
		received: number;
		/** Goal amount in whole BSD dollars. */
		goal: number;
		supporters?: number | null;
		deadlineLabel?: string;
		deadlineEnded?: boolean;
		gifts?: GiftPreview[];
		chipInHref: string;
		shareUrl: string;
		shareMessage: string;
		showGifts?: boolean;
		onshare?: () => void;
		extras?: Snippet;
	} = $props();

	const money = new Intl.NumberFormat('en-BS', {
		style: 'currency',
		currency: 'BSD',
		maximumFractionDigits: 0
	});

	const percent = $derived(goal > 0 ? Math.min(100, Math.round((received / goal) * 100)) : 0);
	// Semicircle arc radius = 58 → circumference half = π * 58 ≈ 182.21
	const ARC_LEN = Math.PI * 58;
	const dashOffset = $derived(ARC_LEN * (1 - Math.min(100, Math.max(0, percent)) / 100));

	const topGift = $derived.by((): GiftPreview | null => {
		if (!showGifts || gifts.length === 0) return null;
		return gifts.reduce<GiftPreview | null>(
			(best, item) => (!best || item.amount > best.amount ? item : best),
			null
		);
	});

	const recentPreview = $derived.by((): GiftPreview[] => {
		if (!showGifts || gifts.length === 0) return [];
		const out: GiftPreview[] = [];
		for (const g of gifts) {
			if (topGift && g === topGift) continue;
			out.push(g);
			if (out.length >= 2) break;
		}
		return out;
	});

	function displayDonor(name: string): string {
		const trimmed = name.trim();
		if (!trimmed || trimmed.toLowerCase() === 'anonymous') return 'A neighbour';
		return trimmed;
	}

	function initialOf(name: string): string {
		const label = displayDonor(name);
		return (label[0] ?? 'N').toUpperCase();
	}

	function jumpToGifts() {
		if (!browser) return;
		document.getElementById('recent-gifts')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
	}
</script>

<div class="money-card">
	<div class="money-accent" aria-hidden="true"></div>
	<div class="money-inner">
		<!-- Semicircular progress gauge + raised total -->
		<div class="hero-progress">
			<div class="gauge" aria-hidden="true">
				<svg viewBox="0 0 140 80">
					<path class="gauge-track" d="M 12 72 A 58 58 0 0 1 128 72" />
					<path
						class="gauge-fill"
						d="M 12 72 A 58 58 0 0 1 128 72"
						stroke-dasharray={ARC_LEN}
						stroke-dashoffset={dashOffset}
					/>
				</svg>
				<div class="gauge-center tabular">
					<strong class="gauge-pct">{percent}%</strong>
					<span class="gauge-sub">Raised</span>
				</div>
			</div>

			<div class="amount-block">
				<p class="amount tabular">{money.format(received)}</p>
				<p class="amount-sub tabular">
					of <strong>{money.format(goal)}</strong> goal
					{#if supporters !== null}
						<span class="dot-sep" aria-hidden="true">·</span>
						<span>
							raised by <strong>{supporters.toLocaleString('en-BS')}</strong>
							{supporters === 1 ? 'person' : 'people'}
						</span>
					{/if}
				</p>
			</div>
		</div>

		<!-- Clean trust & deadline pills -->
		<div class="pill-row">
			<span class="meta-pill confirmed">
				<svg viewBox="0 0 16 16" aria-hidden="true">
					<path d="m3.5 8.5 3 3 6-6.5" />
				</svg>
				Confirmed by host
			</span>
			{#if deadlineLabel}
				<span class="meta-pill deadline" class:ended={deadlineEnded}>{deadlineLabel}</span>
			{/if}
			<span class="meta-pill fee">0% platform fee</span>
		</div>

		<!-- Primary CTAs -->
		<div class="cta-stack">
			<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- caller resolves href -->
			<a class="chipin-cta" href={chipInHref}>Chip in now</a>
			<div class="share-wrap">
				<ShareButtons url={shareUrl} message={shareMessage} {onshare} />
			</div>
		</div>

		<!-- Top & recent gifts list (GoFundMe-inspired momentum) -->
		{#if topGift}
			<div class="gifts-box">
				<div class="gifts-head">
					<span class="gifts-title">Community momentum</span>
					{#if gifts.length > 1}
						<button type="button" class="see-all-btn" onclick={jumpToGifts}>See all</button>
					{/if}
				</div>

				<ul class="gift-rows">
					<li class="gift-row top">
						<span class="gift-avatar gold" aria-hidden="true">{initialOf(topGift.name)}</span>
						<div class="gift-info">
							<span class="gift-name">{displayDonor(topGift.name)}</span>
							<span class="gift-meta">
								<strong class="tabular">{money.format(topGift.amount)}</strong>
								<span aria-hidden="true">·</span>
								<span class="top-tag">Top recent gift</span>
							</span>
						</div>
					</li>

					{#each recentPreview as gift, i (i)}
						<li class="gift-row">
							<span class="gift-avatar" aria-hidden="true">{initialOf(gift.name)}</span>
							<div class="gift-info">
								<span class="gift-name">{displayDonor(gift.name)}</span>
								<span class="gift-meta">
									<strong class="tabular">{money.format(gift.amount)}</strong>
									<span aria-hidden="true">·</span>
									<span>{gift.when}</span>
								</span>
							</div>
						</li>
					{/each}
				</ul>
			</div>
		{/if}

		{#if extras}
			<div class="extras-slot">
				{@render extras()}
			</div>
		{/if}

		<p class="card-note">
			Transfers go straight from your Bahamian bank to the host. Progress updates only once the host
			confirms receipt.
		</p>
	</div>
</div>

<style>
	.money-card {
		overflow: hidden;
		border: 1px solid var(--line);
		border-radius: var(--radius-lg);
		background: var(--surface);
		box-shadow: var(--shadow-md);
	}

	.money-accent {
		height: 5px;
		background: linear-gradient(90deg, var(--aqua) 0%, var(--aqua-bright) 58%, var(--gold) 100%);
	}

	.money-inner {
		display: grid;
		gap: 16px;
		padding: 20px 22px 22px;
	}

	/* ---- Semicircular gauge + amount ---- */
	.hero-progress {
		display: grid;
		justify-items: center;
		gap: 6px;
		text-align: center;
	}

	.gauge {
		position: relative;
		width: 156px;
		height: 86px;
	}

	.gauge svg {
		display: block;
		width: 100%;
		height: 100%;
		overflow: visible;
	}

	.gauge-track {
		fill: none;
		stroke: var(--paper-2);
		stroke-width: 11;
		stroke-linecap: round;
	}

	.gauge-fill {
		fill: none;
		stroke: var(--aqua);
		stroke-width: 11;
		stroke-linecap: round;
		transition: stroke-dashoffset 480ms var(--ease);
	}

	.gauge-center {
		position: absolute;
		right: 0;
		bottom: 4px;
		left: 0;
		display: grid;
		gap: 1px;
		text-align: center;
	}

	.gauge-pct {
		font-family: var(--font-display);
		font-size: 1.5rem;
		font-weight: 800;
		line-height: 1;
		color: var(--ink);
		letter-spacing: -0.02em;
	}

	.gauge-sub {
		font-size: 0.72rem;
		font-weight: 700;
		color: var(--ink-60);
		text-transform: uppercase;
		letter-spacing: 0.06em;
	}

	.amount-block {
		display: grid;
		gap: 4px;
	}

	.amount {
		margin: 0;
		font-family: var(--font-display);
		font-size: clamp(1.85rem, 3.2vw, 2.25rem);
		font-weight: 800;
		line-height: 1.05;
		color: var(--aqua-deep);
		letter-spacing: -0.025em;
	}

	.amount-sub {
		margin: 0;
		color: var(--ink-60);
		font-size: var(--text-sm);
		line-height: 1.4;
	}

	.amount-sub strong {
		color: var(--ink);
		font-weight: 700;
	}

	.dot-sep {
		margin: 0 5px;
		color: var(--border-strong);
	}

	/* ---- Meta pills ---- */
	.pill-row {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: 6px;
	}

	.meta-pill {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		padding: 4px 10px;
		border-radius: var(--radius-full);
		font-size: var(--text-xs);
		font-weight: 700;
		line-height: 1.2;
	}

	.meta-pill.confirmed {
		background: var(--received-tint);
		color: var(--status-received);
	}

	.meta-pill.confirmed svg {
		width: 13px;
		height: 13px;
		fill: none;
		stroke: currentColor;
		stroke-width: 2.4;
		stroke-linecap: round;
		stroke-linejoin: round;
	}

	.meta-pill.deadline {
		background: var(--gold-tint);
		color: #8a5a00;
	}

	.meta-pill.deadline.ended {
		background: var(--paper-2);
		color: var(--ink-60);
	}

	.meta-pill.fee {
		background: var(--aqua-tint);
		color: var(--aqua-deep);
	}

	/* ---- CTAs ---- */
	.cta-stack {
		display: grid;
		gap: 10px;
	}

	.chipin-cta {
		display: inline-flex;
		width: 100%;
		min-height: 50px;
		align-items: center;
		justify-content: center;
		padding: 12px 22px;
		border-radius: var(--radius-full);
		background: var(--aqua-deep);
		color: #fff;
		font-family: var(--font-display);
		font-size: var(--text-md);
		font-weight: 800;
		text-decoration: none;
		box-shadow: 0 6px 16px rgb(3 109 103 / 24%);
		transition:
			background-color var(--dur-fast) var(--ease),
			transform var(--dur-fast) var(--ease);
	}

	.chipin-cta:hover {
		background: var(--aqua-press);
		transform: translateY(-1px);
	}

	.share-wrap {
		display: flex;
		justify-content: center;
	}

	/* ---- Top & recent gifts ---- */
	.gifts-box {
		display: grid;
		gap: 10px;
		padding-top: 14px;
		border-top: 1px solid var(--line);
	}

	.gifts-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
	}

	.gifts-title {
		color: var(--ink-60);
		font-size: var(--text-xs);
		font-weight: 700;
		letter-spacing: 0.04em;
		text-transform: uppercase;
	}

	.see-all-btn {
		padding: 2px 9px;
		border: 1px solid var(--line);
		border-radius: var(--radius-full);
		background: var(--paper);
		color: var(--aqua-deep);
		font: inherit;
		font-size: var(--text-xs);
		font-weight: 700;
		cursor: pointer;
	}

	.see-all-btn:hover {
		border-color: var(--aqua);
		background: var(--aqua-tint);
	}

	.gift-rows {
		display: grid;
		gap: 10px;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.gift-row {
		display: flex;
		align-items: center;
		gap: 11px;
	}

	.gift-avatar {
		display: grid;
		width: 34px;
		height: 34px;
		flex: none;
		place-items: center;
		border-radius: 50%;
		background: var(--aqua-tint);
		color: var(--aqua-deep);
		font-size: 0.82rem;
		font-weight: 800;
	}

	.gift-avatar.gold {
		background: var(--gold-tint);
		color: #8a5a00;
	}

	.gift-info {
		display: grid;
		gap: 1px;
		min-width: 0;
	}

	.gift-name {
		font-size: var(--text-sm);
		font-weight: 700;
		color: var(--ink);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.gift-meta {
		display: inline-flex;
		align-items: center;
		gap: 5px;
		color: var(--ink-60);
		font-size: var(--text-xs);
	}

	.gift-meta strong {
		color: var(--ink);
		font-weight: 700;
	}

	.top-tag {
		color: #8a5a00;
		font-weight: 700;
	}

	.extras-slot {
		display: grid;
		gap: 8px;
		padding-top: 10px;
		border-top: 1px solid var(--line);
	}

	.card-note {
		margin: 0;
		padding-top: 12px;
		border-top: 1px solid var(--line);
		color: var(--ink-60);
		font-size: var(--text-xs);
		line-height: 1.5;
	}

	@media (prefers-reduced-motion: reduce) {
		.gauge-fill,
		.chipin-cta {
			transition: none;
		}

		.chipin-cta:hover {
			transform: none;
		}
	}
</style>
