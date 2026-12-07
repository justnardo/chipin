<script lang="ts">
	/**
	 * The phone menu: a drawer from the right, over a dimmed page.
	 *
	 * A native <dialog> opened with showModal(), so the browser does the hard
	 * parts: focus moves in and stays in, the page behind is inert to screen
	 * readers, and Escape closes it. Clicking the dimmed page closes it too.
	 *
	 * Two versions. A signed-in host sees their face, what is waiting for them,
	 * and their campaigns. A visitor sees a welcome, how ChipIn works, and that
	 * they never need an account to chip in.
	 */
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import Avatar from '$lib/components/Avatar.svelte';
	import BrandMark from '$lib/components/BrandMark.svelte';
	import { liveMode } from '$lib/backend/config';
	import { hostSignOut } from '$lib/data';
	import { CAMPAIGN_ISLANDS } from '$lib/prototype/campaigns';
	import { refreshSession, session } from '$lib/session.svelte';

	let {
		open = $bindable(false),
		links = [],
		onclosed = () => {}
	}: {
		open?: boolean;
		links?: Array<{ label: string; href: string }>;
		onclosed?: () => void;
	} = $props();

	let dialog = $state<HTMLDialogElement | null>(null);

	$effect(() => {
		if (!dialog) return;
		if (open && !dialog.open) dialog.showModal();
		if (!open && dialog.open) dialog.close();
	});

	function close() {
		open = false;
	}

	/** A click that lands on the dialog itself, not the panel, is the scrim. */
	function onDialogClick(event: MouseEvent) {
		if (event.target === dialog) close();
	}

	/**
	 * Signing out leaves the page. /host and /c/<slug>/host load their private
	 * data once and keep it in page state, so staying put would leave a host's
	 * reports and donor contact details on screen after sign-out. Going home
	 * unmounts them.
	 */
	async function signOut() {
		await hostSignOut();
		await refreshSession();
		close();
		await goto(resolve('/'), { invalidateAll: true });
	}

	const me = $derived(session.me);
	const signedIn = $derived(liveMode && session.signedIn);

	function greeting(): string {
		const h = new Date().getHours();
		if (h < 12) return 'Good morning,';
		if (h < 17) return 'Good afternoon,';
		return 'Good evening,';
	}

	const firstName = $derived.by(() => {
		const name = me?.displayName?.trim() ?? '';
		if (!name) return 'welcome back';
		return me?.kind === 'organisation' ? name : name.split(/\s+/)[0];
	});

	/** In-page anchors ("#trust") are for the desktop bar; the drawer has its own. */
	const pageLinks = $derived(links.filter((l) => !l.href.startsWith('#')));

	const islands = (['np', 'gb', 'abaco', 'eleuthera', 'exuma'] as const).map((id) => ({
		id,
		label: CAMPAIGN_ISLANDS[id],
		href: `${resolve('/discover')}?island=${id}`
	}));
</script>

<dialog
	bind:this={dialog}
	class="drawer"
	aria-label="Menu"
	onclose={() => {
		open = false;
		onclosed();
	}}
	onclick={onDialogClick}
>
	<div class="panel">
		<div class="top">
			<a class="brand" href={resolve('/')} onclick={close} aria-label="ChipIn home">
				<BrandMark compact />
			</a>
			<button type="button" class="close" onclick={close}>
				<span class="visually-hidden">Close menu</span>
				<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
			</button>
		</div>

		{#if signedIn}
			<a class="me" href={resolve('/host')} onclick={close}>
				<Avatar
					name={me?.displayName ?? ''}
					src={me?.avatarUrl}
					kind={me?.kind ?? 'person'}
					verified={me?.verified}
					surface="var(--surface)"
					size={52}
				/>
				<span class="me-text">
					<span class="hello">{greeting()}</span>
					<strong>{firstName}</strong>
					<span class="me-link">Your profile and campaigns</span>
				</span>
				<svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7" /></svg>
			</a>

			{#if me && me.waiting > 0}
				<a class="waiting" href={resolve('/host')} onclick={close}>
					<span class="count" aria-hidden="true">{me.waiting}</span>
					<span
						><strong>{me.waiting === 1 ? '1 new gift' : `${me.waiting} new gifts`}</strong>
						{me.waiting === 1 ? 'is' : 'are'} waiting for you to confirm</span
					>
				</a>
			{/if}
		{:else}
			<section class="welcome on-dark">
				<span class="coin" aria-hidden="true"></span>
				<h2>Welcome. Every dollar here goes straight to the cause.</h2>
				<p>Send by bank, show the host, done. ChipIn never holds the money.</p>
			</section>
		{/if}

		<nav aria-label="Main">
			<ul>
				<li>
					<a class="row" href={resolve('/discover')} onclick={close}>
						<svg viewBox="0 0 24 24" aria-hidden="true"
							><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg
						>
						<span>Discover causes</span>
					</a>
				</li>
				{#if signedIn}
					<li>
						<a class="row" href={resolve('/host')} onclick={close}>
							<svg viewBox="0 0 24 24" aria-hidden="true"
								><rect x="3.5" y="4.5" width="17" height="15" rx="3" /><path
									d="M8 9.5h8M8 13.5h5"
								/></svg
							>
							<span>Your campaigns</span>
							{#if me && me.liveCampaigns > 0}
								<span class="pill">{me.liveCampaigns} live</span>
							{/if}
						</a>
					</li>
					<li>
						<a class="row" href={resolve('/host#notifications')} onclick={close}>
							<svg viewBox="0 0 24 24" aria-hidden="true"
								><path d="M6 9a6 6 0 0 1 12 0c0 6 2.5 7.5 2.5 7.5h-17S6 15 6 9Z" /><path
									d="M10 20a2.2 2.2 0 0 0 4 0"
								/></svg
							>
							<span>Notifications</span>
							{#if me && me.unread > 0}
								<span class="badge"
									>{me.unread > 99 ? '99+' : me.unread}<span class="visually-hidden">
										unread</span
									></span
								>
							{/if}
						</a>
					</li>
				{/if}
				<li>
					<a class="row" href={resolve('/#how')} onclick={close}>
						<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h3l2-5 4 10 2-5h5" /></svg>
						<span>How ChipIn works</span>
					</a>
				</li>
				<li>
					<a class="row" href={resolve('/#trust')} onclick={close}>
						<svg viewBox="0 0 24 24" aria-hidden="true"
							><path
								d="M12 3 4.5 6v5.5c0 4.6 3.2 8.2 7.5 9.5 4.3-1.3 7.5-4.9 7.5-9.5V6L12 3Z"
							/><path d="m9 12 2 2 4-4" /></svg
						>
						<span>Trust and safety</span>
					</a>
				</li>
				<li>
					<a class="row" href={resolve('/#faq')} onclick={close}>
						<svg viewBox="0 0 24 24" aria-hidden="true"
							><circle cx="12" cy="12" r="8.5" /><path
								d="M9.6 9.5a2.5 2.5 0 1 1 3.4 2.3c-.6.3-1 .8-1 1.5v.4M12 16.8v.2"
							/></svg
						>
						<span>Questions</span>
					</a>
				</li>
				{#each pageLinks as link (link.href)}
					<li>
						<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- caller resolves -->
						<a class="row" href={link.href} onclick={close}>
							<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7" /></svg>
							<span>{link.label}</span>
						</a>
					</li>
				{/each}
			</ul>
		</nav>

		<div class="islands">
			<p class="label">Causes near you</p>
			<div class="chips">
				{#each islands as island (island.id)}
					<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- resolved in the script -->
					<a class="chip" href={island.href} onclick={close}>{island.label}</a>
				{/each}
			</div>
		</div>

		<div class="bottom">
			<a class="start" href={resolve('/start')} onclick={close}>
				{signedIn ? 'Start a new campaign' : 'Start a campaign, free'}
			</a>
			{#if signedIn}
				<div class="small-links">
					<a href="mailto:hello@chipin242.com">Contact ChipIn</a>
					<button type="button" onclick={signOut}>Sign out</button>
				</div>
			{:else}
				{#if liveMode}
					<a class="sign-in" href={resolve('/host')} onclick={close}>Sign in as a host</a>
				{/if}
				<p class="fine">You don’t need an account to chip in.</p>
			{/if}
		</div>
	</div>
</dialog>

<style>
	.drawer {
		position: fixed;
		inset: 0 0 0 auto;
		width: min(360px, 92vw);
		max-width: none;
		height: 100dvh;
		max-height: none;
		margin: 0;
		padding: 0;
		border: 0;
		border-radius: 24px 0 0 24px;
		color: var(--ink);
		background: var(--paper);
		box-shadow: -12px 0 40px rgb(12 27 26 / 25%);
		overscroll-behavior: contain;
	}

	.drawer[open] {
		animation: slide-in var(--dur-slow) var(--ease);
	}

	.drawer::backdrop {
		background: rgb(12 27 26 / 55%);
		animation: fade-in var(--dur-slow) var(--ease);
	}

	@keyframes slide-in {
		from {
			transform: translateX(100%);
		}
	}

	@keyframes fade-in {
		from {
			opacity: 0;
		}
	}

	.panel {
		display: flex;
		min-height: 100%;
		flex-direction: column;
		padding-bottom: env(safe-area-inset-bottom);
	}

	.top {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: var(--space-3) var(--space-3) var(--space-1) var(--space-5);
	}

	.brand {
		display: inline-flex;
		min-height: var(--control-md);
		align-items: center;
		text-decoration: none;
	}

	.close {
		display: grid;
		width: var(--control-md);
		height: var(--control-md);
		place-items: center;
		border: 0;
		border-radius: var(--radius-md);
		background: transparent;
		cursor: pointer;
		transition: background-color var(--dur-fast) var(--ease);
	}

	.close:hover {
		background: var(--paper-2);
	}

	svg {
		width: 22px;
		height: 22px;
		flex: none;
		fill: none;
		stroke: var(--aqua-deep);
		stroke-linecap: round;
		stroke-linejoin: round;
		stroke-width: 1.8;
	}

	.close svg {
		stroke: var(--ink);
		stroke-width: 2;
	}

	/* Signed in: the host's own card. */
	.me {
		display: flex;
		align-items: center;
		gap: 14px;
		margin: var(--space-2) var(--space-3) 0;
		padding: 14px;
		border: 1px solid var(--line);
		border-radius: 18px;
		color: var(--ink);
		background: var(--surface);
		text-decoration: none;
		transition:
			border-color var(--dur-fast) var(--ease),
			background-color var(--dur-fast) var(--ease);
	}

	.me:hover {
		border-color: var(--aqua);
		background: var(--aqua-tint);
	}

	.me-text {
		display: grid;
		min-width: 0;
		flex: 1;
		gap: 1px;
	}

	.hello {
		color: var(--ink-60);
		font-size: var(--text-sm);
	}

	.me-text strong {
		overflow: hidden;
		font-family: var(--font-display);
		font-size: var(--text-lg);
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.me-link {
		color: var(--aqua-deep);
		font-size: var(--text-sm);
		font-weight: 600;
	}

	.chev {
		width: 18px;
		height: 18px;
		stroke: var(--ink-60);
		stroke-width: 2;
	}

	.me:hover .chev {
		stroke: var(--aqua-deep);
	}

	.waiting {
		display: flex;
		align-items: center;
		gap: var(--space-3);
		margin: 10px var(--space-3) 0;
		padding: var(--space-3) 14px;
		border-radius: 14px;
		color: var(--ink);
		background: var(--gold-tint);
		font-size: var(--text-sm);
		text-decoration: none;
		transition: background-color var(--dur-fast) var(--ease);
	}

	.waiting:hover {
		background: #f8e3ad;
	}

	.count {
		display: grid;
		min-width: 28px;
		height: 28px;
		flex: none;
		place-items: center;
		padding: 0 6px;
		border-radius: var(--radius-full);
		background: var(--gold);
		font-size: 13px;
		font-weight: 800;
	}

	/* Visitor: the welcome card. */
	.welcome {
		position: relative;
		overflow: hidden;
		margin: var(--space-2) var(--space-3) 0;
		padding: var(--space-5) 18px 18px;
		border-radius: var(--radius-lg);
		color: var(--paper);
		background: var(--ink);
	}

	.welcome h2 {
		position: relative;
		max-width: 15em;
		padding-right: 64px;
		margin: 0;
		font-size: 1.4rem;
		line-height: 1.15;
	}

	.welcome p {
		position: relative;
		margin: 10px 0 0;
		padding-right: 24px;
		color: var(--on-ink-soft);
		font-size: var(--text-sm);
	}

	.coin {
		position: absolute;
		top: -28px;
		right: -28px;
		width: 110px;
		height: 110px;
		border-radius: 50%;
		background: radial-gradient(circle at 35% 30%, #ffd66b, var(--gold) 60%, var(--gold-deep));
		box-shadow: inset 0 0 0 14px rgb(12 27 26 / 8%);
	}

	nav ul {
		display: grid;
		margin: 10px 0 0;
		padding: 0 var(--space-3);
		list-style: none;
	}

	.row {
		display: flex;
		min-height: var(--control-lg);
		align-items: center;
		gap: 14px;
		padding: 0 10px;
		border-radius: var(--radius-md);
		color: var(--ink);
		font-size: var(--text-base);
		font-weight: 600;
		text-decoration: none;
		transition: background-color var(--dur-fast) var(--ease);
	}

	.row:hover {
		background: var(--aqua-tint);
	}

	.row > span:first-of-type {
		flex: 1;
	}

	.pill,
	.badge {
		flex: none;
		padding: 3px 9px;
		border-radius: var(--radius-full);
		font-size: var(--text-xs);
		font-weight: 700;
	}

	.pill {
		color: var(--aqua-deep);
		background: var(--aqua-tint);
	}

	.row:hover .pill {
		background: var(--surface);
	}

	.badge {
		min-width: 24px;
		background: var(--gold);
		font-weight: 800;
		text-align: center;
	}

	.islands {
		padding: var(--space-4) 22px 0;
	}

	.label {
		margin: 0 0 10px;
		color: var(--ink-60);
		font-size: var(--text-xs);
		font-weight: 700;
		letter-spacing: 0.08em;
		text-transform: uppercase;
	}

	.chips {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}

	.chip {
		display: inline-flex;
		min-height: var(--control-sm);
		align-items: center;
		padding: 0 14px;
		border: 1.5px solid var(--line);
		border-radius: var(--radius-full);
		color: var(--ink);
		font-size: var(--text-sm);
		font-weight: 600;
		text-decoration: none;
		transition:
			border-color var(--dur-fast) var(--ease),
			background-color var(--dur-fast) var(--ease);
	}

	.chip:hover {
		border-color: var(--aqua-deep);
		background: var(--aqua-tint);
	}

	.bottom {
		display: grid;
		gap: 10px;
		margin-top: auto;
		padding: var(--space-5) var(--space-5) 22px;
	}

	.start,
	.sign-in {
		display: grid;
		min-height: var(--control-lg);
		place-items: center;
		border-radius: 14px;
		font-size: var(--text-base);
		text-decoration: none;
		transition:
			background-color var(--dur-fast) var(--ease),
			border-color var(--dur-fast) var(--ease);
	}

	.start {
		color: var(--ink);
		background: var(--gold);
		font-weight: 800;
	}

	.start:hover {
		background: var(--gold-deep);
	}

	.sign-in {
		border: 1.5px solid var(--line);
		color: var(--aqua-deep);
		background: var(--surface);
		font-weight: 700;
	}

	.sign-in:hover {
		border-color: var(--aqua-deep);
		background: var(--aqua-tint);
	}

	.small-links {
		display: flex;
		align-items: center;
		justify-content: space-between;
	}

	.small-links a,
	.small-links button {
		display: inline-flex;
		min-height: var(--control-md);
		align-items: center;
		padding: 0;
		border: 0;
		color: var(--aqua-deep);
		background: none;
		font-size: var(--text-sm);
		font-weight: 600;
		text-decoration: none;
		cursor: pointer;
	}

	.small-links button {
		color: var(--ink-60);
	}

	.small-links a:hover,
	.small-links button:hover {
		color: var(--ink);
		text-decoration: underline;
		text-decoration-color: var(--gold);
		text-decoration-thickness: 2px;
	}

	.fine {
		margin: 2px 0 0;
		color: var(--ink-60);
		font-size: var(--text-sm);
		text-align: center;
	}
</style>
