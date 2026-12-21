<script lang="ts">
	/**
	 * The mobile offcanvas drawer: a GoFundMe-inspired slide-over menu in
	 * ChipIn's Warm Paper, Ink, Aquamarine & Gold identity.
	 *
	 * Native <dialog> opened with showModal() for automatic focus trapping,
	 * Escape handling, and backdrop click-to-close.
	 */
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import Avatar from '#lib/components/Avatar.svelte';
	import BrandMark from '#lib/components/BrandMark.svelte';
	import InstallApp from '#lib/components/InstallApp.svelte';
	import { liveMode } from '#lib/backend/config.ts';
	import { hostSignOut } from '#lib/data/index.ts';
	import { photoSrc, type PrototypePhotoId } from '#lib/prototype/photos.ts';
	import { refreshSession, session } from '#lib/session.svelte.ts';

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

	function onDialogClick(event: MouseEvent) {
		if (event.target === dialog) close();
	}

	async function signOut() {
		await hostSignOut();
		await refreshSession();
		close();
		await goto(resolve('/'), { refreshAll: true });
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

	const pageLinks = $derived(links.filter((l) => !l.href.startsWith('#')));

	const causes: ReadonlyArray<{
		id: string;
		label: string;
		photo: PrototypePhotoId;
		pos: string;
	}> = [
		{ id: 'Medical', label: 'Medical', photo: 'care', pos: 'center 35%' },
		{ id: 'Community', label: 'Community', photo: 'friends', pos: 'center 58%' },
		{ id: 'Education', label: 'School & youth', photo: 'reading', pos: 'center 48%' },
		{ id: 'Emergency', label: 'Emergency', photo: 'food', pos: 'center 40%' },
		{ id: 'Funeral', label: 'Memorials', photo: 'memorial', pos: 'center 55%' },
		{ id: '', label: 'All causes', photo: 'table', pos: 'center 62%' }
	];

	function causeHref(id: string): string {
		const base = resolve('discover');
		return id ? `${base}?cause=${encodeURIComponent(id)}` : base;
	}

	let query = $state('');

	async function search(event: SubmitEvent) {
		event.preventDefault();
		const q = query.trim();

		const target = q ? `${resolve('discover')}?q=${encodeURIComponent(q)}` : resolve('discover');

		close();
		query = '';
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
				<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"></path></svg>
			</button>
		</div>

		<div class="middle">
			{#if signedIn}
				<a class="me enter" style:--i="0" href={resolve('host')} onclick={close}>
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

					<svg class="chev" viewBox="0 0 24 24" aria-hidden="true"
						><path d="m9 5 7 7-7 7"></path></svg
					>
				</a>

				{#if me && me.waiting > 0}
					<a class="waiting enter" style:--i="1" href={resolve('host')} onclick={close}>
						<span class="count" aria-hidden="true">{me.waiting}</span>
						<span>
							<strong>{me.waiting === 1 ? '1 new gift' : `${me.waiting} new gifts`}</strong>
							{me.waiting === 1 ? 'is' : 'are'} waiting for you to confirm
						</span>
					</a>
				{/if}
			{:else}
				<!-- Modern direct-transfer showcase card (replaces cartoon waves) -->
				<section class="direct-card on-dark enter" style:--i="0" aria-label="How ChipIn works">
					<div class="direct-top">
						<div class="avatar-stack" aria-hidden="true">
							<img src={photoSrc('friends', 'square')} alt="" width="28" height="28" />
							<img src={photoSrc('reading', 'square')} alt="" width="28" height="28" />
							<img src={photoSrc('food', 'square')} alt="" width="28" height="28" />
						</div>
						<span class="fee-tag">0% platform fee</span>
					</div>

					<h2>Every dollar goes <em>straight</em> to the cause.</h2>

					<!-- Animated bank-to-bank direct rail -->
					<div class="mini-rail" aria-hidden="true">
						<div class="rail-end">
							<span class="end-icon bank">
								<svg viewBox="0 0 24 24">
									<path d="M3 9.5 12 4l9 5.5"></path>
									<path d="M5 10v8M10 10v8M14 10v8M19 10v8M3 20h18"></path>
								</svg>
							</span>
							<span>Your bank</span>
						</div>

						<div class="rail-wire">
							<span class="wire-base"></span>
							<span class="wire-glow"></span>
							<span class="wire-coin">$</span>
						</div>

						<div class="rail-end">
							<span class="end-icon host">
								<span class="host-pulse"></span>
								<svg viewBox="0 0 24 24">
									<path
										d="M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.4 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10Z"
									></path>
								</svg>
							</span>
							<span>Host bank</span>
						</div>
					</div>

					<p class="direct-sub">Bank to bank across The Bahamas. ChipIn never holds your money.</p>
				</section>
			{/if}

			<form class="search enter" style:--i="1" role="search" onsubmit={search}>
				<label class="visually-hidden" for="drawer-search">Search fundraisers</label>
				<svg viewBox="0 0 24 24" aria-hidden="true">
					<circle cx="11" cy="11" r="7"></circle>
					<path d="m20 20-3.5-3.5"></path>
				</svg>
				<input
					id="drawer-search"
					type="search"
					placeholder="Search causes, names, or islands"
					autocomplete="off"
					enterkeyhint="search"
					bind:value={query}
				/>
			</form>

			<section class="causes enter" style:--i="2" aria-labelledby="drawer-causes">
				<div class="label-row">
					<p class="label" id="drawer-causes">Browse by cause</p>

					<a class="label-link" href={resolve('discover')} onclick={close}>See all →</a>
				</div>
				<ul>
					{#each causes as cause (cause.id)}
						<li>
							<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- resolved in causeHref -->
							<a class="cause-chip" href={causeHref(cause.id)} onclick={close}>
								<img
									src={photoSrc(cause.photo, 'square')}
									alt=""
									width="34"
									height="34"
									style:object-position={cause.pos}
								/>
								<span>{cause.label}</span>
							</a>
						</li>
					{/each}
				</ul>
			</section>

			<nav class="enter" style:--i="3" aria-label="Main">
				<p class="nav-label">Explore ChipIn</p>
				<ul>
					<li>
						<a class="row" href={resolve('host')} onclick={close}>
							<svg viewBox="0 0 24 24" aria-hidden="true">
								<rect x="3.5" y="4.5" width="17" height="15" rx="3"></rect>
								<path d="M8 9.5h8M8 13.5h5"></path>
							</svg>
							<span>Your campaigns</span>
							{#if signedIn && me && me.liveCampaigns > 0}
								<span class="pill">{me.liveCampaigns} live</span>
							{/if}

							<svg class="row-chev" viewBox="0 0 24 24" aria-hidden="true"
								><path d="m9 6 6 6-6 6"></path></svg
							>
						</a>
					</li>
					{#if signedIn}
						<li>
							<a class="row" href={resolve('host#notifications')} onclick={close}>
								<svg viewBox="0 0 24 24" aria-hidden="true">
									<path d="M6 9a6 6 0 0 1 12 0c0 6 2.5 7.5 2.5 7.5h-17S6 15 6 9Z"></path>

									<path d="M10 20a2.2 2.2 0 0 0 4 0"></path>
								</svg>
								<span>Notifications</span>
								{#if me && me.unread > 0}
									<span class="badge">
										{me.unread > 99 ? '99+' : me.unread}<span class="visually-hidden"> unread</span>
									</span>
								{/if}

								<svg class="row-chev" viewBox="0 0 24 24" aria-hidden="true"
									><path d="m9 6 6 6-6 6"></path></svg
								>
							</a>
						</li>
					{/if}
					<li>
						<a class="row" href={resolve('discover')} onclick={close}>
							<svg viewBox="0 0 24 24" aria-hidden="true">
								<circle cx="11" cy="11" r="7"></circle>
								<path d="m20 20-3.5-3.5"></path>
							</svg>
							<span>Discover fundraisers</span>

							<svg class="row-chev" viewBox="0 0 24 24" aria-hidden="true"
								><path d="m9 6 6 6-6 6"></path></svg
							>
						</a>
					</li>
					<li>
						<a class="row" href={resolve('#how')} onclick={close}>
							<svg viewBox="0 0 24 24" aria-hidden="true"
								><path d="M5 12h14M13 6l6 6-6 6"></path></svg
							>
							<span>How ChipIn works</span>

							<svg class="row-chev" viewBox="0 0 24 24" aria-hidden="true"
								><path d="m9 6 6 6-6 6"></path></svg
							>
						</a>
					</li>
					<li>
						<a class="row" href={resolve('trust')} onclick={close}>
							<svg viewBox="0 0 24 24" aria-hidden="true">
								<path d="M12 3 4.5 6v5.5c0 4.6 3.2 8.2 7.5 9.5 4.3-1.3 7.5-4.9 7.5-9.5V6L12 3Z"
								></path>

								<path d="m9 12 2 2 4-4"></path>
							</svg>
							<span>Trust &amp; verification</span>

							<svg class="row-chev" viewBox="0 0 24 24" aria-hidden="true"
								><path d="m9 6 6 6-6 6"></path></svg
							>
						</a>
					</li>
					<li>
						<a class="row" href={resolve('#faq')} onclick={close}>
							<svg viewBox="0 0 24 24" aria-hidden="true">
								<circle cx="12" cy="12" r="8.5"></circle>

								<path d="M9.6 9.5a2.5 2.5 0 1 1 3.4 2.3c-.6.3-1 .8-1 1.5v.4M12 16.8v.2"></path>
							</svg>
							<span>Questions</span>

							<svg class="row-chev" viewBox="0 0 24 24" aria-hidden="true"
								><path d="m9 6 6 6-6 6"></path></svg
							>
						</a>
					</li>
					<li>
						<a class="row" href={resolve('contact')} onclick={close}>
							<svg viewBox="0 0 24 24" aria-hidden="true">
								<rect x="3.5" y="5.5" width="17" height="13" rx="2.5"></rect>
								<path d="m5 7.5 7 5 7-5"></path>
							</svg>
							<span>Contact us</span>

							<svg class="row-chev" viewBox="0 0 24 24" aria-hidden="true"
								><path d="m9 6 6 6-6 6"></path></svg
							>
						</a>
					</li>
					{#each pageLinks as link (link.href)}
						<li>
							<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- caller resolves -->
							<a class="row" href={link.href} onclick={close}>
								<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7"></path></svg>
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
				<a class="start" href={resolve('start')} onclick={close}>Start a ChipIn</a>

				<div class="small-links">
					<a href={resolve('contact')} onclick={close}>Contact ChipIn</a>
					<button type="button" onclick={signOut}>Sign out</button>
				</div>
			{:else}
				<div class="pair">
					<a class="start" href={resolve('start')} onclick={close}>Start a ChipIn</a>

					<a class="sign-in" href={resolve('host')} onclick={close}>Sign in / Sign up</a>
				</div>
				<p class="fine">Free to start · No account needed to chip in.</p>
			{/if}
		</div>
	</div>
</dialog>

<style>
	.drawer {
		position: fixed;
		inset: 0 0 0 auto;
		width: min(392px, 92vw);
		max-width: none;
		height: 100dvh;
		max-height: none;
		margin: 0;
		padding: 0;
		overflow: hidden;
		border: 0;
		border-radius: 24px 0 0 24px;
		color: var(--ink);
		background: var(--paper);
		box-shadow: -16px 0 48px rgb(12 27 26 / 28%);
	}

	.drawer[open] {
		animation: slide-in 380ms cubic-bezier(0.16, 1, 0.3, 1);
	}

	.drawer::backdrop {
		background: rgb(12 27 26 / 58%);
		backdrop-filter: blur(4px);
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

	.drawer[open] .enter {
		animation: rise 400ms cubic-bezier(0.16, 1, 0.3, 1) both;
		animation-delay: calc(70ms + var(--i, 0) * 50ms);
	}

	@keyframes rise {
		from {
			opacity: 0;
			transform: translateY(12px);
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
		padding: var(--space-3) var(--space-4) var(--space-2) var(--space-5);
		border-bottom: 1px solid var(--line);
		background: var(--paper);
	}

	.middle {
		display: grid;
		grid-auto-rows: max-content;
		align-content: start;
		gap: var(--space-4);
		padding: var(--space-4);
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
		border: 1px solid var(--line);
		border-radius: var(--radius-full);
		background: var(--surface);
		cursor: pointer;
		transition:
			background-color var(--dur-fast) var(--ease),
			border-color var(--dur-fast) var(--ease);
	}

	.close:hover {
		border-color: var(--ink-60);
		background: var(--paper-2);
	}

	svg {
		width: 20px;
		height: 20px;
		flex: none;
		fill: none;
		stroke: var(--aqua-deep);
		stroke-linecap: round;
		stroke-linejoin: round;
		stroke-width: 1.9;
	}

	.close svg {
		stroke: var(--ink);
		stroke-width: 2.1;
	}

	/* ---- Signed-in host card ----------------------------------------------- */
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

	/* ---- Visitor Direct Transfer Showcase Card ----------------------------- */
	.direct-card {
		display: grid;
		gap: 14px;
		padding: 18px;
		border-radius: 20px;
		background:
			radial-gradient(80% 75% at 92% 10%, rgb(5 163 155 / 28%), transparent 68%), var(--ink);
		color: var(--paper);
		box-shadow: var(--shadow-md);
	}

	.direct-top {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 10px;
	}

	.avatar-stack {
		display: flex;
		align-items: center;
	}

	.avatar-stack img {
		width: 28px;
		height: 28px;
		margin-left: -7px;
		border: 2px solid var(--ink);
		border-radius: 50%;
		object-fit: cover;
	}

	.avatar-stack img:first-child {
		margin-left: 0;
	}

	.fee-tag {
		padding: 4px 10px;
		border: 1px solid rgb(242 176 30 / 40%);
		border-radius: var(--radius-full);
		background: rgb(242 176 30 / 14%);
		color: var(--gold);
		font-size: 11px;
		font-weight: 700;
		letter-spacing: 0.04em;
		text-transform: uppercase;
	}

	.direct-card h2 {
		margin: 0;
		color: var(--paper);
		font-size: 1.32rem;
		line-height: 1.15;
		letter-spacing: -0.02em;
	}

	.direct-card em {
		color: var(--gold);
		font-style: normal;
	}

	/* Animated mini bank-to-bank direct rail */
	.mini-rail {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr) auto;
		align-items: center;
		gap: 10px;
		padding: 12px 14px;
		border: 1px solid rgb(251 247 238 / 12%);
		border-radius: 14px;
		background: rgb(251 247 238 / 6%);
	}

	.rail-end {
		display: grid;
		justify-items: center;
		gap: 5px;
	}

	.rail-end span:last-child {
		color: var(--on-ink-soft);
		font-size: 10px;
		font-weight: 700;
		letter-spacing: 0.03em;
		white-space: nowrap;
	}

	.end-icon {
		position: relative;
		display: grid;
		width: 36px;
		height: 36px;
		place-items: center;
		border-radius: 50%;
	}

	.end-icon.bank {
		border: 1.5px solid rgb(20 190 178 / 50%);
		background: rgb(20 190 178 / 16%);
	}

	.end-icon.bank svg {
		width: 17px;
		height: 17px;
		stroke: var(--aqua-bright);
	}

	.end-icon.host {
		border: 1.5px solid var(--gold);
		background: var(--gold);
	}

	.end-icon.host svg {
		width: 17px;
		height: 17px;
		stroke: var(--ink);
	}

	.host-pulse {
		position: absolute;
		inset: -5px;
		border: 2px solid var(--gold);
		border-radius: 50%;
		opacity: 0;
		animation: mini-arrive 3s ease-out infinite;
	}

	.rail-wire {
		position: relative;
		height: 22px;
		display: flex;
		align-items: center;
		margin-bottom: 14px;
	}

	.wire-base {
		position: absolute;
		right: 0;
		left: 0;
		height: 3px;
		border-radius: 999px;
		background: linear-gradient(90deg, rgb(20 190 178 / 40%), rgb(242 176 30 / 55%));
	}

	.wire-glow {
		position: absolute;
		left: 0;
		width: 34%;
		height: 3px;
		border-radius: 999px;
		background: linear-gradient(90deg, transparent, var(--aqua-bright), var(--gold));
		animation: mini-beam 3s cubic-bezier(0.45, 0, 0.35, 1) infinite;
	}

	.wire-coin {
		position: absolute;
		left: 0;
		display: grid;
		width: 20px;
		height: 20px;
		place-items: center;
		border-radius: 50%;
		background: var(--gold);
		color: var(--ink);
		font-family: var(--font-display);
		font-size: 11px;
		font-weight: 800;
		box-shadow: 0 0 0 4px rgb(242 176 30 / 26%);
		animation: mini-coin 3s cubic-bezier(0.45, 0, 0.35, 1) infinite;
	}

	@keyframes mini-coin {
		0% {
			left: 0;
			opacity: 0;
			transform: scale(0.75);
		}
		12% {
			opacity: 1;
			transform: scale(1);
		}
		76% {
			left: calc(100% - 20px);
			opacity: 1;
			transform: scale(1);
		}
		90%,
		100% {
			left: calc(100% - 20px);
			opacity: 0;
			transform: scale(1.15);
		}
	}

	@keyframes mini-beam {
		0% {
			left: -10%;
			opacity: 0;
		}
		16% {
			opacity: 1;
		}
		76% {
			left: 68%;
			opacity: 0.9;
		}
		92%,
		100% {
			left: 72%;
			opacity: 0;
		}
	}

	@keyframes mini-arrive {
		0%,
		70% {
			opacity: 0;
			transform: scale(0.9);
		}
		78% {
			opacity: 0.85;
			transform: scale(1.06);
		}
		100% {
			opacity: 0;
			transform: scale(1.36);
		}
	}

	.direct-sub {
		margin: 0;
		color: var(--on-ink-soft);
		font-size: var(--text-xs);
		line-height: 1.45;
	}

	/* ---- Search ------------------------------------------------------------ */
	.search {
		display: flex;
		align-items: center;
		gap: 10px;
		min-height: 48px;
		padding: 0 14px;
		border: 1.5px solid var(--border);
		border-radius: var(--radius-full);
		background: var(--surface);
		transition:
			border-color var(--dur-fast) var(--ease),
			box-shadow var(--dur-fast) var(--ease);
	}

	.search:focus-within {
		border-color: var(--aqua-deep);
		box-shadow: 0 0 0 3px var(--aqua-tint);
	}

	.search svg {
		width: 18px;
		height: 18px;
		stroke: var(--ink-60);
	}

	.search input {
		flex: 1;
		min-width: 0;
		height: 100%;
		min-height: 0;
		padding: 0;
		border: 0;
		border-radius: 0;
		box-shadow: none;
		color: var(--ink);
		background: transparent;
		font-size: var(--text-sm);
		appearance: none;
		-webkit-appearance: none;
	}

	.search input:hover,
	.search input:focus {
		border: 0;
		box-shadow: none;
		outline: none;
	}

	.search input::-webkit-search-decoration,
	.search input::-webkit-search-cancel-button {
		appearance: none;
		-webkit-appearance: none;
	}

	.search input::placeholder {
		color: var(--ink-60);
	}

	/* ---- Real-photo Cause Chips -------------------------------------------- */
	.label-row {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: var(--space-2);
		margin-bottom: 10px;
	}

	.label,
	.nav-label {
		margin: 0;
		color: var(--ink-60);
		font-size: 11px;
		font-weight: 700;
		letter-spacing: 0.09em;
		text-transform: uppercase;
	}

	.nav-label {
		margin-bottom: 6px;
		padding: 0 6px;
	}

	.label-link {
		color: var(--aqua-deep);
		font-size: var(--text-xs);
		font-weight: 700;
		text-decoration: none;
	}

	.causes ul {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 8px;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.cause-chip {
		display: flex;
		min-height: 48px;
		align-items: center;
		gap: 10px;
		padding: 6px 10px 6px 6px;
		border: 1px solid var(--line);
		border-radius: var(--radius-full);
		background: var(--surface);
		color: var(--ink);
		font-size: 13px;
		font-weight: 700;
		text-decoration: none;
		transition:
			border-color var(--dur-fast) var(--ease),
			background-color var(--dur-fast) var(--ease);
	}

	.cause-chip:hover {
		border-color: var(--aqua-deep);
		background: var(--aqua-tint);
	}

	.cause-chip img {
		width: 34px;
		height: 34px;
		flex: none;
		border-radius: 50%;
		object-fit: cover;
	}

	.cause-chip span {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	/* ---- Nav Rows ---------------------------------------------------------- */
	nav ul {
		display: grid;
		gap: 2px;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.row {
		display: flex;
		min-height: 48px;
		align-items: center;
		gap: 12px;
		padding: 0 10px;
		border-radius: var(--radius-md);
		color: var(--ink);
		font-size: var(--text-base);
		font-weight: 600;
		text-decoration: none;
		transition: background-color var(--dur-fast) var(--ease);
	}

	.row:hover {
		background: var(--paper-2);
	}

	.row > span:first-of-type {
		flex: 1;
	}

	.row-chev {
		width: 16px;
		height: 16px;
		stroke: var(--ink-40);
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

	.badge {
		min-width: 24px;
		background: var(--gold);
		color: var(--ink);
		font-weight: 800;
		text-align: center;
	}

	/* ---- Pinned Bottom Dock ------------------------------------------------ */
	.bottom {
		display: grid;
		gap: 10px;
		padding: var(--space-4) var(--space-4) max(var(--space-4), env(safe-area-inset-bottom));
		border-top: 1px solid var(--line);
		background: var(--surface);
	}

	.pair {
		display: grid;
		grid-template-columns: 1fr;
		gap: 8px;
	}

	.pair.solo {
		grid-template-columns: 1fr;
	}

	.start,
	.sign-in {
		display: inline-flex;
		width: 100%;
		min-height: 48px;
		align-items: center;
		justify-content: center;
		padding: 10px var(--space-4);
		border-radius: var(--radius-full);
		font-size: var(--text-sm);
		font-weight: 700;
		text-align: center;
		text-decoration: none;
		white-space: nowrap;
		transition:
			background-color var(--dur-fast) var(--ease),
			border-color var(--dur-fast) var(--ease);
	}

	.start {
		color: white;
		background: var(--aqua-deep);
	}

	.start:hover {
		background: var(--aqua-press);
	}

	.sign-in {
		border: 1.5px solid var(--border-strong);
		color: var(--ink);
		background: var(--paper);
	}

	.sign-in:hover {
		background: var(--paper-2);
	}

	.fine {
		margin: 0;
		color: var(--ink-60);
		font-size: var(--text-xs);
		text-align: center;
	}

	.small-links {
		display: flex;
		justify-content: space-between;
		gap: var(--space-3);
		font-size: var(--text-sm);
	}

	.small-links a,
	.small-links button {
		padding: 6px 4px;
		border: 0;
		background: transparent;
		color: var(--ink-60);
		font-weight: 600;
		text-decoration: none;
		cursor: pointer;
	}

	.small-links a:hover,
	.small-links button:hover {
		color: var(--ink);
		text-decoration: underline;
	}

	@media (prefers-reduced-motion: reduce) {
		.drawer[open],
		.drawer[open] .enter,
		.drawer::backdrop,
		.wire-coin,
		.wire-glow,
		.host-pulse {
			animation: none;
		}

		.wire-glow,
		.host-pulse {
			display: none;
		}

		.wire-coin {
			left: calc(50% - 10px);
			opacity: 1;
		}
	}
</style>
