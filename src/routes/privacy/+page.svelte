<script lang="ts">
	import { resolve } from '$app/paths';
	import LegalPage from '#lib/components/LegalPage.svelte';
	import { PRIVACY } from '#lib/legal.ts';
</script>

<svelte:head>
	<title>Privacy Policy | ChipIn Bahamas</title>
	<meta
		name="description"
		content="How ChipIn handles your information: no tracking cookies, ID photos deleted after review, screenshots deleted after 30 days, and your rights under Bahamian law."
	/>
	<link rel="canonical" href="https://www.chipin242.com/privacy" />
</svelte:head>

<LegalPage doc={PRIVACY} other={{ href: resolve('terms'), label: 'Terms of Use' }} />
