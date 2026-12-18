import { dev } from '$app/env';
import { inject } from '@vercel/analytics';

/**
 * Pages stay client-rendered. Campaign slugs and donor status tokens are created
 * in the browser, and the prototype stores campaigns in localStorage. Server
 * routes such as /contribute/reveal still run on the host.
 */
export const ssr = false;
export const prerender = false;

// Vercel's SvelteKit helper still imports $app/stores, which SvelteKit 3 removed,
// so the script is injected here and page views are reported from +layout.svelte.
inject(
	{
		mode: dev ? 'development' : 'production',
		basePath: import.meta.env.VITE_VERCEL_OBSERVABILITY_BASEPATH,
		disableAutoTrack: true,
		framework: 'sveltekit'
	},
	import.meta.env.VITE_VERCEL_OBSERVABILITY_CLIENT_CONFIG
);
