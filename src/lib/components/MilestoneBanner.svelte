<script lang="ts">
	/**
	 * Automatic milestone callout celebrating campaign momentum at 50%, 80%, and 100%.
	 * Renders nothing below 50% so early campaigns stay uncluttered.
	 */
	let {
		received,
		goal
	}: {
		/** Host-confirmed amount received, in whole BSD dollars. */
		received: number;
		/** Goal amount in whole BSD dollars. */
		goal: number;
	} = $props();

	const money = new Intl.NumberFormat('en-BS', {
		style: 'currency',
		currency: 'BSD',
		maximumFractionDigits: 0
	});

	const ratio = $derived(goal > 0 ? received / goal : 0);
	const displayPercent = $derived(
		ratio >= 1 ? 100 : Math.min(99, Math.max(0, Math.floor(ratio * 100)))
	);
	const remaining = $derived(Math.max(1, Math.ceil(goal - received)));

	const milestone = $derived.by(() => {
		if (goal <= 0 || ratio < 0.5) return null;
		if (ratio >= 1) {
			return {
				tone: 'goal' as const,
				badge: 'Goal reached!',
				headline: 'This fundraiser hit its target.',
				body: 'Every extra dollar still goes straight to the organiser with 0% platform fees.'
			};
		}
		if (ratio >= 0.8) {
			return {
				tone: 'almost' as const,
				badge: `${displayPercent}% funded`,
				headline: `Almost there — just ${money.format(remaining)} left to go.`,
				body: 'A few more shares or gifts can push this fundraiser across the finish line.'
			};
		}
		return {
			tone: 'halfway' as const,
			badge: 'Halfway there',
			headline: `${displayPercent}% of the goal already confirmed by the host.`,
			body: 'Thank you to everyone who has chipped in and shared so far.'
		};
	});
</script>

{#if milestone}
	<div class="milestone tone-{milestone.tone}" role="status">
		<span class="icon" aria-hidden="true">
			{#if milestone.tone === 'goal'}
				<svg viewBox="0 0 24 24">
					<path d="M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.4 6.7 19.4l1.2-6L3.4 9.3l6-.7L12 3Z" />
				</svg>
			{:else if milestone.tone === 'almost'}
				<svg viewBox="0 0 24 24">
					<path d="M13 3L4 14h7l-1 7 9-11h-7l1-7Z" />
				</svg>
			{:else}
				<svg viewBox="0 0 24 24">
					<path d="M4 17l6-6 4 4 6-8" />
					<path d="M15 7h5v5" />
				</svg>
			{/if}
		</span>
		<div class="copy">
			<div class="top">
				<span class="badge tabular">{milestone.badge}</span>
				<strong>{milestone.headline}</strong>
			</div>
			<p>{milestone.body}</p>
		</div>
	</div>
{/if}

<style>
	.milestone {
		display: flex;
		align-items: flex-start;
		gap: 14px;
		padding: 16px 20px;
		border: 1px solid var(--line);
		border-radius: var(--radius-lg);
		box-shadow: var(--shadow-sm);
	}

	.milestone.tone-halfway {
		border-color: rgb(5 163 155 / 28%);
		background: linear-gradient(135deg, #f2fbfa 0%, #fffdfa 100%);
	}

	.milestone.tone-almost {
		border-color: rgb(217 151 26 / 35%);
		background: linear-gradient(135deg, #fef8e8 0%, #fffdfa 100%);
	}

	.milestone.tone-goal {
		border-color: rgb(22 102 61 / 30%);
		background: linear-gradient(135deg, #eaf6ef 0%, #fef9ea 100%);
	}

	.icon {
		display: grid;
		width: 40px;
		height: 40px;
		flex: none;
		place-items: center;
		border-radius: 12px;
	}

	.tone-halfway .icon {
		background: var(--aqua-tint);
		color: var(--aqua-deep);
	}

	.tone-almost .icon {
		background: var(--gold-tint);
		color: #8a5a00;
	}

	.tone-goal .icon {
		background: var(--received-tint);
		color: var(--status-received);
	}

	.icon svg {
		width: 20px;
		height: 20px;
		fill: none;
		stroke: currentColor;
		stroke-width: 2;
		stroke-linecap: round;
		stroke-linejoin: round;
	}

	.copy {
		display: grid;
		gap: 4px;
		min-width: 0;
	}

	.top {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px;
	}

	.badge {
		padding: 2px 9px;
		border-radius: var(--radius-full);
		font-size: 0.7rem;
		font-weight: 800;
		letter-spacing: 0.04em;
		text-transform: uppercase;
	}

	.tone-halfway .badge {
		background: var(--aqua-deep);
		color: #fff;
	}

	.tone-almost .badge {
		background: var(--gold);
		color: var(--ink);
	}

	.tone-goal .badge {
		background: var(--status-received);
		color: #fff;
	}

	.top strong {
		font-family: var(--font-display);
		font-size: var(--text-base);
		color: var(--ink);
		line-height: 1.3;
	}

	p {
		margin: 0;
		color: var(--ink-60);
		font-size: var(--text-sm);
		line-height: 1.45;
	}
</style>
