<script lang="ts">
	/**
	 * Sits above any grid that contains example fundraisers. It is never
	 * collapsible: a donor must be able to tell at a glance that these cards are
	 * not real causes, and it doubles as the disclosure for the illustrative photos.
	 */
	import { resolve } from '$app/paths';
	import { EXAMPLE_NOTICE } from '#lib/examples.ts';
</script>

<div class="notice" role="note">
	<span class="tag">Examples</span>
	<p>{EXAMPLE_NOTICE}</p>
	<a href={resolve('start')}>Start a real one →</a>
</div>

<style>
	.notice {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 10px 16px;
		margin-bottom: var(--space-5);
		padding: 14px 18px;
		border: 1px solid var(--line);
		border-left: 5px solid var(--gold);
		border-radius: var(--radius-md);
		background: var(--surface);
	}

	.tag {
		padding: 4px 10px;
		border-radius: var(--radius-full);
		color: var(--surface);
		background: var(--ink);
		font-size: var(--text-xs);
		font-weight: 800;
		letter-spacing: 0.06em;
		text-transform: uppercase;
	}

	p {
		flex: 1 1 320px;
		margin: 0;
		color: var(--ink-80, var(--ink));
		font-size: var(--text-sm);
		line-height: 1.5;
	}

	a {
		color: var(--aqua-deep);
		font-size: var(--text-sm);
		font-weight: 800;
		text-decoration: none;
		white-space: nowrap;
	}

	a:hover {
		color: var(--ink);
		text-decoration: underline;
		text-decoration-color: var(--gold);
		text-decoration-thickness: 2px;
		text-underline-offset: 3px;
	}
</style>
