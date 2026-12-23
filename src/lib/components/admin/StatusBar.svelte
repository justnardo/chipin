<script lang="ts">
	/** Where every campaign sits right now: one segmented bar plus a legend with counts. */
	let {
		groups
	}: {
		groups: { key: string; label: string; color: string; count: number }[];
	} = $props();

	const total = $derived(groups.reduce((a, g) => a + g.count, 0));
	const shown = $derived(groups.filter((g) => g.count > 0));
	let hover = $state<string | null>(null);
</script>

{#if total === 0}
	<p class="empty">No campaigns yet. Once hosts start one, you'll see where each one is here.</p>
{:else}
	<div class="bar" role="img" aria-label="Campaigns by status">
		{#each shown as g (g.key)}
			<span
				class="seg"
				class:dim={hover !== null && hover !== g.key}
				style:flex-grow={g.count}
				style:background={g.color}
				title="{g.label}: {g.count}"
				onpointerenter={() => (hover = g.key)}
				onpointerleave={() => (hover = null)}
				role="presentation"
			></span>
		{/each}
	</div>
{/if}

<ul class="legend">
	{#each groups as g (g.key)}
		<li
			class:dim={hover !== null && hover !== g.key}
			onpointerenter={() => (hover = g.key)}
			onpointerleave={() => (hover = null)}
		>
			<span class="swatch" style:background={g.color} aria-hidden="true"></span>
			<span class="label">{g.label}</span>
			<span class="count tabular">{g.count}</span>
			<span class="pct tabular">{total ? Math.round((g.count / total) * 100) : 0}%</span>
		</li>
	{/each}
</ul>

<style>
	.bar {
		display: flex;
		gap: 2px;
		height: 22px;
		overflow: hidden;
		border-radius: 4px;
		background: var(--surface);
	}

	.seg {
		min-width: 6px;
		transition: opacity var(--dur-fast) var(--ease);
	}

	.seg.dim,
	li.dim {
		opacity: 0.35;
	}

	.legend {
		display: grid;
		gap: 8px;
		margin: var(--space-3) 0 0;
		padding: 0;
		list-style: none;
	}

	.legend li {
		display: grid;
		grid-template-columns: 12px 1fr auto 42px;
		align-items: center;
		gap: 10px;
		font-size: var(--text-sm);
		transition: opacity var(--dur-fast) var(--ease);
	}

	.swatch {
		width: 12px;
		height: 12px;
		border-radius: 3px;
	}

	.label {
		color: var(--ink);
	}

	.count {
		color: var(--ink);
		font-weight: 800;
	}

	.pct {
		color: var(--ink-60);
		font-size: var(--text-xs);
		text-align: right;
	}

	.empty {
		margin: 0;
		color: var(--ink-60);
		font-size: var(--text-sm);
	}
</style>
