<script lang="ts">
	/**
	 * The phone menu: a drawer from the right, over a dimmed page.
	 *
	 * A native <dialog> opened with showModal(), so the browser does the hard
	 * parts: focus moves in and stays in, the page behind is inert to screen
	 * readers, and Escape closes it. Clicking the dimmed page closes it too.
	 *
	 * Two versions. A signed-in host sees their face, what is waiting for them,
	 * and their campaigns. A visitor sees a moving welcome, how ChipIn works, and
	 * that they never need an account to chip in.
	 *
	 * Three rows: the top bar, a middle that scrolls if it must, and a footer
	 * pinned to the bottom. Sign in and Start a campaign live in that footer, so
	 * they are on screen the moment the menu opens, on any phone.
	 */
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import Avatar from '$lib/components/Avatar.svelte';
	import BrandMark from '$lib/components/BrandMark.svelte';
	import InstallApp from '$lib/components/InstallApp.svelte';
	import TideScene from '$lib/components/TideScene.svelte';
	import { liveMode } from '$lib/backend/config';
	import { hostSignOut } from '$lib/data';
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

	/**
	 * Causes by what they are for, not where they are: there are hundreds of
	 * islands and cays, and a short list of five leaves most people out.
	 */
	const causes = [
		{ id: 'Community', label: 'Community', tone: 'aqua' },
		{ id: 'Medical', label: 'Medical', tone: 'gold' },
		{ id: 'Education', label: 'School', tone: 'gold' },
		{ id: 'Emergency', label: 'Storm & emergency', tone: 'aqua' },
		{ id: 'Funeral', label: 'Funerals', tone: 'aqua' },
		{ id: '', label: 'Everything', tone: 'gold' }
	] as const;

	function causeHref(id: string): string {
		const base = resolve('/discover');
		return id ? `${base}?cause=${encodeURIComponent(id)}` : base;
	}

	let query = $state('');

	async function search(event: SubmitEvent) {
		event.preventDefault();
		const q = query.trim();
		const target = q ? `${resolve('/discover')}?q=${encodeURIComponent(q)}` : resolve('/discover');
		close();
		query = '';
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- resolved above
		await goto(target);
	}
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

		<div class="middle">
			{#if signedIn}
				<a class="me enter" style:--i="0" href={resolve('/host')} onclick={close}>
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
					<a class="waiting enter" style:--i="1" href={resolve('/host')} onclick={close}>
						<span class="count" aria-hidden="true">{me.waiting}</span>
						<span
							><strong>{me.waiting === 1 ? '1 new gift' : `${me.waiting} new gifts`}</strong>
							{me.waiting === 1 ? 'is' : 'are'} waiting for you to confirm</span
						>
					</a>
				{/if}
			{:else}
				<section class="welcome enter" style:--i="0">
					<div class="welcome-text on-dark">
						<h2>Every dollar goes <em>straight</em> to the cause.</h2>
						<p>Bank to bank. ChipIn never holds the money.</p>
					</div>
					<div class="scene"><TideScene height={110} /></div>
				</section>
			{/if}

			<form class="search enter" style:--i="1" role="search" onsubmit={search}>
				<label class="visually-hidden" for="drawer-search">Search causes</label>
				<svg viewBox="0 0 24 24" aria-hidden="true"
					><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg
				>
				<input
					id="drawer-search"
					type="search"
					placeholder="Search a cause, a name, a place"
					autocomplete="off"
					enterkeyhint="search"
					bind:value={query}
				/>
			</form>

			<section class="causes enter" style:--i="2" aria-labelledby="drawer-causes">
				<div class="label-row">
					<p class="label" id="drawer-causes">What moves you?</p>
					<p class="where">All of The Bahamas</p>
				</div>
				<ul>
					{#each causes as cause (cause.id)}
						<li>
							<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- resolved in causeHref -->
							<a class="cause {cause.tone}" href={causeHref(cause.id)} onclick={close}>
								<span class="glyph" aria-hidden="true">
									{#if cause.id === 'Community'}
										<svg viewBox="0 0 24 24"
											><circle cx="8" cy="8.5" r="2.6" /><circle cx="16" cy="8.5" r="2.6" /><path
												d="M3.5 18.5c.6-3 2.4-4.6 4.5-4.6s3.9 1.6 4.5 4.6M11.5 18.5c.6-3 2.4-4.6 4.5-4.6s3.9 1.6 4.5 4.6"
											/></svg
										>
									{:else if cause.id === 'Medical'}
										<svg viewBox="0 0 24 24"
											><path
												d="M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.4 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10Z"
											/><path d="M12 10.5v5M9.5 13h5" /></svg
										>
									{:else if cause.id === 'Education'}
										<svg viewBox="0 0 24 24"
											><path d="m2.5 9.5 9.5-4.5 9.5 4.5-9.5 4.5-9.5-4.5Z" /><path
												d="M6.5 11.5v4.2c1.4 1.4 3.3 2.1 5.5 2.1s4.1-.7 5.5-2.1v-4.2M21.5 9.5v5"
											/></svg
										>
									{:else if cause.id === 'Emergency'}
										<svg viewBox="0 0 24 24"
											><path d="M15.5 5.5A7.5 7.5 0 0 0 5 12M8.5 18.5A7.5 7.5 0 0 0 19 12" /><circle
												cx="12"
												cy="12"
												r="2.6"
											/></svg
										>
									{:else if cause.id === 'Funeral'}
										<svg viewBox="0 0 24 24"
											><path
												d="M12 20v-7M12 13c-3.2 0-5-2.4-5-6 2.6 0 4.2 1 5 2.6.8-1.6 2.4-2.6 5-2.6 0 3.6-1.8 6-5 6Z"
											/><path d="M12 17c-1.4-1.6-3.2-2-5-1.6M12 17c1.4-1.6 3.2-2 5-1.6" /></svg
										>
									{:else}
										<svg viewBox="0 0 24 24"
											><rect x="4" y="4" width="6.5" height="6.5" rx="2" /><rect
												x="13.5"
												y="4"
												width="6.5"
												height="6.5"
												rx="2"
											/><rect x="4" y="13.5" width="6.5" height="6.5" rx="2" /><rect
												x="13.5"
												y="13.5"
												width="6.5"
												height="6.5"
												rx="2"
											/></svg
										>
									{/if}
								</span>
								<span class="cause-label">{cause.label}</span>
							</a>
						</li>
					{/each}
				</ul>
			</section>

			<nav class="enter" style:--i="3" aria-label="Main">
				<ul>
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

			<div class="enter" style:--i="4"><InstallApp /></div>
		</div>

		<div class="bottom">
			{#if signedIn}
				<a class="start" href={resolve('/start')} onclick={close}>Start a new campaign</a>
				<div class="small-links">
					<a href="mailto:hello@chipin242.com">Contact ChipIn</a>
					<button type="button" onclick={signOut}>Sign out</button>
				</div>
			{:else}
				<div class="pair" class:solo={!liveMode}>
					{#if liveMode}
						<a class="sign-in" href={resolve('/host')} onclick={close}>Sign in</a>
					{/if}
					<a class="start" href={resolve('/start')} onclick={close}>Start a campaign</a>
				</div>
				<p class="fine">Free to start. No account needed to chip in.</p>
			{/if}
		</div>
	</div>
</dialog>

<style>
	.drawer {
		position: fixed;
		inset: 0 0 0 auto;
		width: min(380px, 92vw);
		max-width: none;
		height: 100dvh;
		max-height: none;
		margin: 0;
		padding: 0;
		overflow: hidden;
		border: 0;
		border-radius: 26px 0 0 26px;
		color: var(--ink);
		background: var(--paper);
		box-shadow: -12px 0 40px rgb(12 27 26 / 25%);
	}

	.drawer[open] {
		animation: slide-in 420ms cubic-bezier(0.16, 1, 0.3, 1);
	}

	.drawer::backdrop {
		background: rgb(12 27 26 / 55%);
		backdrop-filter: blur(3px);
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

	/* Items rise in one after another as the drawer lands. */
	.drawer[open] .enter {
		animation: rise 460ms cubic-bezier(0.16, 1, 0.3, 1) both;
		animation-delay: calc(90ms + var(--i, 0) * 60ms);
	}

	@keyframes rise {
		from {
			opacity: 0;
			transform: translateY(14px);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.drawer[open],
		.drawer[open] .enter,
		.drawer::backdrop {
			animation: none;
		}
	}

	.panel {
		display: grid;
		height: 100%;
		grid-template-rows: auto minmax(0, 1fr) auto;
	}

	.top {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: var(--space-3) var(--space-3) var(--space-1) var(--space-5);
	}

	.middle {
		display: grid;
		/* max-content, or a short phone squeezes the welcome card to nothing. */
		grid-auto-rows: max-content;
		align-content: start;
		gap: var(--space-4);
		padding: var(--space-2) var(--space-3) var(--space-4);
		overflow-y: auto;
		overscroll-behavior: contain;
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
		border-radius: var(--radius-full);
		background: var(--paper-2);
		cursor: pointer;
		transition:
			background-color var(--dur-fast) var(--ease),
			transform var(--dur-fast) var(--ease);
	}

	.close:hover {
		background: var(--gold-tint);
		transform: rotate(90deg);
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
		width: 20px;
		height: 20px;
		stroke: var(--ink);
		stroke-width: 2;
	}

	/* Signed in: the host's own card. */
	.me {
		display: flex;
		align-items: center;
		gap: 14px;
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
		margin-top: calc(var(--space-2) - var(--space-4));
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

	/* Visitor: the moving welcome. */
	.welcome {
		position: relative;
		overflow: hidden;
		border-radius: 22px;
		background: var(--ink);
		isolation: isolate;
	}

	/* The sky fades in under the text, so the scene can tuck up behind it. */
	.scene {
		position: relative;
		z-index: -1;
		margin-top: -34px;
	}

	.welcome-text {
		padding: 18px 18px 0;
		color: var(--paper);
	}

	.welcome h2 {
		max-width: 12em;
		margin: 0;
		font-size: 1.35rem;
		line-height: 1.12;
		letter-spacing: -0.01em;
	}

	.welcome em {
		color: var(--gold);
		font-style: normal;
	}

	.welcome p {
		max-width: 15em;
		margin: 8px 0 0;
		color: var(--on-ink-soft);
		font-size: var(--text-sm);
		line-height: 1.35;
	}

	/* Search. */
	.search {
		display: flex;
		align-items: center;
		gap: 10px;
		min-height: var(--control-lg);
		padding: 0 14px;
		border: 1.5px solid var(--line);
		border-radius: var(--radius-full);
		background: var(--surface);
		transition:
			border-color var(--dur-fast) var(--ease),
			box-shadow var(--dur-fast) var(--ease);
	}

	.search:focus-within {
		border-color: var(--aqua);
		box-shadow: 0 0 0 4px rgb(5 163 155 / 15%);
	}

	.search svg {
		width: 20px;
		height: 20px;
		stroke: var(--ink-60);
		stroke-width: 2;
	}

	.search input {
		flex: 1;
		min-width: 0;
		height: 100%;
		padding: 0;
		border: 0;
		outline: none;
		color: var(--ink);
		background: transparent;
		font: inherit;
		font-size: var(--text-base);
	}

	.search input::placeholder {
		color: var(--ink-60);
	}

	/* Causes. */
	.label-row {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: var(--space-2);
		padding: 0 4px;
		margin-bottom: 10px;
	}

	.label {
		margin: 0;
		color: var(--ink);
		font-family: var(--font-display);
		font-size: var(--text-base);
		font-weight: 700;
	}

	.where {
		margin: 0;
		color: var(--ink-60);
		font-size: var(--text-xs);
		font-weight: 600;
	}

	.causes ul {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 8px;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.cause {
		display: grid;
		height: 100%;
		min-height: 78px;
		align-content: center;
		justify-items: center;
		gap: 6px;
		padding: 10px 6px;
		border: 1.5px solid transparent;
		border-radius: 16px;
		color: var(--ink);
		font-size: 13px;
		font-weight: 700;
		line-height: 1.15;
		text-align: center;
		text-decoration: none;
		transition:
			border-color var(--dur-fast) var(--ease),
			background-color var(--dur-fast) var(--ease),
			transform var(--dur-fast) var(--ease);
	}

	.cause.aqua {
		background: var(--aqua-tint);
	}

	.cause.gold {
		background: var(--gold-tint);
	}

	.cause:hover {
		border-color: var(--aqua-deep);
		transform: translateY(-2px);
	}

	.cause.gold:hover {
		border-color: var(--gold-deep);
	}

	.glyph {
		display: grid;
		width: 36px;
		height: 36px;
		place-items: center;
		border-radius: 50%;
		background: var(--surface);
	}

	.glyph svg {
		width: 21px;
		height: 21px;
	}

	.cause.gold .glyph svg {
		stroke: #8a5a00;
	}

	/* Rows. */
	nav ul {
		display: grid;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.row {
		display: flex;
		min-height: 48px;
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

	/* Pinned footer: always on screen. */
	.bottom {
		display: grid;
		gap: 8px;
		padding: 14px var(--space-4) calc(14px + env(safe-area-inset-bottom));
		border-top: 1px solid var(--line);
		background: var(--paper);
		box-shadow: 0 -10px 24px rgb(251 247 238 / 90%);
	}

	.pair {
		display: grid;
		grid-template-columns: minmax(0, 1fr) minmax(0, 1.4fr);
		gap: 8px;
	}

	.pair.solo {
		grid-template-columns: 1fr;
	}

	.start,
	.sign-in {
		display: grid;
		min-height: var(--control-lg);
		place-items: center;
		padding: 0 12px;
		border-radius: 14px;
		font-size: var(--text-base);
		text-align: center;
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
		border: 1.5px solid var(--ink);
		color: var(--ink);
		background: var(--surface);
		font-weight: 700;
	}

	.sign-in:hover {
		border-color: var(--aqua-deep);
		color: var(--aqua-deep);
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
		margin: 0;
		color: var(--ink-60);
		font-size: var(--text-xs);
		text-align: center;
	}
</style>
