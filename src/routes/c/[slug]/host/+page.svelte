<script lang="ts">
	import { browser } from '$app/environment';
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import AttestationRow from '$lib/components/AttestationRow.svelte';
	import SiteFooter from '$lib/components/SiteFooter.svelte';
	import SiteHeader from '$lib/components/SiteHeader.svelte';
	import ProgressCoinBar from '$lib/components/ProgressCoinBar.svelte';
	import SupportWall from '$lib/components/SupportWall.svelte';
	import UpdateFeed from '$lib/components/UpdateFeed.svelte';
	import HostSignIn from '$lib/components/HostSignIn.svelte';
	import ScreenshotChecks from '$lib/components/ScreenshotChecks.svelte';
	import CohostsCard from '$lib/components/CohostsCard.svelte';
	import TeamPagesCard from '$lib/components/TeamPagesCard.svelte';
	import WhatsAppToolkit from '$lib/components/WhatsAppToolkit.svelte';
	import {
		campaignAttestedCents,
		formatBsd,
		unmatchedCents,
		type HostAction
	} from '$lib/prototype/reports';
	import {
		dataMode,
		hostSignOut,
		loadHostCampaign,
		runHostAction,
		type CampaignView,
		type ReportView
	} from '$lib/data';

	const live = dataMode === 'live';

	let campaign = $state<CampaignView | null>(null);
	let reports = $state<ReportView[]>([]);
	let access = $state<'loading' | 'ok' | 'signed_out' | 'not_yours' | 'missing' | 'error'>(
		'loading'
	);

	const slug = $derived(page.params.slug ?? '');

	async function load(wanted: string) {
		try {
			const result = await loadHostCampaign(wanted);
			if (wanted !== slug) return;
			access = result.state;
			campaign = result.state === 'ok' ? result.campaign : null;
			reports = result.state === 'ok' ? result.reports : [];
		} catch {
			access = 'error';
		}
	}

	$effect(() => {
		if (!browser) return;
		access = 'loading';
		void load(slug);
	});

	async function signOut() {
		await hostSignOut();
		campaign = null;
		reports = [];
		access = 'signed_out';
	}

	const baselineReceivedCents = $derived(!live && campaign?.slug === 'rainbow' ? 524_000 : 0);

	/** Live: the server's attested total. Prototype: summed from this browser's reports. */
	const receivedCents = $derived(
		live ? (campaign?.attestedCents ?? 0) : baselineReceivedCents + campaignAttestedCents(reports)
	);
	const pendingCount = $derived(
		reports.filter((r) => r.status === 'submitted' || r.status === 'clarification_requested').length
	);

	/** Money a donor reported that the host has not accounted for either way. */
	const unaccountedCents = $derived(
		reports
			.filter((r) => r.status !== 'marked_not_found')
			.reduce((sum, r) => sum + unmatchedCents(r), 0)
	);

	async function handleAction(id: string, action: HostAction, key: string): Promise<string> {
		if (!campaign) return 'Campaign not found.';
		const result = await runHostAction(campaign, id, action, key);
		if (result.error) return result.error;
		if (result.reports) reports = result.reports;
		// Refresh the public total the server now holds (and the list, if the
		// post-save refresh failed).
		if (live) void load(campaign.slug);
		return '';
	}
</script>

<svelte:head>
	<title>Host dashboard | {campaign?.title ?? 'Campaign'}</title>
	<meta name="description" content="ChipIn host dashboard: review reported transfers." />
	<meta name="robots" content="noindex,nofollow" />
</svelte:head>

{#if !live}
	<div class="prototype-banner">
		<strong>Host prototype</strong>
		<span>Reports live in this browser on this device. Nothing is saved to a server.</span>
	</div>
{/if}

<SiteHeader
	links={campaign
		? [
				{ label: 'Campaign', href: resolve('/c/[slug]', { slug: campaign.slug }) },
				{ label: 'Chip-in flow', href: resolve('/c/[slug]/chip-in', { slug: campaign.slug }) }
			]
		: []}
	showStartAction={false}
/>

<main class="shell">
	{#if access === 'loading'}
		<p class="lede" role="status">Loading…</p>
	{:else if access === 'signed_out'}
		<HostSignIn onsignedin={() => load(slug)} />
	{:else if access === 'error'}
		<section class="empty">
			<p>Could not load your dashboard. Check your connection and reload.</p>
		</section>
	{:else if access === 'not_yours'}
		<section class="empty">
			<p>You are signed in, but this campaign is not on your account.</p>
			<button type="button" class="ghost" onclick={signOut}>Sign in with a different email</button>
		</section>
	{:else if !campaign}
		<section class="empty">
			{#if live}
				<p>Campaign not found.</p>
			{:else}
				<p>Campaign not found in this browser.</p>
				<a class="primary" href={resolve('/start')}>Start a campaign</a>
			{/if}
		</section>
	{:else}
		<div class="host-bar">
			<p class="eyebrow">Host dashboard</p>
			{#if live}
				<button type="button" class="text-button" onclick={signOut}>Sign out</button>
			{/if}
		</div>
		<h1>{campaign.title}</h1>
		<p class="lede">
			Mark what actually arrived in your bank. Only amounts you mark received count toward public
			progress. ChipIn cannot reverse an external transfer.
		</p>

		<section class="summary" aria-label="Progress summary">
			<div>
				<p class="amount-label">Marked received</p>
				<p class="amount">{formatBsd(receivedCents)}</p>
				<ProgressCoinBar received={receivedCents / 100} goal={campaign.goalCents / 100} />
			</div>
			<p class="pending">
				<strong>{pendingCount}</strong>
				<span>report{pendingCount === 1 ? '' : 's'} waiting on you</span>
			</p>
			{#if unaccountedCents > 0}
				<p class="pending money">
					<strong>{formatBsd(unaccountedCents)}</strong>
					<span>reported but not yet accounted for either way</span>
				</p>
			{/if}
		</section>

		{#if live && campaign.id && campaign.role === 'cohost'}
			<p class="role-note">
				You’re a co-host. You can confirm gifts, post updates and reply to notes.
			</p>
		{/if}

		<section aria-labelledby="inbox-heading">
			<h2 id="inbox-heading">Reported transfers</h2>
			{#if reports.length === 0}
				<div class="empty">
					{#if live}
						<p>No reports yet. Share your campaign link to get started.</p>
					{:else}
						<p>No reports in this browser yet.</p>
						<a class="primary" href={resolve('/c/[slug]/chip-in', { slug: campaign.slug })}
							>Run the chip-in prototype</a
						>
					{/if}
				</div>
			{:else}
				<div class="list">
					{#each reports as report (report.id)}
						<div class="report">
							{#if live}
								{#if report.donorName}
									<p class="donor">From {report.donorName}</p>
								{/if}
								<ScreenshotChecks {report} />
							{/if}
							<AttestationRow
								{report}
								{live}
								recipientBankId={report.recipientBankId ||
									campaign.receivingAccounts[0]?.bankId ||
									'other'}
								statusHref={report.statusToken
									? resolve('/c/[slug]/status/[token]', {
											slug: campaign.slug,
											token: report.statusToken
										})
									: ''}
								onattest={(action, key) => handleAction(report.id, action, key)}
							/>
						</div>
					{/each}
				</div>
			{/if}
		</section>

		<div class="tools">
			{#if live && campaign.id && (campaign.status === 'active' || campaign.status === 'goal_met')}
				<WhatsAppToolkit {campaign} />
			{/if}

			{#if live && campaign.id}
				<CohostsCard
					campaignId={campaign.id}
					campaignTitle={campaign.title}
					isOwner={campaign.role !== 'cohost'}
				/>
				<TeamPagesCard
					campaignId={campaign.id}
					campaignSlug={campaign.slug}
					campaignTitle={campaign.title}
					allowed={campaign.allowTeamPages === true}
					isOwner={campaign.role !== 'cohost'}
					onchange={(on) => {
						if (campaign) campaign = { ...campaign, allowTeamPages: on };
					}}
				/>
			{/if}
		</div>

		<UpdateFeed campaignSlug={campaign.slug} campaignId={live ? campaign.id : undefined} isHost />
		<SupportWall
			campaignSlug={campaign.slug}
			campaignId={live ? campaign.id : undefined}
			isHost
			hostName={campaign.hostName}
			hostAvatar={campaign.hostAvatar}
			hostKind={campaign.hostKind}
		/>
	{/if}
</main>

<SiteFooter />

<style>
	.host-bar {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: var(--space-3);
	}

	.text-button {
		padding: 0;
		border: 0;
		color: var(--aqua-deep);
		background: none;
		font: inherit;
		font-size: var(--text-sm);
		text-decoration: underline;
		text-underline-offset: 3px;
		cursor: pointer;
		transition: color var(--dur-fast) var(--ease);
	}

	.text-button:hover {
		color: var(--aqua-press);
	}

	.report {
		display: grid;
		gap: var(--space-2);
	}

	.donor {
		margin: 0;
		color: var(--ink-60);
		font-size: var(--text-sm);
		font-weight: 700;
	}

	.prototype-banner {
		display: flex;
		flex-wrap: wrap;
		min-height: 40px;
		align-items: center;
		justify-content: center;
		gap: var(--space-2);
		padding: var(--space-2) var(--space-4);
		background: var(--aqua-tint);
		font-size: var(--text-sm);
		text-align: center;
	}

	.prototype-banner strong {
		font-family: var(--font-display);
	}

	main {
		max-width: 800px;
		margin-inline: auto;
		padding-block: var(--space-7) var(--space-9);
	}

	h1 {
		margin: 0 0 var(--space-4);
	}

	.lede {
		max-width: 58ch;
		margin: 0 0 var(--space-6);
		color: var(--ink-60);
		font-size: var(--text-lg);
	}

	.tools {
		display: grid;
		gap: var(--space-5);
		margin-block: var(--space-7);
	}

	.tools:empty {
		display: none;
	}

	.role-note {
		margin: 0;
		padding: var(--space-3) var(--space-4);
		border-radius: var(--radius-md);
		color: var(--aqua-deep);
		background: var(--aqua-tint);
		font-size: var(--text-sm);
		font-weight: 600;
	}

	.summary {
		display: grid;
		gap: var(--space-5);
		margin-bottom: var(--space-8);
		padding: var(--space-6);
		border: 1px solid var(--line);
		border-radius: var(--radius-md);
		background: var(--surface);
	}

	.amount-label {
		margin: 0 0 var(--space-1);
		color: var(--ink-60);
		font-size: var(--text-sm);
		font-weight: 600;
	}

	.amount {
		margin: 0 0 var(--space-4);
		font-family: var(--font-display);
		font-size: var(--text-2xl);
		font-weight: 700;
	}

	.pending {
		display: flex;
		align-items: baseline;
		gap: var(--space-2);
		margin: 0;
		color: var(--ink-60);
		font-size: var(--text-sm);
	}

	.pending strong {
		color: var(--ink);
		font-family: var(--font-display);
		font-size: var(--text-xl);
	}

	/* A currency amount is several words wide; at display size it breaks mid-figure. */
	.pending.money strong {
		font-size: var(--text-lg);
		white-space: nowrap;
	}

	h2 {
		margin: 0 0 var(--space-4);
		font-size: var(--text-xl);
	}

	.list {
		display: grid;
		gap: var(--space-4);
	}

	.empty {
		padding: var(--space-6);
		border: 1px dashed var(--line);
		border-radius: var(--radius-md);
		text-align: center;
	}

	.empty p {
		margin: 0 0 var(--space-4);
		color: var(--ink-60);
	}
</style>
