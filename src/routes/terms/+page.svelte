<script lang="ts">
	import { resolve } from '$app/paths';
	import LegalPage from '#lib/components/LegalPage.svelte';
	import { TERMS } from '#lib/legal.ts';
</script>

<svelte:head>
	<title>Terms of Use | ChipIn Bahamas</title>
	<meta
		name="description"
		content="The rules for using ChipIn: gifts go straight from donor to host by bank transfer, ChipIn never holds the money, what hosts promise, and what verification means."
	/>
	<link rel="canonical" href="https://www.chipin242.com/terms" />
</svelte:head>

<LegalPage doc={TERMS} other={{ href: resolve('privacy'), label: 'Privacy Policy' }} />
