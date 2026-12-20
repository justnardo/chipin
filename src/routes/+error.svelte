<script lang="ts">
	/**
	 * Branded global error & 404 recovery page so mistyped links or unexpected
	 * errors stay inside ChipIn's Warm Paper / Ink / Aquamarine identity.
	 */
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import SiteFooter from '#lib/components/SiteFooter.svelte';
	import SiteHeader from '#lib/components/SiteHeader.svelte';

	const status = $derived(page.status ?? 404);
	const isNotFound = $derived(status === 404);
</script>

<svelte:head>
	<title>{isNotFound ? 'Page not found' : 'Something went wrong'} | ChipIn</title>
</svelte:head>

<SiteHeader />

<main class="error-page">
	<div class="shell">
		<section class="error-card" aria-labelledby="error-heading">
			<span class="status-pill tabular"
				>{status} · {isNotFound ? 'Page not found' : 'Unexpected error'}</span
			>
			<h1 id="error-heading">
				{isNotFound ? 'We couldn’t find that page.' : 'Something went wrong on our end.'}
			</h1>
			<p class="lede">
				{#if isNotFound}
					The campaign link may have been mistyped, moved, or closed. Browse active fundraisers
					across The Bahamas or start your own ChipIn in minutes.
				{:else}
					{page.error?.message ||
						'Please try refreshing the page, or reach out to hello@chipin242.com if this keeps happening.'}
				{/if}
			</p>
			<div class="actions">
				<a class="btn-primary" href={resolve('discover')}>Discover fundraisers</a>
				<a class="btn-secondary" href={resolve('start')}>Start a ChipIn</a>
				<a class="btn-ghost" href={resolve('contact')}>Contact us</a>
			</div>
		</section>
	</div>
</main>

<SiteFooter />

<style>
	.error-page {
		display: grid;
		min-height: 62vh;
		align-items: center;
		padding: clamp(40px, 7vw, 84px) 0;
		background:
			radial-gradient(55% 60% at 50% 0%, rgb(5 163 155 / 11%), transparent 65%), var(--paper);
	}

	.error-card {
		display: grid;
		justify-items: center;
		gap: var(--space-3);
		max-width: 580px;
		margin-inline: auto;
		padding: clamp(28px, 5vw, 48px);
		border: 1px solid var(--line);
		border-radius: var(--radius-lg);
		background: var(--surface);
		box-shadow: var(--shadow-md);
		text-align: center;
	}

	.status-pill {
		padding: 5px 14px;
		border: 1px solid rgb(5 163 155 / 30%);
		border-radius: var(--radius-full);
		background: var(--aqua-tint);
		color: var(--aqua-deep);
		font-size: var(--text-xs);
		font-weight: 800;
		letter-spacing: 0.06em;
		text-transform: uppercase;
	}

	h1 {
		margin: 4px 0 0;
		font-size: clamp(1.7rem, 3.6vw, 2.4rem);
		line-height: 1.12;
		letter-spacing: -0.025em;
		color: var(--ink);
	}

	.lede {
		margin: 0;
		max-width: 48ch;
		color: var(--ink-60);
		font-size: var(--text-base);
		line-height: 1.6;
	}

	.actions {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: 10px;
		margin-top: var(--space-3);
	}

	.btn-primary,
	.btn-secondary,
	.btn-ghost {
		display: inline-flex;
		min-height: 44px;
		align-items: center;
		justify-content: center;
		padding: 0 20px;
		border-radius: var(--radius-full);
		font-size: var(--text-sm);
		font-weight: 700;
		text-decoration: none;
		transition:
			background-color var(--dur-fast) var(--ease),
			border-color var(--dur-fast) var(--ease),
			color var(--dur-fast) var(--ease);
	}

	.btn-primary {
		background: var(--ink);
		color: var(--paper);
	}

	.btn-primary:hover {
		background: var(--aqua-deep);
	}

	.btn-secondary {
		border: 1px solid var(--border-strong);
		background: var(--paper);
		color: var(--ink);
	}

	.btn-secondary:hover {
		border-color: var(--aqua);
		color: var(--aqua-deep);
	}

	.btn-ghost {
		color: var(--aqua-deep);
	}

	.btn-ghost:hover {
		text-decoration: underline;
	}
</style>
