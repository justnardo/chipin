<script lang="ts">
	import '../app.css';
	import { asset } from '$app/paths';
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
	});
</script>

<svelte:head>
	<title>ChipIn | Neighbours helping neighbours</title>
	<meta name="theme-color" content="#FBF7EE" />

	<link rel="manifest" href={asset('manifest.webmanifest')} />

	<link rel="icon" href={asset('icons/icon.svg')} type="image/svg+xml" />

	<link rel="icon" href={asset('icons/favicon-32.png')} sizes="32x32" type="image/png" />

	<link rel="apple-touch-icon" href={asset('icons/apple-touch-icon.png')} />

	<meta name="apple-mobile-web-app-title" content="ChipIn" />
	<meta name="mobile-web-app-capable" content="yes" />
	<meta name="apple-mobile-web-app-capable" content="yes" />
	<meta name="apple-mobile-web-app-status-bar-style" content="default" />
</svelte:head>

{@render children()}
