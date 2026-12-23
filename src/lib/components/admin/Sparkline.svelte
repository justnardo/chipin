<script lang="ts">
	/** A tiny trend line for a KPI tile. Decorative: the tile states the number. */
	import { areaPath, linePath } from '#lib/adminCharts.ts';

	let { values, color = 'var(--aqua)' }: { values: number[]; color?: string } = $props();

	const W = 120;
	const H = 32;
	const max = $derived(Math.max(1, ...values));
	const line = $derived(linePath(values, W, H - 4, max));
	const area = $derived(areaPath(values, W, H - 4, max));
	const last = $derived(values.length ? values[values.length - 1] : 0);
	const lastY = $derived(H - 4 - (Math.max(0, last) / max) * (H - 4));
</script>

<svg class="spark" viewBox="-4 -4 {W + 8} {H + 4}" aria-hidden="true" preserveAspectRatio="none">
	{#if values.length > 1}
		<path d={area} fill={color} opacity="0.12" />
		<path
			d={line}
			fill="none"
			stroke={color}
			stroke-width="2"
			stroke-linejoin="round"
			stroke-linecap="round"
			vector-effect="non-scaling-stroke"
		/>
		<circle cx={W} cy={lastY} r="3.5" fill={color} stroke="var(--surface)" stroke-width="2" />
	{/if}
</svg>

<style>
	.spark {
		display: block;
		width: 100%;
		height: 36px;
		overflow: visible;
	}
</style>
