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

		// Remove postbuild homepage tags once Svelte owns <svelte:head>; the homepage
		// component re-renders its own canonical link and JSON-LD script whenever mounted.
		for (const el of document.head.querySelectorAll('[data-home-aeo]')) {
			el.remove();
		}

		// Server-injected campaign/team/host tags describe only the page they came
		// with; drop them once the visitor navigates somewhere else in the app.
		const here = path.replace(/\/+$/, '') || '/';
		for (const el of document.head.querySelectorAll('[data-ssr-head]')) {
			if (el.getAttribute('data-ssr-head') !== here) el.remove();
		}
	});
</script>

<svelte:head>
	<title>ChipIn | Neighbours helping neighbours</title>
</svelte:head>

{@render children()}
