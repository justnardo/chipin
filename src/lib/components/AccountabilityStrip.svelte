<script lang="ts">
	/**
	 * Factual community accountability signals for campaign pages.
	 *
	 * Surfaces observable host activity and reviewer-checked account-name match
	 * without ever implying ChipIn holds funds or guarantees how money is used.
	 */
	import { resolve } from '$app/paths';
	import { buildAccountabilitySignals } from '#lib/trust.ts';

	let {
		confirmedGifts = null,
		updateCount = 0,
		verifiedCohosts = 0,
		bankMatched = false
	}: {
		confirmedGifts?: number | null;
		updateCount?: number;
		verifiedCohosts?: number;
		bankMatched?: boolean;
	} = $props();

	const signals = $derived(
		buildAccountabilitySignals({ confirmedGifts, updateCount, verifiedCohosts, bankMatched })
	);
</script>

{#if signals.length > 0}
	<section class="acct-strip" aria-label="Community accountability signals">
		<div class="acct-head">
			<span class="acct-eyebrow">Community accountability</span>
			<a class="acct-link" href={resolve('trust')}>How trust works →</a>
		</div>
		<ul class="acct-list">
			{#each signals as signal (signal.id)}
				<li class="acct-pill" title={signal.detail}>
					<span
						class="acct-ico"
						class:gold={signal.icon === 'bank' || signal.icon === 'users'}
						aria-hidden="true"
					>
						{#if signal.icon === 'bank'}
							<svg viewBox="0 0 20 20">
								<path d="M2.5 7.5 10 3.5l7.5 4"></path>

								<path d="M4.5 8.5v6M8 8.5v6M12 8.5v6M15.5 8.5v6M2.5 16h15"></path>
							</svg>
						{:else if signal.icon === 'check'}
							<svg viewBox="0 0 20 20">
								<circle cx="10" cy="10" r="7.5"></circle>
								<path d="m6.8 10.2 2.2 2.2 4.3-4.5"></path>
							</svg>
						{:else if signal.icon === 'update'}
							<svg viewBox="0 0 20 20">
								<rect x="3.5" y="4" width="13" height="12" rx="2.5"></rect>
								<path d="M6.8 8h6.4M6.8 11.5h4.2"></path>
							</svg>
						{:else}
							<svg viewBox="0 0 20 20">
								<circle cx="7.5" cy="7.5" r="2.8"></circle>
								<path d="M3 15.5a4.5 4.5 0 0 1 9 0"></path>
								<circle cx="13.8" cy="8.2" r="2.1"></circle>
								<path d="M12.2 15.5a3.5 3.5 0 0 1 4.8-1.4"></path>
							</svg>
						{/if}
					</span>
					<span>{signal.label}</span>
				</li>
			{/each}
		</ul>
	</section>
{/if}

<style>
	.acct-strip {
		display: grid;
		gap: 10px;
		padding: var(--space-4);
		border: 1px solid var(--line);
		border-radius: var(--radius-md);
		background: var(--surface);
	}

	.acct-head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
	}

	.acct-eyebrow {
		color: var(--ink-60);
		font-size: 11px;
		font-weight: 800;
		letter-spacing: 0.06em;
		text-transform: uppercase;
	}

	.acct-link {
		color: var(--aqua-deep);
		font-size: var(--text-xs);
		font-weight: 700;
		text-decoration: none;
	}

	.acct-link:hover {
		text-decoration: underline;
	}

	.acct-list {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.acct-pill {
		display: inline-flex;
		align-items: center;
		gap: 7px;
		padding: 6px 12px 6px 8px;
		border: 1px solid var(--line);
		border-radius: var(--radius-full);
		background: var(--paper);
		color: var(--ink);
		font-size: var(--text-xs);
		font-weight: 700;
	}

	.acct-ico {
		display: grid;
		width: 22px;
		height: 22px;
		place-items: center;
		border-radius: 50%;
		background: var(--aqua-tint);
		color: var(--aqua-deep);
		flex: none;
	}

	.acct-ico.gold {
		background: var(--gold-tint);
		color: #6b4700;
	}

	.acct-ico svg {
		width: 14px;
		height: 14px;
		fill: none;
		stroke: currentColor;
		stroke-linecap: round;
		stroke-linejoin: round;
		stroke-width: 1.9;
	}
</style>
