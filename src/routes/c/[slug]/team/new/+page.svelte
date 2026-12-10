<script lang="ts">
	/**
	 * Start a team page for a campaign: your name, a title, a few lines and a
	 * goal. No bank details: gifts go to the campaign's own accounts.
	 */
	import { browser } from '$app/env';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import Field from '#lib/components/Field.svelte';
	import HostSignIn from '#lib/components/HostSignIn.svelte';
	import SiteFooter from '#lib/components/SiteFooter.svelte';
	import SiteHeader from '#lib/components/SiteHeader.svelte';
	import {
		checkTeamPage,
		createTeamPage,
		dataMode,
		hostUser,
		loadCampaign,
		type CampaignView
	} from '#lib/data/index.ts';
	import { refreshSession, session } from '#lib/session.svelte.ts';

	const live = dataMode === 'live';
	const slug = $derived(page.params.slug ?? '');

	let campaign = $state<CampaignView | null>(null);
	let view = $state<'loading' | 'closed' | 'sign_in' | 'form'>('loading');
	let name = $state('');
	let title = $state('');
	let story = $state('');
	let goal = $state('500');
	let busy = $state(false);
	let error = $state('');

	async function load() {
		campaign = live ? await loadCampaign(slug) : null;
		if (!campaign || campaign.status !== 'active' || !campaign.allowTeamPages) {
			view = 'closed';
			return;
		}
		const user = await hostUser();
		if (!user) {
			view = 'sign_in';
			return;
		}
		await refreshSession();
		name = name || session.me?.displayName || '';
		if (!title)
			title = `${(name || 'I').split(/\s+/)[0]} is raising money for ${campaign.title}`.slice(
				0,
				100
			);
		view = 'form';
	}

	$effect(() => {
		if (browser) void load();
	});

	async function submit(event: SubmitEvent) {
		event.preventDefault();
		if (busy) return;
		const goalCents = Math.round(Number(goal.replace(/[^0-9.]/g, '')) * 100);
		const input = { displayName: name, title, story, goalCents };
		error = checkTeamPage(input);
		if (error) return;
		busy = true;
		const res = await createTeamPage(slug, input);
		busy = false;
		if (res.error) {
			error = res.error;
			return;
		}
		await goto(resolve('/t/[slug]', { slug: res.value ?? '' }));
	}
</script>

<svelte:head>
	<title>Start a team page | ChipIn</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<SiteHeader />

<main class="shell page">
	{#if view === 'loading'}
		<p class="muted" role="status">Loading…</p>
	{:else if view === 'closed' || !campaign}
		<section class="card box">
			<h1>Team pages aren’t open for this campaign</h1>
			<p>
				The host hasn’t turned them on, or the campaign isn’t taking gifts right now. You can still
				chip in or share it.
			</p>
			<a class="ghost" href={resolve('/c/[slug]', { slug })}>Back to the campaign</a>
		</section>
	{:else}
		<section class="card box">
			<img src={campaign.coverImage} alt="" />
			<p class="eyebrow">Team fundraising</p>
			<h1>Raise money for “{campaign.title}”</h1>
			<p class="lede">
				Make your own page and share it with your people. Every gift goes straight to {campaign.hostName}’s
				bank account and counts toward their total. Your page shows how much came through you.
			</p>
			{#if view === 'sign_in'}
				<p class="step">Sign in with your email first. We’ll send you a code.</p>
				<HostSignIn
					onsignedin={() => load()}
					eyebrow="One quick step"
					title="Sign in to make your page"
					level="h2"
				/>
			{:else}
				<form onsubmit={submit}>
					<Field label="Your name, as supporters will see it">
						<input type="text" bind:value={name} maxlength="80" autocomplete="name" required />
					</Field>
					<Field label="Title of your page">
						<input type="text" bind:value={title} maxlength="100" required />
					</Field>
					<Field label="Why you’re doing it (optional)" hint="A few lines in your own words.">
						<textarea
							bind:value={story}
							rows="4"
							maxlength="1500"
							placeholder="I sang in this choir for ten years. Let’s get them to Kingston."
						></textarea>
					</Field>

					<Field label="Your goal (BSD)" hint="What you hope to raise through your page.">
						<input type="text" inputmode="decimal" bind:value={goal} required />
					</Field>

					{#if error}
						<p class="error" role="alert">{error}</p>
					{/if}

					<button type="submit" class="primary" disabled={busy}
						>{busy ? 'Making your page…' : 'Create my page'}</button
					>
				</form>
			{/if}
		</section>
	{/if}
</main>

<SiteFooter />

<style>
	.page {
		max-width: 640px;
		padding-block: var(--space-7) var(--space-9);
	}

	.muted {
		color: var(--ink-60);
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
		height: 160px;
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

	.lede {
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

	.error {
		margin: 0;
		color: var(--status-dispute);
		font-size: var(--text-sm);
	}
</style>
