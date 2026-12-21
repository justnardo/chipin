<script lang="ts">
	import '../app.css';
	import { page } from '$app/state';
	import { pageview } from '@vercel/analytics';
	import { onMount } from 'svelte';
	import { startInstallWatch } from '#lib/install.svelte.ts';

	let { children } = $props();

	// Early, so the browser's one-off install offer is caught before any menu opens.
	onMount(startInstallWatch);

	// The script is injected with its own page-view tracking off (see +layout.ts), so
	// each navigation reports its route template as well as its address.
	$effect(() => {
		const route = page.route.id;
		const path = page.url.pathname;
		if (route) pageview({ route, path });

		// Remove postbuild homepage tags once Svelte owns <svelte:head>; keep the
		// homepage JSON-LD only while on '/'.
		for (const el of document.head.querySelectorAll('[data-home-aeo]')) {
			if (el.tagName === 'SCRIPT' && route === '/') continue;
			el.remove();
		}
	});
</script>

<svelte:head>
	<title>ChipIn | Neighbours helping neighbours</title>
</svelte:head>

{@render children()}
