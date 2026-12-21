<script lang="ts">
	/** A one-line pointer to the Terms and Privacy Policy wherever people hand over information. */
	import { resolve } from '$app/paths';

	let { lead = 'By continuing you agree to ChipIn’s' }: { lead?: string } = $props();
</script>

<p class="consent">
	{lead}
	<a href={resolve('terms')}>Terms of Use</a> and <a href={resolve('privacy')}>Privacy Policy</a>.
</p>

<style>
	.consent {
		margin: var(--space-2) 0 0;
		color: var(--ink-60);
		font-size: var(--text-xs);
		line-height: 1.5;
	}

	a {
		color: var(--aqua-deep);
		font-weight: 700;
		text-decoration: underline;
		text-decoration-color: rgb(5 163 155 / 35%);
		text-underline-offset: 2px;
	}

	a:hover {
		color: var(--ink);
		text-decoration-color: var(--gold);
		text-decoration-thickness: 2px;
	}
</style>
