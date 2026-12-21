/**
 * What makes ChipIn installable, and quick to open again.
 *
 * Deliberately small, because this site handles bank details:
 *
 * - Only our own origin, and only GET. Anything to Supabase (campaigns,
 *   receiving accounts, reports, sign-in) is another origin and never passes
 *   through here, so no donor or bank data can end up in this cache.
 * - Cached up front: the app's own code and the icons. Those files carry no
 *   data; the pages fill themselves in from the database once they load.
 * - Pages: network first. The cached shell is only used when the phone is
 *   offline, so a visitor never sees an old page while they have signal.
 * - Not cached: the receipt reader (15MB) and the photos. They load as normal.
 */
import { version } from '$app/env';
import { assets, immutable } from '$app/manifest';
import { self as sw } from '$app/service-worker';

/**
 * The manifest lists files relative to the base path, and this worker is served
 * from the base path, so resolving each entry against its own address keeps it
 * correct when the site is hosted under a subpath.
 */
const toPathname = (path: string) => new URL(path, sw.location.href).pathname;

const CACHE = `chipin-${version}`;
/**
 * The generic SvelteKit shell the static build writes for any address. Not "/":
 * a host may serve a prerendered home page there, and that page would boot as
 * the home page whatever address it was opened at.
 */
const SHELL = toPathname('200.html');

const IMMUTABLE_PRECACHE = immutable.map((file) => toPathname(file.path));
const MUTABLE_PRECACHE = assets
	.filter(
		(file) =>
			file.path.startsWith('icons/') ||
			file.path === 'favicon.ico' ||
			file.path === 'manifest.webmanifest'
	)
	.map((file) => toPathname(file.path));
const PRECACHE = [...IMMUTABLE_PRECACHE, ...MUTABLE_PRECACHE];

sw.addEventListener('install', (event) => {
	event.waitUntil(
		caches
			.open(CACHE)
			.then(async (cache) => {
				await cache.addAll(IMMUTABLE_PRECACHE);
				// Icons and manifest keep stable filenames across deploys while CDN/browser
				// HTTP caches may hold older copies (max-age=86400). Use cache: 'reload' so
				// a new service worker never re-caches stale icons.
				await Promise.all(
					MUTABLE_PRECACHE.map(async (path) => {
						const res = await fetch(new Request(path, { cache: 'reload' }));
						if (!res.ok) throw new Error(`Failed to precache ${path}: ${res.status}`);
						await cache.put(path, res);
					})
				);
				// Static builds (GitHub Pages / Netlify) ship 200.html as the offline shell;
				// Vercel's server adapter does not, returning 404. Cache it only when present
				// so SW installation and PWA installability never fail on Vercel.
				const shellRes = await fetch(new Request(SHELL, { cache: 'reload' })).catch(() => null);
				if (shellRes?.ok) {
					await cache.put(SHELL, shellRes);
				}
			})
			.then(() => sw.skipWaiting())
	);
});

sw.addEventListener('activate', (event) => {
	event.waitUntil(
		caches
			.keys()
			.then((keys) =>
				Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key)))
			)
			.then(() => sw.clients.claim())
	);
});

const precached = new Set(PRECACHE);

sw.addEventListener('fetch', (event) => {
	const request = event.request;
	if (request.method !== 'GET') return;

	const url = new URL(request.url);
	if (url.origin !== sw.location.origin) return;

	// The app's own files: serve from the current version's cache when there is no
	// query-string cache buster (e.g. ?v=3 on icons must reach the network/HTTP cache).
	if (url.search === '' && precached.has(url.pathname) && request.mode !== 'navigate') {
		event.respondWith(
			caches
				.open(CACHE)
				.then((cache) => cache.match(url.pathname))
				.then((hit) => hit ?? fetch(request))
		);
		return;
	}

	// Pages: always the network while there is one, the shell when there is not.
	if (request.mode === 'navigate') {
		event.respondWith(
			fetch(request).catch(async () => {
				const shell = await caches.match(SHELL);
				if (!shell) return offlineResponse();
				// A fresh Response, so the page keeps the address that was asked for
				// rather than taking the shell's "/" and opening the home page.
				return new Response(shell.body, { status: 200, headers: shell.headers });
			})
		);
	}
});

function offlineResponse(): Response {
	return new Response(
		'<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><title>ChipIn</title>' +
			'<body style="font-family:system-ui;background:#FBF7EE;color:#0C1B1A;display:grid;place-items:center;min-height:100vh;margin:0;padding:24px;text-align:center">' +
			'<div><h1>You are offline</h1><p>ChipIn needs a connection. Try again when you have signal.</p></div>',
		{ status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } }
	);
}
