<script lang="ts">
	/**
	 * A team fundraising page: one supporter's own push for a campaign. Their
	 * face, their words, their progress, and a clear line that the money goes
	 * to the campaign's own reviewed accounts, not to them.
	 */
	import { browser } from '$app/env';
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import Avatar from '#lib/components/Avatar.svelte';
	import Button from '#lib/components/Button.svelte';
	import ProgressCoinBar from '#lib/components/ProgressCoinBar.svelte';
	import ShareButtons from '#lib/components/ShareButtons.svelte';
	import SiteFooter from '#lib/components/SiteFooter.svelte';
	import SiteHeader from '#lib/components/SiteHeader.svelte';
	import StatusImageButton from '#lib/components/StatusImageButton.svelte';
	import VerifiedBadge from '#lib/components/VerifiedBadge.svelte';
	import { dataMode, loadTeamPage, type TeamPageWithCampaign } from '#lib/data/index.ts';
	import { formatGoal } from '#lib/prototype/campaigns.ts';
	import { absoluteUrl } from '#lib/share.ts';

	const live = dataMode === 'live';
	const slug = $derived(page.params.slug ?? '');

	let data = $state<TeamPageWithCampaign | null>(null);
	let loaded = $state(false);
	let failed = $state(false);

	$effect(() => {
		if (!browser) return;
		const wanted = slug;
		loaded = false;
		failed = false;
		loadTeamPage(wanted)
			.then((p) => {
				if (wanted === slug) data = p;
			})
			.catch(() => (failed = true))
			.finally(() => (loaded = true));
	});

	const percent = $derived(
		data && data.goalCents > 0
			? Math.min(100, Math.round((data.raisedCents / data.goalCents) * 100))
			: 0
	);

	const open = $derived(data?.campaign.status === 'active');
	const firstName = $derived(data ? data.displayName.split(/\s+/)[0] : '');
</script>

<svelte:head>
	<title>{data ? `${data.title} | ChipIn` : 'Team page | ChipIn'}</title>
	{#if data}<meta
			name="description"
			content={`${data.displayName} is fundraising for ${data.campaign.title}.`}
		/>{/if}
</svelte:head>

<SiteHeader />

<main class="shell page">
	{#if !loaded}
		<p class="muted" role="status">Loading…</p>
	{:else if failed || !data}
		<section class="missing">
			<h1>{failed ? 'Could not load this page' : 'Team page not found'}</h1>
			<p>
				{failed
					? 'Check your connection and try again.'
					: 'It may have been hidden by the campaign host, or the link is wrong.'}
			</p>
			<Button href={resolve('discover')}>Browse campaigns</Button>
		</section>
	{:else}
		{#if data.hidden}
			<p class="hidden-note">This page is hidden. Only you and the campaign team can see it.</p>
		{/if}
		<section class="hero">
			<div class="who">
				<Avatar name={data.displayName} src={data.avatarUrl} size={72} />
				<p class="kicker">{data.displayName} is fundraising for</p>
				<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- resolved -->
				<a class="cause" href={resolve('/c/[slug]', { slug: data.campaign.slug })}
					>{data.campaign.title}</a
				>
			</div>
			<h1>{data.title}</h1>
			{#if data.story}<p class="story">{data.story}</p>{/if}
		</section>

		<div class="grid">
			<div class="card money">
				<div class="amount-row">
					<div>
						<p class="amount tabular">{formatGoal(data.raisedCents)}</p>
						<p class="sub">raised through {firstName}’s page, of {formatGoal(data.goalCents)}</p>
					</div>
					<p class="pct tabular">{percent}%</p>
				</div>
				<ProgressCoinBar
					received={data.raisedCents / 100}
					goal={data.goalCents / 100}
					showLabel={false}
				/>
				<p class="sub">
					{data.giftCount}
					{data.giftCount === 1 ? 'gift' : 'gifts'} confirmed by the host
				</p>
				{#if open}
					<Button
						full
						href={`${resolve('/c/[slug]/chip-in', { slug: data.campaign.slug })}?team=${encodeURIComponent(data.slug)}`}
						>Chip in through {firstName}’s page</Button
					>
				{:else}
					<p class="closed">This campaign isn’t taking gifts right now.</p>
				{/if}
				<div class="share">
					<ShareButtons url={page.url.pathname} message={`${data.title}: chip in here`} />
				</div>
				{#if live}
					<StatusImageButton
						variant="link"
						fileName={`chipin-${data.slug}.png`}
						input={() => ({
							title: data!.title,
							hostName: data!.campaign.hostName,
							coverImage: data!.campaign.coverImage,
							raisedCents: data!.raisedCents,
							goalCents: data!.goalCents,
							deadline: '',
							link: absoluteUrl(page.url.pathname, window.location.origin),
							kicker: `${data!.displayName} is fundraising for`
						})}
					/>
				{/if}
			</div>

			<aside class="card where">
				<img src={data.campaign.coverImage} alt={data.campaign.coverAlt} />
				<div class="where-body">
					<p class="eyebrow">Where the money goes</p>
					<p>
						Straight to <strong>{data.campaign.hostName}</strong>’s own bank account for “{data
							.campaign.title}”. Neither {firstName} nor ChipIn ever holds it.
					</p>
					<p class="host">
						<Avatar
							name={data.campaign.hostName}
							src={data.campaign.hostAvatar}
							kind={data.campaign.hostKind}
							verified={data.campaign.hostVerified}
							size={32}
							surface="var(--surface)"
						/>
						<span>{data.campaign.hostName}</span>
						{#if data.campaign.hostVerified}
							<VerifiedBadge
								size="sm"
								kind={data.campaign.hostVerifiedKind}
								bankMatched={data.campaign.hostBankMatched}
							/>
						{/if}
					</p>
					<a href={resolve('/c/[slug]', { slug: data.campaign.slug })}>See the whole campaign</a>
				</div>
			</aside>
		</div>
	{/if}
</main>

<SiteFooter />

<style>
	.page {
		max-width: 1040px;
		padding-block: var(--space-6) var(--space-9);
	}

	.muted {
		color: var(--ink-60);
	}

	.hidden-note {
		padding: var(--space-3) var(--space-4);
		border-radius: var(--radius-md);
		color: var(--status-dispute);
		background: var(--dispute-tint);
		font-weight: 600;
	}

	.hero {
		max-width: 46rem;
	}

	.who {
		display: grid;
		justify-items: start;
		gap: var(--space-2);
	}

	.kicker {
		margin: var(--space-2) 0 0;
		color: var(--ink-60);
		font-size: var(--text-sm);
		font-weight: 600;
	}

	.cause {
		color: var(--aqua-deep);
		font-weight: 700;
	}

	.cause:hover {
		color: var(--ink);
		text-decoration-color: var(--gold);
	}

	h1 {
		margin: var(--space-4) 0 var(--space-3);
	}

	.story {
		color: #24403e;
		font-size: var(--text-md);
		line-height: 1.65;
		white-space: pre-line;
	}

	.grid {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-5);
		margin-top: var(--space-6);
	}

	.money,
	.where {
		display: grid;
		gap: var(--space-3);
		min-width: 0;
		border-radius: var(--radius-lg);
	}

	.money {
		padding: var(--space-5);
	}

	.amount-row {
		display: flex;
		align-items: end;
		justify-content: space-between;
		gap: var(--space-3);
	}

	.amount {
		margin: 0;
		font-family: var(--font-display);
		font-size: var(--text-3xl);
		font-weight: 700;
		line-height: 1;
	}

	.pct {
		margin: 0;
		color: var(--aqua-deep);
		font-family: var(--font-display);
		font-size: var(--text-xl);
		font-weight: 700;
	}

	.sub {
		margin: var(--space-1) 0 0;
		color: var(--ink-60);
		font-size: var(--text-sm);
	}

	.closed {
		margin: 0;
		font-weight: 600;
	}

	.where {
		padding: 0;
		overflow: hidden;
	}

	.where img {
		width: 100%;
		height: 180px;
		object-fit: cover;
	}

	.where-body {
		display: grid;
		gap: var(--space-3);
		padding: 0 var(--space-5) var(--space-5);
	}

	.where-body p {
		margin: 0;
	}

	.eyebrow {
		margin: 0;
	}

	.host {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2);
		font-weight: 600;
	}

	.missing {
		padding: var(--space-8) 0;
	}

	@media (min-width: 900px) {
		.grid {
			grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr);
			align-items: start;
		}
	}
</style>
