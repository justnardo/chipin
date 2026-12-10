<script lang="ts">
	/**
	 * "Verified host" / "Verified organisation" badge.
	 *
	 * Tapping it explains exactly what ChipIn checked (identity, optional organisation
	 * authority, and optional receiving bank-account name match) AND what it does not
	 * guarantee (how funds are spent, since ChipIn is non-custodial).
	 */
	import { resolve } from '$app/paths';
	import { badgeLabel, badgeSummary, type VerificationKind } from '#lib/trust.ts';

	let {
		size = 'md',
		kind = 'person',
		bankMatched = false
	}: {
		size?: 'sm' | 'md';
		kind?: VerificationKind;
		bankMatched?: boolean;
	} = $props();

	let open = $state(false);
	let wrapEl = $state<HTMLSpanElement | null>(null);
	const panelId = `verified-${Math.random().toString(36).slice(2, 8)}`;

	const label = $derived(badgeLabel(kind));
	const summary = $derived(badgeSummary({ kind, bankMatched }));

	function handleWindowPointerDown(event: PointerEvent) {
		if (!open || !wrapEl) return;
		if (!wrapEl.contains(event.target as Node)) open = false;
	}

	function handleKeydown(event: KeyboardEvent) {
		if (open && event.key === 'Escape') open = false;
	}
</script>

<svelte:window onpointerdown={handleWindowPointerDown} onkeydown={handleKeydown} />

<span class="wrap" bind:this={wrapEl}>
	<button
		type="button"
		class="badge {size}"
		class:org={kind === 'organisation'}
		aria-expanded={open}
		aria-controls={panelId}
		onclick={() => (open = !open)}
	>
		{#if kind === 'organisation'}
			<svg viewBox="0 0 18 18" aria-hidden="true">
				<path class="shield" d="M9 1.6 3 4v4.6c0 3.7 2.5 6.6 6 7.8 3.5-1.2 6-4.1 6-7.8V4L9 1.6Z"
				></path>

				<path class="mark" d="m6.2 9.1 2 2 3.8-4"></path>
			</svg>
		{:else}
			<svg viewBox="0 0 16 16" aria-hidden="true">
				<circle cx="8" cy="8" r="7"></circle>
				<path class="mark" d="m4.9 8.2 2.1 2.1 4.1-4.3"></path>
			</svg>
		{/if}
		{label}
	</button>
	{#if open}
		<div class="panel" id={panelId} role="note">
			<p class="panel-head">{summary.headline}</p>
			<ul>
				{#each summary.details as line (line)}
					<li>{line}</li>
				{/each}
			</ul>
			<p class="panel-boundary">{summary.boundary}</p>

			<a class="panel-link" href={resolve('trust')} onclick={() => (open = false)}
				>How verification works →</a
			>
		</div>
	{/if}
</span>

<style>
	.wrap {
		position: relative;
		display: inline-flex;
	}

	.badge {
		display: inline-flex;
		min-height: 28px;
		align-items: center;
		gap: 6px;
		padding: 3px 10px 3px 6px;
		border: 1px solid var(--gold-deep);
		border-radius: var(--radius-full);
		background: var(--gold-tint);
		color: var(--ink);
		font-family: var(--font-body);
		font-size: var(--text-xs);
		font-weight: 700;
		letter-spacing: 0.02em;
		cursor: pointer;
		transition:
			background var(--dur-fast) var(--ease),
			border-color var(--dur-fast) var(--ease);
	}

	.badge.org {
		border-color: rgb(3 109 103 / 45%);
		background: linear-gradient(135deg, var(--aqua-tint), var(--gold-tint));
		color: var(--ink);
	}

	.badge.md {
		min-height: 32px;
		font-size: var(--text-sm);
	}

	.badge:hover {
		border-color: var(--aqua-deep);
		background: var(--aqua-tint);
	}

	.badge:focus-visible {
		outline: none;
		box-shadow: var(--ring);
	}

	svg {
		width: 18px;
		height: 18px;
		flex: none;
	}

	circle {
		fill: var(--gold);
	}

	.shield {
		fill: var(--aqua-deep);
	}

	.mark {
		fill: none;
		stroke: var(--ink);
		stroke-linecap: round;
		stroke-linejoin: round;
		stroke-width: 1.85;
	}

	.badge.org .mark {
		stroke: var(--gold-tint);
	}

	.panel {
		position: absolute;
		z-index: 30;
		top: calc(100% + 8px);
		left: 0;
		display: grid;
		gap: 8px;
		width: min(310px, calc(100vw - 32px));
		padding: 14px;
		border: 1px solid var(--border);
		border-radius: var(--radius-md);
		background: var(--surface);
		box-shadow: var(--shadow-md);
		color: var(--ink);
		font-size: var(--text-xs);
		font-weight: 400;
		line-height: 1.48;
		text-align: left;
	}

	.panel-head {
		margin: 0;
		font-weight: 800;
		color: var(--ink);
	}

	.panel ul {
		display: grid;
		gap: 4px;
		margin: 0;
		padding-left: 1.15em;
		color: var(--ink);
	}

	.panel-boundary {
		margin: 0;
		padding-top: 8px;
		border-top: 1px solid var(--line);
		color: var(--ink-60);
	}

	.panel-link {
		color: var(--aqua-deep);
		font-weight: 800;
		text-decoration: none;
	}

	.panel-link:hover {
		text-decoration: underline;
	}
</style>
