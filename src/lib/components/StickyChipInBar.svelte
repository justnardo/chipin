<script lang="ts">
	let {
		href,
		label = 'Chip in now',
		receivedLabel
	}: {
		href: string;
		label?: string;
		receivedLabel: string;
	} = $props();
</script>

<div class="sticky" role="region" aria-label="Quick chip in">
	<div class="inner">
		<div class="summary">
			<p class="raised tabular">{receivedLabel}</p>
			<p class="sub">0% fee · Direct to host's bank</p>
		</div>
		<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- resolved by the parent route -->
		<a {href}>{label}</a>
	</div>
</div>

<style>
	.sticky {
		display: none;
	}

	@media (max-width: 760px) {
		.sticky {
			position: fixed;
			right: 0;
			bottom: 0;
			left: 0;
			z-index: 40;
			display: block;
			min-height: var(--sticky-bar-height);
			padding: var(--space-3) var(--space-4) calc(var(--space-3) + env(safe-area-inset-bottom));
			border-top: 1px solid var(--line);
			background: var(--surface);
			box-shadow: 0 -8px 24px rgb(12 27 26 / 10%);
		}

		.inner {
			display: grid;
			max-width: 720px;
			margin: 0 auto;
			gap: var(--space-3);
			grid-template-columns: minmax(0, 1fr) auto;
			align-items: center;
		}

		.summary {
			min-width: 0;
		}

		.raised {
			margin: 0;
			color: var(--ink);
			font-size: var(--text-sm);
			font-weight: 800;
			overflow: hidden;
			text-overflow: ellipsis;
			white-space: nowrap;
		}

		.sub {
			margin: 1px 0 0;
			color: var(--aqua-deep);
			font-size: 11px;
			font-weight: 700;
		}

		a {
			display: inline-flex;
			min-width: 140px;
			min-height: 48px;
			align-items: center;
			justify-content: center;
			padding: 0 22px;
			border-radius: var(--radius-full);
			color: white;
			background: var(--aqua-deep);
			font-weight: 700;
			font-size: var(--text-sm);
			text-decoration: none;
			white-space: nowrap;
		}

		a:active {
			background: var(--aqua-press);
		}
	}
</style>
