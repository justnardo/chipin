<script lang="ts">
	/** How visitors move from looking, to sharing, to giving, to a host-confirmed gift. */
	import { compactNumber, stepRate } from '#lib/adminCharts.ts';

	let {
		steps
	}: {
		steps: { label: string; hint: string; value: number }[];
	} = $props();

	const max = $derived(Math.max(1, ...steps.map((s) => s.value)));
</script>

<ol class="funnel">
	{#each steps as step, i (step.label)}
		{@const rate = i > 0 ? stepRate(step.value, steps[i - 1].value) : null}
		<li>
			<div class="row-head">
				<span class="name">{step.label}</span>
				<span class="val tabular">{compactNumber(step.value)}</span>
			</div>
			<div class="track" title="{step.label}: {step.value.toLocaleString('en-US')}">
				<div
					class="fill"
					style:width="{step.value > 0 ? Math.max(2, (step.value / max) * 100) : 0}%"
					style:opacity={1 - i * 0.16}
				></div>
			</div>
			<p class="hint">
				{step.hint}{#if rate !== null}&nbsp;· <strong class="tabular">{rate}%</strong> of the step before{/if}
			</p>
		</li>
	{/each}
</ol>

<style>
	.funnel {
		display: grid;
		gap: var(--space-4);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.row-head {
		display: flex;
		justify-content: space-between;
		gap: var(--space-2);
		margin-bottom: 6px;
		font-size: var(--text-sm);
	}

	.name {
		color: var(--ink);
		font-weight: 700;
	}

	.val {
		color: var(--ink);
		font-family: var(--font-display);
		font-weight: 800;
	}

	.track {
		height: 14px;
		border-radius: 0 4px 4px 0;
		background: var(--paper-2);
	}

	.fill {
		height: 100%;
		border-radius: 0 4px 4px 0;
		background: var(--aqua);
		transition: width var(--dur-slow) var(--ease);
	}

	.hint {
		margin: 5px 0 0;
		color: var(--ink-60);
		font-size: var(--text-xs);
	}

	.hint strong {
		color: var(--ink);
	}
</style>
