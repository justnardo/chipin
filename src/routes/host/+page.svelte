<script lang="ts">
	/**
	 * A host's home: every campaign they have started, with its review status,
	 * and the way into each one's report dashboard. Reviewers also get a link to
	 * the approval queue here.
	 */
	import { browser } from '$app/environment';
	import { resolve } from '$app/paths';
	import HostSignIn from '$lib/components/HostSignIn.svelte';
	import HostProfileCard from '$lib/components/HostProfileCard.svelte';
	import HostVerification from '$lib/components/HostVerification.svelte';
	import NotificationList from '$lib/components/NotificationList.svelte';
	import ProgressCoinBar from '$lib/components/ProgressCoinBar.svelte';
	import SiteFooter from '$lib/components/SiteFooter.svelte';
	import SiteHeader from '$lib/components/SiteHeader.svelte';
	import StatusChip from '$lib/components/StatusChip.svelte';
	import {
		dataMode,
		hostSignOut,
		hostUser,
		isAdmin,
		loadMyCampaigns,
		loadMyTeamPages,
		type CardCampaign
	} from '$lib/data';
	import { formatGoal } from '$lib/prototype/campaigns';
	import { refreshSession } from '$lib/session.svelte';

	const live = dataMode === 'live';

	let view = $state<'loading' | 'signed_out' | 'ready' | 'error'>(live ? 'loading' : 'ready');
	let campaigns = $state<CardCampaign[]>([]);
	let myPages = $state<Awaited<ReturnType<typeof loadMyTeamPages>>>([]);
	let reviewer = $state(false);

	type Tone = 'active' | 'received' | 'pending' | 'paused' | 'disputed' | 'closed';

	/** What each status means to the host, in their words. */
	const STATUS: Record<string, { label: string; tone: Tone; note: string }> = {
		draft: { label: 'Draft', tone: 'paused', note: 'Not submitted yet.' },
		submitted: {
			label: 'Waiting for review',
			tone: 'pending',
			note: 'ChipIn is checking your campaign and bank details. Nobody can see it yet.'
		},
		under_review: {
			label: 'In review',
			tone: 'pending',
			note: 'A reviewer is looking at it now.'
		},
		active: { label: 'Live', tone: 'active', note: 'Share your link. Donors can chip in.' },
		rejected: {
			label: 'Not approved',
			tone: 'disputed',
			note: 'ChipIn could not approve this campaign yet. The reviewer’s reason is below.'
		},
		paused: {
			label: 'Paused',
			tone: 'paused',
			note: 'Not taking contributions. A change to your bank details, or reports from the community, pause a campaign until ChipIn reviews it.'
		},
		goal_met: { label: 'Goal reached', tone: 'received', note: 'Well done.' },
		expired: { label: 'Ended', tone: 'closed', note: 'This campaign has ended.' },
		withdrawn: { label: 'Withdrawn', tone: 'closed', note: 'You withdrew this campaign.' },
		closed: { label: 'Closed', tone: 'closed', note: 'This campaign is closed.' }
	};

	function statusOf(c: CardCampaign) {
		return STATUS[c.status ?? 'draft'] ?? STATUS.draft;
	}

	function isPublic(c: CardCampaign): boolean {
		return ['active', 'paused', 'goal_met', 'expired', 'closed'].includes(c.status ?? '');
	}

	async function load() {
		try {
			const user = await hostUser();
			if (!user) {
				view = 'signed_out';
				return;
			}
			const [mine, admin] = await Promise.all([loadMyCampaigns(), isAdmin()]);
			campaigns = mine;
			void loadMyTeamPages().then((p) => (myPages = p));
			reviewer = admin;
			view = 'ready';
			void refreshSession();
		} catch {
			view = 'error';
		}
	}

	$effect(() => {
		if (!browser || !live) return;
		void load();
	});

	async function signOut() {
		await hostSignOut();
		await refreshSession();
		campaigns = [];
		reviewer = false;
		view = 'signed_out';
	}
</script>

<svelte:head>
	<title>Your campaigns | ChipIn</title>
	<meta name="robots" content="noindex,nofollow" />
</svelte:head>

<SiteHeader />

<main class="shell page">
	{#if !live}
		<section class="card">
			<h1>Your campaigns</h1>
			<p>
				In this prototype, campaigns live in your browser. Open one from Discover, or start a new
				one.
			</p>
			<a class="primary" href={resolve('/start')}>Start a campaign</a>
		</section>
	{:else if view === 'loading'}
		<p class="lede" role="status">Loading…</p>
	{:else if view === 'signed_out'}
		<HostSignIn onsignedin={load} />
	{:else if view === 'error'}
		<section class="card">
			<p>Could not load your campaigns. Check your connection and reload.</p>
		</section>
	{:else}
		<div class="head">
			<div>
				<p class="eyebrow">Hosts</p>
				<h1>Your campaigns</h1>
			</div>
			<div class="head-actions">
				{#if reviewer}
					<a class="ghost" href={resolve('/admin')}>Review queue</a>
				{/if}
				<a class="primary" href={resolve('/start')}>Start a campaign</a>
			</div>
		</div>

		<HostProfileCard />
		<NotificationList />
		<HostVerification />

		{#if campaigns.length === 0}
			<section class="card empty">
				<p>You have not started a campaign yet.</p>
			</section>
		{:else}
			<ul class="list">
				{#each campaigns as c (c.slug)}
					<li class="card item">
						<div class="item-head">
							<h2>{c.title}</h2>
							<StatusChip label={statusOf(c).label} tone={statusOf(c).tone} />
						</div>
						{#if c.role === 'cohost'}
							<p class="cohost">You’re a co-host of this campaign for {c.hostName}.</p>
						{/if}
						<p class="note">{statusOf(c).note}</p>
						{#if c.reviewNote}
							<p class="review-note"><strong>Reviewer’s note:</strong> {c.reviewNote}</p>
						{/if}
						<ProgressCoinBar received={c.received} goal={c.goal} />
						<div class="item-actions">
							<a class="primary" href={resolve('/c/[slug]/host', { slug: c.slug })}
								>Review reports</a
							>
							{#if isPublic(c)}
								<a class="ghost" href={resolve('/c/[slug]', { slug: c.slug })}>Campaign page</a>
							{/if}
						</div>
					</li>
				{/each}
			</ul>
		{/if}

		{#if myPages.length > 0}
			<section class="card team" aria-labelledby="team-heading">
				<h2 id="team-heading">Your team pages</h2>
				<ul>
					{#each myPages as p (p.slug)}
						<li>
							<a href={resolve('/t/[slug]', { slug: p.slug })}>{p.title}</a>
							<span
								>for {p.campaignTitle} · {formatGoal(p.raisedCents)} of {formatGoal(
									p.goalCents
								)}{p.hidden ? ' · hidden by the host' : ''}</span
							>
						</li>
					{/each}
				</ul>
			</section>
		{/if}

		<button type="button" class="text-button" onclick={signOut}>Sign out</button>
	{/if}
</main>

<SiteFooter />

<style>
	.page {
		display: grid;
		max-width: 860px;
		gap: var(--space-5);
		padding-block: var(--space-7) var(--space-9);
	}

	h1 {
		margin: 0;
	}

	.cohost {
		margin: 0;
		color: var(--aqua-deep);
		font-size: var(--text-sm);
		font-weight: 600;
	}

	.team {
		padding: var(--space-5);
	}

	.team h2 {
		margin: 0 0 var(--space-3);
		font-size: var(--text-lg);
	}

	.team ul {
		display: grid;
		gap: var(--space-3);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.team li {
		display: grid;
		gap: 2px;
	}

	.team li span {
		color: var(--ink-60);
		font-size: var(--text-sm);
	}

	.review-note {
		margin: 0;
		padding: var(--space-3) var(--space-4);
		border-left: 3px solid var(--gold-deep);
		border-radius: var(--radius-sm);
		background: var(--gold-tint);
		overflow-wrap: anywhere;
	}

	.head {
		display: flex;
		flex-wrap: wrap;
		align-items: end;
		justify-content: space-between;
		gap: var(--space-4);
	}

	.head-actions,
	.item-actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-3);
	}

	.list {
		display: grid;
		gap: var(--space-4);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.item {
		display: grid;
		gap: var(--space-3);
	}

	.item-head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3);
	}

	.item h2 {
		margin: 0;
		font-size: var(--text-lg);
	}

	.note,
	.empty p {
		margin: 0;
	}

	.text-button {
		justify-self: start;
		padding: 0;
		border: 0;
		color: var(--aqua-deep);
		background: none;
		font: inherit;
		text-decoration: underline;
		text-underline-offset: 3px;
		cursor: pointer;
		transition: color var(--dur-fast) var(--ease);
	}

	.text-button:hover {
		color: var(--aqua-press);
	}
</style>
