<script lang="ts">
	/**
	 * A co-host invite. Shows which campaign it is for, asks the person to sign
	 * in (or uses their session), takes the name the team will see, and joins.
	 */
	import { browser } from '$app/environment';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import Field from '$lib/components/Field.svelte';
	import HostSignIn from '$lib/components/HostSignIn.svelte';
	import SiteFooter from '$lib/components/SiteFooter.svelte';
	import SiteHeader from '$lib/components/SiteHeader.svelte';
	import {
		acceptCohostInvite,
		dataMode,
		hostUser,
		previewCohostInvite,
		type InvitePreview
	} from '$lib/data';
	import { refreshSession, session } from '$lib/session.svelte';

	const live = dataMode === 'live';
	const token = $derived(page.params.token ?? '');

	let invite = $state<InvitePreview | null>(null);
	let view = $state<'loading' | 'bad' | 'sign_in' | 'ready'>('loading');
	let name = $state('');
	let busy = $state(false);
	let error = $state('');

	async function load() {
		if (!live) {
			view = 'bad';
			return;
		}
		invite = await previewCohostInvite(token);
		if (!invite) {
			view = 'bad';
			return;
		}
		const user = await hostUser();
		view = user ? 'ready' : 'sign_in';
		await refreshSession();
		name = session.me?.displayName ?? '';
	}

	$effect(() => {
		if (browser) void load();
	});

	async function join(event: SubmitEvent) {
		event.preventDefault();
		if (busy) return;
		busy = true;
		error = '';
		const res = await acceptCohostInvite(token, name);
		busy = false;
		if (res.error) {
			error = res.error;
			return;
		}
		await refreshSession();
		await goto(resolve('/c/[slug]/host', { slug: res.value ?? '' }));
	}
</script>

<svelte:head>
	<title>Join as a co-host | ChipIn</title>
	<meta name="robots" content="noindex,nofollow" />
</svelte:head>

<SiteHeader showStartAction={false} />

<main class="shell page">
	{#if view === 'loading'}
		<p class="muted" role="status">Checking your invite…</p>
	{:else if view === 'bad'}
		<section class="card box">
			<h1>This invite link doesn’t work</h1>
			<p>
				It may have been used already, cancelled, or it’s more than seven days old. Ask the host to
				send you a new one.
			</p>
			<a class="ghost" href={resolve('/discover')}>Browse campaigns</a>
		</section>
	{:else if invite}
		<section class="card box">
			<img src={invite.coverImage} alt="" />
			<p class="eyebrow">You’re invited</p>
			<h1>Help run “{invite.campaignTitle}”</h1>
			<p>
				{invite.hostName} would like you as a co-host. You’ll be able to confirm gifts when they arrive,
				post updates and thank people on the wall. The bank details stay with the owner.
			</p>
			{#if view === 'sign_in'}
				<HostSignIn
					onsignedin={() => load()}
					eyebrow="One quick step"
					title="Sign in to join the team"
					level="h2"
				/>
			{:else}
				<form onsubmit={join}>
					<Field label="Your name, as the team will see it">
						<input type="text" bind:value={name} maxlength="80" autocomplete="name" required />
					</Field>
					{#if error}<p class="error" role="alert">{error}</p>{/if}
					<button type="submit" class="primary" disabled={busy}
						>{busy ? 'Joining…' : 'Join as a co-host'}</button
					>
				</form>
			{/if}
		</section>
	{/if}
</main>

<SiteFooter />

<style>
	.page {
		max-width: 620px;
		padding-block: var(--space-7) var(--space-9);
	}

	.box {
		display: grid;
		gap: var(--space-3);
		padding: var(--space-5);
		overflow: hidden;
		border-radius: var(--radius-lg);
	}

	.box img {
		width: calc(100% + 2 * var(--space-5));
		max-width: none;
		height: 180px;
		margin: calc(-1 * var(--space-5)) calc(-1 * var(--space-5)) var(--space-2);
		object-fit: cover;
	}

	h1 {
		margin: 0;
		font-size: var(--text-2xl);
	}

	.eyebrow,
	.box > p {
		margin: 0;
	}

	.box > p:not(.eyebrow) {
		color: #24403e;
	}

	.step {
		font-weight: 700;
	}

	form {
		display: grid;
		gap: var(--space-4);
		margin-top: var(--space-2);
	}

	.muted {
		color: var(--ink-60);
	}

	.error {
		margin: 0;
		color: var(--status-dispute);
		font-size: var(--text-sm);
	}
</style>
