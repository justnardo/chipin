<script lang="ts">
	/**
	 * The page a follow email links to: confirm a follow, or stop following.
	 *
	 * It waits for a tap rather than acting on load, because mail scanners open
	 * links in emails on their own, and a scanner should never sign anyone up or
	 * remove them.
	 */
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import SiteFooter from '#lib/components/SiteFooter.svelte';
	import SiteHeader from '#lib/components/SiteHeader.svelte';
	import {
		confirmFollowLink,
		dataMode,
		stopFollowingLink,
		type FollowedHost
	} from '#lib/data/index.ts';

	let { mode }: { mode: 'confirm' | 'stop' } = $props();

	const token = $derived(page.url.searchParams.get('t') ?? '');
	let phase = $state<'ready' | 'busy' | 'done' | 'bad'>('ready');
	let host = $state<FollowedHost | null>(null);

	async function go() {
		if (phase === 'busy') return;
		phase = 'busy';
		try {
			host = mode === 'confirm' ? await confirmFollowLink(token) : await stopFollowingLink(token);
			phase = host ? 'done' : 'bad';
		} catch {
			phase = 'bad';
		}
	}
</script>

<svelte:head>
	<title>{mode === 'confirm' ? 'Confirm follow' : 'Stop emails'} | ChipIn</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<SiteHeader />

<main class="shell page">
	<section class="card">
		{#if dataMode !== 'live'}
			<h1>Not in the prototype</h1>
			<p>Following hosts works on the live site.</p>
		{:else if !token}
			<h1>This link is incomplete</h1>
			<p>Open the link straight from the email ChipIn sent you.</p>
		{:else if phase === 'done' && host}
			<span class="mark ok" aria-hidden="true">
				<svg viewBox="0 0 24 24"><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>
			</span>
			{#if mode === 'confirm'}
				<h1>You're following {host.hostName}</h1>
				<p>You'll get one email when they start a new campaign. Every email has a link to stop.</p>
			{:else}
				<h1>Done. No more emails.</h1>
				<p>You won't hear from ChipIn about {host.hostName}'s new campaigns again.</p>
			{/if}
			<a class="btn" href={resolve('/h/[id]', { id: host.hostId })}>See {host.hostName}'s profile</a
			>
		{:else if phase === 'bad'}
			<h1>{mode === 'confirm' ? 'This link has expired' : 'Already done'}</h1>
			<p>
				{mode === 'confirm'
					? 'Confirm links work for 7 days and only once. Tap Follow on the host’s profile to get a new one.'
					: 'You are not following this host any more.'}
			</p>
			<a class="btn" href={resolve('/discover')}>Browse campaigns</a>
		{:else}
			<h1>{mode === 'confirm' ? 'Confirm you want to follow' : 'Stop these emails?'}</h1>
			<p>
				{mode === 'confirm'
					? 'Tap below and ChipIn will email you when this host starts a new campaign.'
					: 'Tap below and ChipIn will stop emailing you about this host.'}
			</p>
			<button type="button" class="btn" onclick={go} disabled={phase === 'busy'}>
				{phase === 'busy' ? 'One moment…' : mode === 'confirm' ? 'Yes, follow' : 'Stop emails'}
			</button>
		{/if}
	</section>
</main>

<SiteFooter />

<style>
	.page {
		display: grid;
		min-height: 60vh;
		place-items: center;
		padding-block: var(--space-8);
	}

	.card {
		display: grid;
		justify-items: center;
		gap: var(--space-3);
		width: min(480px, 100%);
		padding: var(--space-6) var(--space-5);
		border: 1px solid var(--line);
		border-radius: 24px;
		background: var(--surface);
		text-align: center;
	}

	h1 {
		margin: 0;
		font-size: clamp(1.5rem, 4vw, 2rem);
		line-height: 1.1;
	}

	p {
		margin: 0;
		color: var(--ink-60);
		line-height: 1.5;
	}

	.mark {
		display: grid;
		width: 56px;
		height: 56px;
		place-items: center;
		border-radius: 50%;
		background: var(--aqua-tint);
	}

	.mark svg {
		width: 28px;
		height: 28px;
		fill: none;
		stroke: var(--aqua-deep);
		stroke-linecap: round;
		stroke-linejoin: round;
		stroke-width: 2.4;
	}

	.btn {
		display: inline-grid;
		min-height: 52px;
		place-items: center;
		margin-top: var(--space-2);
		padding: 0 24px;
		border: 0;
		border-radius: var(--radius-full);
		color: var(--ink);
		background: var(--gold);
		font: inherit;
		font-weight: 800;
		text-decoration: none;
		cursor: pointer;
		transition: background-color var(--dur-fast) var(--ease);
	}

	.btn:hover:not(:disabled) {
		background: var(--gold-deep);
	}
</style>
