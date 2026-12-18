import adapterStatic from '@sveltejs/adapter-static';
import adapterVercel from '@sveltejs/adapter-vercel';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vitest/config';

/**
 * Read BASE_PATH for subpath hosting, failing loudly on a malformed value.
 * A base without a leading slash produces a build whose asset URLs are all subtly
 * wrong — the kind of breakage that only shows up once it is already deployed.
 */
function resolveBasePath(): '' | `/${string}` {
	const raw = (process.env.BASE_PATH ?? '').trim();
	if (raw === '' || raw === '/') return '';
	if (!raw.startsWith('/')) {
		throw new Error(`BASE_PATH must start with "/" — got ${JSON.stringify(raw)}`);
	}
	// A trailing slash doubles up against every path SvelteKit appends.
	return raw.replace(/\/+$/, '') as `/${string}`;
}

/**
 * Vercel sets VERCEL=1 during its own builds, so production gets the server
 * adapter (reveal route, per-response headers, rate limits). GitHub Pages and
 * CI keep the static adapter, which is the only shape those hosts can serve.
 */
const onVercel = process.env.VERCEL === '1';

export default defineConfig({
	plugins: [
		sveltekit({
			compilerOptions: {
				// Force runes mode for the project, except for libraries. Can be removed in svelte 6.
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true
			},

			csp: {
				mode: 'auto',
				directives: {
					'default-src': ['self'],
					'script-src': ['self', 'wasm-unsafe-eval'],
					'style-src': ['self', 'unsafe-inline'],
					'img-src': ['self', 'data:', 'blob:', 'https://*.supabase.co'],
					'font-src': ['self'],
					'connect-src': [
						'self',
						'https://*.supabase.co',
						'wss://*.supabase.co',
						'https://vitals.vercel-insights.com'
					],
					'worker-src': ['self', 'blob:'],
					'object-src': ['none'],
					'base-uri': ['self'],
					'form-action': ['self'],
					'frame-ancestors': ['none']
				}
			},

			adapter: onVercel
				? adapterVercel({ runtime: 'nodejs22.x' })
				: adapterStatic({ fallback: '200.html' }),

			/**
			 * GitHub Pages serves a project site from /<repo>, not from the root. Without
			 * this every absolute path — including the OCR engine at /ocr/* — 404s there.
			 * Empty by default so root-hosted deploys (Netlify, Vercel, a custom domain)
			 * and `npm run dev` are unaffected; the Pages workflow sets BASE_PATH.
			 */
			paths: { base: resolveBasePath() }
		})
	],
	/**
	 * PUBLIC_SUPABASE_URL / PUBLIC_SUPABASE_PUBLISHABLE_KEY switch the app from the
	 * localStorage prototype to the live backend (src/lib/backend/config.ts). Read
	 * through import.meta.env so the static build can bake them in. Only the
	 * publishable key belongs here — never the service-role key.
	 */
	envPrefix: ['VITE_', 'PUBLIC_'],
	test: {
		expect: { requireAssertions: true },
		environment: 'jsdom',
		include: ['src/**/*.{test,spec}.{js,ts}', 'supabase/functions/**/*.{test,spec}.ts']
	}
});
