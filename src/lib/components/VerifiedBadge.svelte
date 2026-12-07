<script lang="ts">
	/**
	 * "Verified host": ChipIn checked this host's government ID against a selfie.
	 *
	 * Tapping it says exactly what that means and what it does not. A badge that
	 * reads as "ChipIn vouches for this campaign" would put trust where none was
	 * earned, and the blame on ChipIn when a verified host misuses money.
	 */
	let { size = 'md' }: { size?: 'sm' | 'md' } = $props();

	let open = $state(false);
	const panelId = `verified-${Math.random().toString(36).slice(2, 8)}`;
</script>

<span class="wrap">
	<button
		type="button"
		class="badge {size}"
		aria-expanded={open}
		aria-controls={panelId}
		onclick={() => (open = !open)}
	>
		<svg viewBox="0 0 16 16" aria-hidden="true">
			<circle cx="8" cy="8" r="7" />
			<path d="m4.9 8.2 2.1 2.1 4.1-4.3" />
		</svg>
		Verified host
	</button>
	{#if open}
		<span class="panel" id={panelId} role="note">
			ChipIn checked this host’s government ID against a photo of them. It confirms who they are,
			not how the money is used, so give to people and causes you trust.
		</span>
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

	path {
		fill: none;
		stroke: var(--ink);
		stroke-linecap: round;
		stroke-linejoin: round;
		stroke-width: 1.8;
	}

	.panel {
		position: absolute;
		z-index: 5;
		top: calc(100% + 6px);
		left: 0;
		width: max-content;
		max-width: min(34ch, calc(100vw - 32px));
		padding: var(--space-3);
		border: 1px solid var(--border);
		border-radius: var(--radius-md);
		background: var(--surface);
		box-shadow: var(--shadow-sm);
		color: var(--ink);
		font-size: var(--text-sm);
		font-weight: 400;
		line-height: 1.45;
	}
</style>
