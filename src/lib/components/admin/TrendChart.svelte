<script lang="ts">
	/**
	 * Daily trend for one measure: line + soft wash, clean y ticks, a crosshair
	 * that snaps to the nearest day, and a table view so no value is hover-only.
	 */
	import { areaPath, dayLabel, linePath, niceTicks, type TrendPoint } from '#lib/adminCharts.ts';

	let {
		points,
		label,
		format = (v: number) => v.toLocaleString('en-US'),
		color = '#05a39b'
	}: {
		points: TrendPoint[];
		label: string;
		format?: (v: number) => string;
		color?: string;
	} = $props();

	let width = $state(640);
	const H = 230;
	const M = { top: 14, right: 16, bottom: 28, left: 48 };

	const plotW = $derived(Math.max(120, width - M.left - M.right));
	const plotH = H - M.top - M.bottom;
	const values = $derived(points.map((p) => p.value));
	const ticks = $derived(niceTicks(Math.max(0, ...values)));
	const top = $derived(ticks[ticks.length - 1] || 1);
	const line = $derived(linePath(values, plotW, plotH, top));
	const area = $derived(areaPath(values, plotW, plotH, top));
	const stepX = $derived(points.length > 1 ? plotW / (points.length - 1) : 0);
	const total = $derived(values.reduce((a, b) => a + b, 0));
	const peak = $derived(
		points.reduce<TrendPoint | null>((best, p) => (!best || p.value > best.value ? p : best), null)
	);

	/** Every few days gets an x label so they never collide. */
	const labelEvery = $derived(Math.max(1, Math.ceil(points.length / Math.max(2, plotW / 74))));

	let active = $state<number | null>(null);

	function xAt(i: number): number {
		return points.length > 1 ? i * stepX : plotW / 2;
	}
	function yAt(v: number): number {
		return plotH - (Math.max(0, v) / top) * plotH;
	}

	function onMove(event: PointerEvent) {
		const svg = (event.currentTarget as SVGRectElement).ownerSVGElement;
		if (!svg || points.length === 0) return;
		const rect = svg.getBoundingClientRect();
		const x = event.clientX - rect.left - M.left;
		active =
			points.length > 1 ? Math.min(points.length - 1, Math.max(0, Math.round(x / stepX))) : 0;
	}

	function onKey(event: KeyboardEvent) {
		if (points.length === 0) return;
		if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
			event.preventDefault();
			const start = active ?? points.length - 1;
			active = Math.min(
				points.length - 1,
				Math.max(0, start + (event.key === 'ArrowRight' ? 1 : -1))
			);
		} else if (event.key === 'Escape') {
			active = null;
		}
	}

	const tipLeft = $derived(active === null ? 0 : M.left + xAt(active));
	const tipFlip = $derived(active !== null && tipLeft > width - 150);
</script>

<div class="trend" bind:clientWidth={width}>
	<div class="trend-summary">
		<p class="trend-total tabular">{format(total)}</p>
		<p class="trend-note">
			{label} in this period{#if peak && peak.value > 0}&nbsp;· busiest day {dayLabel(peak.day)} ({format(
					peak.value
				)}){/if}
		</p>
	</div>

	<div class="plot">
		<svg
			{width}
			height={H}
			role="slider"
			aria-label="{label} per day. Use the left and right arrow keys to read each day."
			aria-valuemin="0"
			aria-valuemax={Math.max(0, points.length - 1)}
			aria-valuenow={active ?? Math.max(0, points.length - 1)}
			aria-valuetext={points.length
				? `${dayLabel(points[active ?? points.length - 1].day)}: ${format(points[active ?? points.length - 1].value)}`
				: 'No data'}
			tabindex="0"
			onkeydown={onKey}
			onblur={() => (active = null)}
		>
			<g transform="translate({M.left},{M.top})">
				{#each ticks as t (t)}
					<line class="grid" x1="0" x2={plotW} y1={yAt(t)} y2={yAt(t)} />
					<text class="tick" x="-10" y={yAt(t)} dy="0.32em" text-anchor="end">{format(t)}</text>
				{/each}

				{#if points.length > 0}
					<path d={area} fill={color} opacity="0.1" />
					<path
						d={line}
						fill="none"
						stroke={color}
						stroke-width="2"
						stroke-linejoin="round"
						stroke-linecap="round"
					/>
					<circle
						cx={xAt(points.length - 1)}
						cy={yAt(values[values.length - 1])}
						r="4"
						fill={color}
						stroke="var(--surface)"
						stroke-width="2"
					/>
				{/if}

				{#each points as p, i (p.day)}
					{#if i % labelEvery === 0 || i === points.length - 1}
						{#if i === points.length - 1 || points.length - 1 - i >= labelEvery}
							<text
								class="tick"
								x={xAt(i)}
								y={plotH + 19}
								text-anchor={i === 0 ? 'start' : i === points.length - 1 ? 'end' : 'middle'}
								>{dayLabel(p.day)}</text
							>
						{/if}
					{/if}
				{/each}

				{#if active !== null && points[active]}
					<line class="cross" x1={xAt(active)} x2={xAt(active)} y1="0" y2={plotH} />
					<circle
						cx={xAt(active)}
						cy={yAt(points[active].value)}
						r="5"
						fill={color}
						stroke="var(--surface)"
						stroke-width="2"
					/>
				{/if}

				<rect
					class="hit"
					x={-Math.min(stepX / 2, 12)}
					y="0"
					width={plotW + Math.min(stepX, 24)}
					height={plotH}
					onpointermove={onMove}
					onpointerleave={() => (active = null)}
					role="presentation"
				/>
			</g>
		</svg>

		{#if total === 0}
			<p class="empty-note">Nothing yet. This fills in as people use ChipIn.</p>
		{/if}

		{#if active !== null && points[active]}
			<div class="tip" class:flip={tipFlip} style:left="{tipLeft}px" role="status">
				<strong class="tabular">{format(points[active].value)}</strong>
				<span>{label} · {dayLabel(points[active].day)}</span>
			</div>
		{/if}
	</div>

	<details class="table-view">
		<summary>Show as a table</summary>
		<table>
			<thead>
				<tr><th scope="col">Day</th><th scope="col">{label}</th></tr>
			</thead>
			<tbody>
				{#each [...points].reverse() as p (p.day)}
					<tr><td>{dayLabel(p.day)}</td><td class="tabular">{format(p.value)}</td></tr>
				{/each}
			</tbody>
		</table>
	</details>
</div>

<style>
	.trend {
		display: grid;
		gap: var(--space-3);
		min-width: 0;
	}

	.trend-summary {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: 4px 12px;
	}

	.trend-total {
		margin: 0;
		color: var(--ink);
		font-family: var(--font-display);
		font-size: clamp(1.6rem, 3vw, 2.1rem);
		font-weight: 800;
		line-height: 1;
	}

	.trend-note {
		margin: 0;
		color: var(--ink-60);
		font-size: var(--text-sm);
	}

	.plot {
		position: relative;
	}

	svg {
		display: block;
		max-width: 100%;
		border-radius: var(--radius-sm);
		touch-action: pan-y;
	}

	svg:focus-visible {
		outline: none;
		box-shadow: var(--ring);
	}

	.grid {
		stroke: var(--paper-2);
		stroke-width: 1;
	}

	.tick {
		fill: var(--ink-60);
		font-family: var(--font-body);
		font-size: 11px;
		font-variant-numeric: tabular-nums;
	}

	.cross {
		stroke: var(--ink-40);
		stroke-width: 1;
	}

	.hit {
		fill: transparent;
		cursor: crosshair;
	}

	.tip {
		position: absolute;
		top: 4px;
		display: grid;
		gap: 2px;
		min-width: 120px;
		padding: 8px 10px;
		border: 1px solid var(--line);
		border-radius: var(--radius-sm);
		background: var(--surface);
		box-shadow: var(--shadow-md);
		transform: translateX(10px);
		pointer-events: none;
	}

	.tip.flip {
		transform: translateX(calc(-100% - 10px));
	}

	.tip strong {
		color: var(--ink);
		font-family: var(--font-display);
		font-size: var(--text-md);
	}

	.tip span {
		color: var(--ink-60);
		font-size: var(--text-xs);
	}

	.empty-note {
		position: absolute;
		top: 42%;
		left: 50%;
		margin: 0;
		padding: 6px 12px;
		border-radius: var(--radius-full);
		background: var(--paper-2);
		color: var(--ink-60);
		font-size: var(--text-xs);
		font-weight: 700;
		white-space: nowrap;
		transform: translate(-50%, -50%);
		pointer-events: none;
	}

	.table-view summary {
		width: fit-content;
		color: var(--aqua-deep);
		font-size: var(--text-xs);
		font-weight: 700;
		cursor: pointer;
	}

	.table-view summary:hover {
		color: var(--ink);
	}

	table {
		width: 100%;
		max-width: 360px;
		margin-top: var(--space-2);
		border-collapse: collapse;
		font-size: var(--text-xs);
	}

	th,
	td {
		padding: 5px 8px;
		border-bottom: 1px solid var(--paper-2);
		text-align: left;
	}

	th {
		color: var(--ink-60);
		font-weight: 700;
	}

	td.tabular {
		text-align: right;
	}

	th:last-child {
		text-align: right;
	}
</style>
