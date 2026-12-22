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
	import Avatar from '#lib/components/Avatar.svelte';
	import CelebrationBurst from '#lib/components/CelebrationBurst.svelte';
	import ShareButtons from '#lib/components/ShareButtons.svelte';
	import SiteFooter from '#lib/components/SiteFooter.svelte';
	import SiteHeader from '#lib/components/SiteHeader.svelte';
	import {
		confirmFollowLink,
		dataMode,
		loadHostProfile,
		stopFollowingLink,
		type FollowedHost,
		type HostProfilePage
	} from '#lib/data/index.ts';

	let { mode }: { mode: 'confirm' | 'stop' } = $props();

	const token = $derived(page.url.searchParams.get('t') ?? '');
	/** `bad`: the link was used or expired. `failed`: the request itself failed, so retry. */
	let phase = $state<'ready' | 'busy' | 'done' | 'bad' | 'failed'>('ready');
	let host = $state<FollowedHost | null>(null);
	/** Face, mission and campaigns for the celebration; the page works without them. */
	let profile = $state<HostProfilePage | null>(null);
	let burst = $state(0);
	const openCount = $derived(
		(profile?.campaigns ?? []).filter((c) => !c.status || ['active', 'goal_met'].includes(c.status))
			.length
	);

	async function go() {
		if (phase === 'busy') return;
		phase = 'busy';
		try {
			host = mode === 'confirm' ? await confirmFollowLink(token) : await stopFollowingLink(token);
			phase = host ? 'done' : 'bad';
			if (host && mode === 'confirm') {
				profile = await loadHostProfile(host.hostId).catch(() => null);
			}
		} catch {
			// Offline or a server error: nothing changed, so never claim it did.
			phase = 'failed';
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
			<h1>Follow links are unavailable right now</h1>
			<p>Host follow emails will be active once live notifications are enabled.</p>
		{:else if !token}
			<h1>This link is incomplete</h1>
			<p>Open the link straight from the email ChipIn sent you.</p>
		{:else if phase === 'done' && host}
			{#if mode === 'confirm'}
				<CelebrationBurst active {burst} variant="launch" />
				<button
					type="button"
					class="hero-face"
					class:org={profile?.profile.kind === 'organisation'}
					aria-label="Celebrate again"
					onclick={() => (burst += 1)}
				>
					<span class="ring" aria-hidden="true"></span>
					<span class="spark s1" aria-hidden="true">✦</span>
					<span class="spark s2" aria-hidden="true">✦</span>
					<span class="spark s3" aria-hidden="true">✧</span>
					<Avatar
						name={host.hostName}
						src={profile?.profile.avatarUrl}
						kind={profile?.profile.kind ?? 'person'}
						verified={profile?.profile.verified}
						surface="var(--surface)"
						size={104}
					/>
					<span class="bell" aria-hidden="true">
						<svg viewBox="0 0 24 24"
							><path d="M6 9a6 6 0 0 1 12 0c0 6 2.5 7.5 2.5 7.5h-17S6 15 6 9Z" /><path
								d="M10 20a2.2 2.2 0 0 0 4 0"
							/></svg
						>
					</span>
				</button>
				<p class="eyebrow-pill">You're in</p>
				<h1 class="pop">You're following {host.hostName}!</h1>
				{#if profile?.profile.tagline}
					<p class="mission">“{profile.profile.tagline}”</p>
				{/if}
				<p>
					When {host.hostName} starts a new campaign, you'll be one of the first to know. One email, never
					spam, and every one has a link to stop.
				</p>
				<a class="btn" href={resolve('/h/[id]', { id: host.hostId })}>
					{openCount === 0
						? `See ${host.hostName}'s profile`
						: openCount === 1
							? 'See their open campaign'
							: `See their ${openCount} open campaigns`}
				</a>
				<div class="share">
					<p class="share-label">Bring a friend along</p>
					<ShareButtons
						url={resolve('/h/[id]', { id: host.hostId })}
						message={`I'm following ${host.hostName} on ChipIn. Follow them too`}
						layout="inline"
					/>
				</div>
			{:else}
				<span class="mark ok" aria-hidden="true">
					<svg viewBox="0 0 24 24"><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>
				</span>
				<h1>Done. No more emails.</h1>
				<p>You won't hear from ChipIn about {host.hostName}'s new campaigns again.</p>
				<a class="btn" href={resolve('/h/[id]', { id: host.hostId })}
					>See {host.hostName}'s profile</a
				>
			{/if}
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
			{#if phase === 'failed'}
				<p class="failed" role="alert">
					{mode === 'confirm'
						? 'That didn’t go through, so you’re not following yet. Check your connection and try again.'
						: 'That didn’t go through, so the emails haven’t stopped yet. Check your connection and try again.'}
				</p>
			{/if}
			<button type="button" class="btn" onclick={go} disabled={phase === 'busy'}>
				{phase === 'busy'
					? 'One moment…'
					: phase === 'failed'
						? 'Try again'
						: mode === 'confirm'
							? 'Yes, follow'
							: 'Stop emails'}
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

	.failed {
		color: var(--status-dispute);
		font-size: var(--text-sm);
		font-weight: 600;
	}

	/* ---- The celebration ------------------------------------------------- */
	.hero-face {
		position: relative;
		display: grid;
		place-items: center;
		margin-bottom: var(--space-2);
		padding: 10px;
		border: 0;
		border-radius: 50%;
		background: none;
		cursor: pointer;
		animation: land 700ms cubic-bezier(0.3, 1.5, 0.5, 1) both;
	}

	.ring {
		position: absolute;
		inset: 0;
		border: 3px solid var(--gold);
		border-radius: 50%;
		animation: ripple 1.8s ease-out 0.3s infinite;
	}

	.org,
	.org .ring {
		border-radius: 30%;
	}

	.bell {
		position: absolute;
		right: 0;
		bottom: 2px;
		display: grid;
		width: 40px;
		height: 40px;
		place-items: center;
		border: 3px solid var(--surface);
		border-radius: 50%;
		background: var(--gold);
		animation: ring-bell 1.4s ease-in-out 0.6s 2;
		transform-origin: 50% 10%;
	}

	.bell svg {
		width: 20px;
		height: 20px;
		fill: none;
		stroke: var(--ink);
		stroke-linecap: round;
		stroke-linejoin: round;
		stroke-width: 2;
	}

	.spark {
		position: absolute;
		color: var(--gold);
		font-size: 20px;
		animation: twinkle 1.6s ease-in-out infinite;
	}

	.s1 {
		top: -4px;
		left: 4px;
	}

	.s2 {
		top: 18px;
		right: -10px;
		font-size: 14px;
		animation-delay: 0.4s;
	}

	.s3 {
		bottom: 6px;
		left: -8px;
		color: var(--aqua);
		animation-delay: 0.8s;
	}

	.eyebrow-pill {
		padding: 4px 12px;
		border-radius: var(--radius-full);
		color: var(--aqua-deep);
		background: var(--aqua-tint);
		font-size: var(--text-xs);
		font-weight: 800;
		letter-spacing: 0.08em;
		text-transform: uppercase;
	}

	.pop {
		animation: rise 600ms cubic-bezier(0.16, 1, 0.3, 1) 150ms both;
	}

	.mission {
		color: var(--ink);
		font-family: var(--font-display);
		font-size: var(--text-lg);
		font-weight: 700;
	}

	.share {
		display: grid;
		justify-items: center;
		gap: 8px;
		width: 100%;
		margin-top: var(--space-3);
		padding-top: var(--space-4);
		border-top: 1px solid var(--paper-2);
	}

	.share-label {
		color: var(--ink);
		font-size: var(--text-sm);
		font-weight: 700;
	}

	@keyframes land {
		from {
			opacity: 0;
			transform: scale(0.4) rotate(-12deg);
		}
	}

	@keyframes ripple {
		from {
			opacity: 0.9;
			transform: scale(0.95);
		}
		to {
			opacity: 0;
			transform: scale(1.35);
		}
	}

	@keyframes ring-bell {
		0%,
		100% {
			transform: rotate(0);
		}
		15% {
			transform: rotate(18deg);
		}
		30% {
			transform: rotate(-16deg);
		}
		45% {
			transform: rotate(10deg);
		}
		60% {
			transform: rotate(-6deg);
		}
	}

	@keyframes twinkle {
		50% {
			opacity: 0.25;
			transform: scale(0.7);
		}
	}

	@keyframes rise {
		from {
			opacity: 0;
			transform: translateY(12px);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.hero-face,
		.ring,
		.bell,
		.spark,
		.pop {
			animation: none;
		}
	}
</style>
