<script lang="ts">
	/**
	 * Overdue transfer nudge banner + Daily Host Digest preference bar.
	 *
	 * Surfaces transfers that have passed their Bahamian bank clearing window
	 * without confirmation and lets hosts opt into a morning digest summary.
	 */
	import { browser } from '$app/env';
	import { formatBsd } from '#lib/prototype/reports.ts';

	const DIGEST_KEY = 'chipin.host.dailyDigest.v1';

	let {
		overdueCount = 0,
		overdueCents = 0,
		pendingCount = 0,
		onreview
	}: {
		overdueCount?: number;
		overdueCents?: number;
		pendingCount?: number;
		onreview?: () => void;
	} = $props();

	let alertsEnabled = $state(true);
	let savedNote = $state('');

	$effect(() => {
		if (!browser) return;
		try {
			const raw = localStorage.getItem(DIGEST_KEY);
			if (raw === '0') alertsEnabled = false;
			else if (raw === '1') alertsEnabled = true;
		} catch {
			// Storage unavailable; keep default.
		}
	});

	function toggleAlerts() {
		alertsEnabled = !alertsEnabled;
		if (browser) {
			try {
				localStorage.setItem(DIGEST_KEY, alertsEnabled ? '1' : '0');
			} catch {
				// Ignore storage errors.
			}
		}
		savedNote = alertsEnabled
			? 'Overdue transfer alerts enabled on this device.'
			: 'Overdue banner hidden on this device — waiting transfers still stay in your queue.';
		setTimeout(() => {
			savedNote = '';
		}, 3500);
	}
</script>

<section class="nudge-stack" aria-label="Overdue transfer alerts">
	{#if overdueCount > 0 && alertsEnabled}
		<div class="overdue-banner" role="status">
			<div class="overdue-left">
				<span class="pulse-dot" aria-hidden="true"></span>
				<div class="overdue-copy">
					<p class="overdue-eyebrow">Overdue transfer check</p>
					<h3>
						{overdueCount === 1
							? '1 transfer has passed its expected bank clearing window'
							: `${overdueCount} transfers have passed their expected bank clearing window`}
					</h3>
					<p class="overdue-sub">
						{#if overdueCents > 0}
							<strong>{formatBsd(overdueCents)}</strong> is waiting for your bank-statement check.
						{/if}
						Confirming promptly keeps your progress bar accurate and reassures supporters.
					</p>
				</div>
			</div>
			{#if onreview}
				<button type="button" class="overdue-cta" onclick={onreview}>
					Review waiting transfers →
				</button>
			{/if}
		</div>
	{/if}

	<div class="digest-bar">
		<div class="digest-info">
			<span class="digest-icon" aria-hidden="true">
				<svg
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					stroke-width="2"
					stroke-linecap="round"
					stroke-linejoin="round"
				>
					<path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
					<path d="M13.73 21a2 2 0 0 1-3.46 0" />
				</svg>
			</span>
			<div>
				<p class="digest-title">
					Overdue transfer alerts
					<span class="digest-pill" class:on={alertsEnabled}>
						{alertsEnabled ? 'On · This device' : 'Muted'}
					</span>
				</p>
				<p class="digest-sub">
					{#if savedNote}
						{savedNote}
					{:else if pendingCount > 0}
						{pendingCount} waiting {pendingCount === 1 ? 'transfer' : 'transfers'} right now. Highlights
						any transfer past its bank clearing window; live campaigns also email reminders automatically.
					{:else}
						Highlights transfers past their Bahamian bank clearing window on this dashboard. Live
						campaigns also send automatic email reminders for waiting gifts.
					{/if}
				</p>
			</div>
		</div>

		<button
			type="button"
			class="switch"
			class:checked={alertsEnabled}
			role="switch"
			aria-checked={alertsEnabled}
			aria-label="Toggle overdue transfer alerts on this device"
			onclick={toggleAlerts}
		>
			<span class="thumb" aria-hidden="true"></span>
		</button>
	</div>
</section>

<style>
	.nudge-stack {
		display: grid;
		gap: var(--space-3);
	}

	.overdue-banner {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-4);
		padding: var(--space-4) var(--space-5);
		border: 1.5px solid #e6a873;
		border-radius: var(--radius-lg);
		background: linear-gradient(135deg, #fff5eb 0%, #fdf8ec 100%);
		box-shadow: 0 4px 16px -6px rgb(154 74 11 / 0.16);
	}

	.overdue-left {
		display: flex;
		align-items: flex-start;
		gap: var(--space-3);
		flex: 1 1 280px;
	}

	.pulse-dot {
		flex: none;
		width: 12px;
		height: 12px;
		margin-top: 5px;
		border-radius: 50%;
		background: #c8521a;
		box-shadow: 0 0 0 4px rgb(200 82 26 / 0.18);
	}

	.overdue-copy {
		display: grid;
		gap: 3px;
	}

	.overdue-eyebrow {
		margin: 0;
		color: #9a4a0b;
		font-size: var(--text-xs);
		font-weight: 800;
		letter-spacing: 0.06em;
		text-transform: uppercase;
	}

	.overdue-copy h3 {
		margin: 0;
		color: var(--ink);
		font-size: var(--text-md);
		line-height: 1.25;
	}

	.overdue-sub {
		margin: 0;
		color: #4f3b28;
		font-size: var(--text-xs);
		line-height: 1.5;
	}

	.overdue-cta {
		flex: none;
		min-height: 40px;
		padding: 0 18px;
		border: 0;
		border-radius: var(--radius-full);
		background: #9a4a0b;
		color: white;
		font-family: var(--font-body);
		font-size: var(--text-xs);
		font-weight: 800;
		cursor: pointer;
		transition: background-color var(--dur-fast) var(--ease);
	}

	.overdue-cta:hover {
		background: #7c3a07;
	}

	.digest-bar {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-4);
		padding: var(--space-4) var(--space-5);
		border: 1px solid var(--line);
		border-radius: var(--radius-lg);
		background: var(--surface);
		box-shadow: var(--shadow-sm);
	}

	.digest-info {
		display: flex;
		align-items: flex-start;
		gap: var(--space-3);
		min-width: 0;
	}

	.digest-icon {
		display: grid;
		place-items: center;
		flex: none;
		width: 38px;
		height: 38px;
		border-radius: var(--radius-md);
		background: var(--aqua-tint);
		color: var(--aqua-deep);
	}

	.digest-icon svg {
		width: 19px;
		height: 19px;
	}

	.digest-title {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px;
		margin: 0;
		color: var(--ink);
		font-size: var(--text-sm);
		font-weight: 800;
	}

	.digest-pill {
		padding: 2px 9px;
		border-radius: var(--radius-full);
		background: var(--paper-2);
		color: var(--ink-60);
		font-size: 0.72rem;
		font-weight: 700;
	}

	.digest-pill.on {
		background: var(--aqua-tint);
		color: var(--aqua-deep);
	}

	.digest-sub {
		margin: 3px 0 0;
		color: var(--ink-60);
		font-size: var(--text-xs);
		line-height: 1.45;
	}

	.switch {
		position: relative;
		flex: none;
		width: 48px;
		height: 28px;
		padding: 3px;
		border: 1.5px solid var(--border-strong);
		border-radius: var(--radius-full);
		background: var(--paper-2);
		cursor: pointer;
		transition:
			background-color var(--dur-fast) var(--ease),
			border-color var(--dur-fast) var(--ease);
	}

	.switch.checked {
		border-color: var(--aqua-deep);
		background: var(--aqua-deep);
	}

	.thumb {
		display: block;
		width: 19px;
		height: 19px;
		border-radius: 50%;
		background: white;
		box-shadow: 0 1px 3px rgb(0 0 0 / 0.2);
		transition: transform var(--dur-fast) var(--ease);
	}

	.switch.checked .thumb {
		transform: translateX(20px);
	}

	@media (max-width: 600px) {
		.overdue-banner,
		.digest-bar {
			padding: var(--space-4);
		}

		.overdue-cta {
			width: 100%;
		}
	}
</style>
