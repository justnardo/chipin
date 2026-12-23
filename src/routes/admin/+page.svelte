<script lang="ts">
	import { categoryLabel } from '#lib/categories.ts';
	/**
	 * Pilot review queue. Every campaign is checked by a person before it goes
	 * public: the story, and above all the accounts strangers will send money to.
	 * A swapped account number is the classic takeover fraud, so a campaign whose
	 * accounts change is paused and lands back here too.
	 *
	 * Only admins see anything: the page asks the database, and the database's
	 * own rules decide (public.is_admin). Hiding the page is not the protection.
	 */
	import { browser } from '$app/env';
	import { resolve } from '$app/paths';
	import AdminPlatformAnalytics from '#lib/components/AdminPlatformAnalytics.svelte';
	import BankMark from '#lib/components/BankMark.svelte';
	import Field from '#lib/components/Field.svelte';
	import HostSignIn from '#lib/components/HostSignIn.svelte';
	import ReviewerMfa from '#lib/components/ReviewerMfa.svelte';
	import {
		fetchAdminPlatformOverview,
		fetchAdminPlatformTrends,
		type AdminPlatformOverview,
		type AdminPlatformTrends
	} from '#lib/backend/adminAnalytics.ts';
	import { reviewerMfaState } from '#lib/backend/mfa.ts';
	import { supabase } from '#lib/backend/client.ts';
	import SiteFooter from '#lib/components/SiteFooter.svelte';
	import SiteHeader from '#lib/components/SiteHeader.svelte';
	import StatusChip from '#lib/components/StatusChip.svelte';
	import { UNKNOWN_CHANNEL, getBank } from '#lib/prototype/banks.ts';
	import { CAMPAIGN_ISLANDS, formatGoal } from '#lib/prototype/campaigns.ts';
	import {
		ID_TYPES,
		dataMode,
		decideVerification,
		hostUser,
		isAdmin,
		isStaff,
		loadCampaignReports,
		loadReviewQueue,
		loadVerificationQueue,
		reviewCampaign,
		setCampaignBankMatch,
		settleCampaignReports,
		verificationPhoto,
		type CampaignReportRow,
		type CampaignView,
		type VerificationReviewRow
	} from '#lib/data/index.ts';

	const live = dataMode === 'live';

	let view = $state<'loading' | 'signed_out' | 'not_admin' | 'mfa' | 'ready' | 'error'>('loading');
	let queue = $state<CampaignView[]>([]);
	/** Per-campaign reject reason and messages, keyed by campaign id. */
	let reasons = $state<Record<string, string>>({});
	let messages = $state<Record<string, string>>({});
	let campaignBankMatched = $state<Record<string, boolean>>({});
	let busy = $state<string | null>(null);

	type Tab = 'overview' | 'campaigns' | 'reports' | 'ids';
	let tab = $state<Tab>('overview');
	let overview = $state<AdminPlatformOverview | null>(null);
	let overviewLoading = $state(false);
	let overviewError = $state('');
	let trends = $state<AdminPlatformTrends | null>(null);
	let trendsError = $state('');
	let range = $state(30);
	let reports = $state<CampaignReportRow[]>([]);
	let checks = $state<VerificationReviewRow[]>([]);
	/** Short-lived photo links, fetched only when a reviewer opens a check. */
	let photos = $state<
		Record<string, { id: string | null; selfie: string | null; orgDoc: string | null }>
	>({});
	let notes = $state<Record<string, string>>({});
	let bankMatched = $state<Record<string, boolean>>({});

	function syncCampaignBankMatches(rows: CampaignView[]) {
		campaignBankMatched = Object.fromEntries(
			rows.filter((r) => r.id).map((r) => [r.id!, Boolean(r.hostBankMatched)])
		);
	}

	/** Open reports grouped by campaign, most-reported first. */
	const reportGroups = $derived.by(() => {
		const groups: { first: CampaignReportRow; items: CampaignReportRow[] }[] = [];
		for (const r of reports) {
			const g = groups.find((x) => x.first.campaignId === r.campaignId);
			if (g) g.items.push(r);
			else groups.push({ first: r, items: [r] });
		}
		return groups.sort((a, b) => b.items.length - a.items.length);
	});

	const idLabel = (value: string) => ID_TYPES.find((t) => t.value === value)?.label ?? value;
	const when = (iso: string | null) =>
		iso
			? new Date(iso).toLocaleString('en-BS', {
					day: 'numeric',
					month: 'short',
					hour: 'numeric',
					minute: '2-digit'
				})
			: '';

	async function loadSafety() {
		const [r, v] = await Promise.all([loadCampaignReports('open'), loadVerificationQueue()]);
		reports = r;
		checks = v;
	}

	async function showPhotos(c: VerificationReviewRow) {
		const [id, selfie, orgDoc] = await Promise.all([
			verificationPhoto(c.idPath),
			verificationPhoto(c.selfiePath),
			c.orgDocPath ? verificationPhoto(c.orgDocPath) : Promise.resolve(null)
		]);
		photos = { ...photos, [c.id]: { id, selfie, orgDoc } };
	}

	async function settle(
		g: { first: CampaignReportRow; items: CampaignReportRow[] },
		outcome: 'reinstate' | 'keep_paused' | 'take_down'
	) {
		const id = g.first.campaignId;
		const note = (notes[id] ?? '').trim();
		if (note.length < 3) {
			messages = {
				...messages,
				[id]: 'Write a short note on what you found. It is kept on record.'
			};
			return;
		}
		busy = id;
		const error = await settleCampaignReports(id, g.first.campaignStatus, outcome, note);
		busy = null;
		if (error) {
			messages = { ...messages, [id]: error };
			return;
		}
		reports = reports.filter((r) => r.campaignId !== id);
		queue = await loadReviewQueue();
		syncCampaignBankMatches(queue);
	}

	async function decideCheck(c: VerificationReviewRow, decision: 'approve' | 'reject') {
		const note = (notes[c.id] ?? '').trim();
		if (decision === 'reject' && note.length < 5) {
			messages = {
				...messages,
				[c.id]: 'Say why, so the host knows what to fix. They will see it.'
			};
			return;
		}
		busy = c.id;
		const confirmBankMatch = Boolean(bankMatched[c.id]) && c.receivingAccountIds.length > 0;
		const error = await decideVerification(
			c.id,
			decision,
			note,
			confirmBankMatch,
			c.receivingAccountIds
		);
		busy = null;
		if (error) {
			messages = { ...messages, [c.id]: error };
			return;
		}
		checks = checks.filter((x) => x.id !== c.id);
	}

	async function loadOverview() {
		overviewLoading = true;
		const db = supabase();
		const [res, tr] = await Promise.all([
			fetchAdminPlatformOverview(db),
			fetchAdminPlatformTrends(db, range)
		]);
		overview = res.data;
		overviewError = res.error;
		trends = tr.data;
		trendsError = tr.error;
		overviewLoading = false;
	}

	function changeRange(days: number) {
		if (days === range) return;
		range = days;
		void loadOverview();
	}

	async function load() {
		try {
			const user = await hostUser();
			if (!user) {
				view = 'signed_out';
				return;
			}
			if (!(await isStaff())) {
				view = 'not_admin';
				return;
			}
			if ((await reviewerMfaState(supabase())) !== 'ready') {
				view = 'mfa';
				return;
			}
			if (!(await isAdmin())) {
				view = 'not_admin';
				return;
			}
			queue = await loadReviewQueue();
			syncCampaignBankMatches(queue);
			await Promise.all([loadSafety(), loadOverview()]);
			view = 'ready';
		} catch {
			view = 'error';
		}
	}

	$effect(() => {
		if (!browser) return;
		if (!live) {
			view = 'not_admin';
			return;
		}
		void load();
	});

	async function decide(c: CampaignView, to: 'active' | 'rejected') {
		if (!c.id || busy) return;
		const reason =
			to === 'active'
				? c.status === 'paused'
					? 'Updated accounts checked; reactivated'
					: 'Pilot review passed'
				: (reasons[c.id] ?? '').trim();
		if (to === 'rejected' && reason.length < 3) {
			messages = { ...messages, [c.id]: 'Write the reason. The host will be told.' };
			return;
		}
		busy = c.id;
		if (to === 'active' && c.hostVerified && c.receivingAccounts.length > 0) {
			const wantMatched = Boolean(campaignBankMatched[c.id]);
			const accountIds = c.receivingAccounts
				.map((a) => a.id)
				.filter((id): id is string => Boolean(id));
			if (wantMatched || c.hostBankMatched) {
				const matchError = await setCampaignBankMatch(c.id, wantMatched, accountIds);
				if (matchError) {
					busy = null;
					messages = { ...messages, [c.id]: matchError };
					return;
				}
			}
		}
		const error = await reviewCampaign(c.id, to, reason);
		busy = null;
		if (error) {
			messages = { ...messages, [c.id]: error };
			return;
		}
		queue = queue.filter((q) => q.id !== c.id);
		void loadOverview();
	}
</script>

<svelte:head>
	<title>Admin dashboard | ChipIn</title>
	<meta name="robots" content="noindex,nofollow" />
</svelte:head>

<SiteHeader />

<main class="shell page">
	{#if view === 'loading'}
		<p class="lede" role="status">Loading…</p>
	{:else if view === 'signed_out'}
		<HostSignIn onsignedin={load} />
	{:else if view === 'not_admin'}
		<section class="card">
			<h1>Admin dashboard</h1>
			<p>This page is for ChipIn reviewers and super admins.</p>
			<a class="ghost" href={resolve('host')}>Your campaigns</a>
		</section>
	{:else if view === 'mfa'}
		<ReviewerMfa onready={load} />
	{:else if view === 'error'}
		<section class="card">
			<p>Could not load the admin dashboard. Check your connection and reload.</p>
		</section>
	{:else}
		<div>
			<p class="eyebrow">Super Admin</p>
			<h1>Admin &amp; review hub</h1>
		</div>

		<div class="tabs" role="tablist" aria-label="Admin sections">
			<button
				type="button"
				role="tab"
				aria-selected={tab === 'overview'}
				onclick={() => (tab = 'overview')}
			>
				Platform overview
			</button>
			<button
				type="button"
				role="tab"
				aria-selected={tab === 'campaigns'}
				onclick={() => (tab = 'campaigns')}
			>
				Campaigns <span class="count" class:hot={queue.length > 0}>{queue.length}</span>
			</button>
			<button
				type="button"
				role="tab"
				aria-selected={tab === 'reports'}
				onclick={() => (tab = 'reports')}
			>
				Reports <span class="count" class:hot={reportGroups.length > 0}>{reportGroups.length}</span>
			</button>

			<button type="button" role="tab" aria-selected={tab === 'ids'} onclick={() => (tab = 'ids')}>
				ID checks
				<span class="count" class:hot={checks.length > 0}>{checks.length}</span>
			</button>
		</div>

		<div class="tab-body" class:wide={tab === 'overview'}>
			{#if tab === 'overview'}
				<AdminPlatformAnalytics
					{overview}
					{trends}
					{range}
					loading={overviewLoading}
					error={overviewError}
					{trendsError}
					onrefresh={loadOverview}
					onrange={changeRange}
				/>
			{:else if tab === 'reports'}
				<p class="lede">
					Campaigns people have reported. Three reports from different people in a week pause a
					campaign automatically. Every decision here is kept in the safety log.
				</p>
				{#if reportGroups.length === 0}
					<section class="card"><p class="none">No open reports.</p></section>
				{/if}
				{#each reportGroups as g (g.first.campaignId)}
					<article class="card item">
						<div class="item-head">
							<h2>{g.first.campaignTitle}</h2>
							<StatusChip
								label={g.first.campaignStatus === 'paused'
									? `Paused · ${g.items.length} report${g.items.length === 1 ? '' : 's'}`
									: `${g.items.length} report${g.items.length === 1 ? '' : 's'}`}
								tone={g.first.campaignStatus === 'paused' ? 'paused' : 'disputed'}
							/>
						</div>
						<p class="meta">
							Host: <strong>{g.first.hostName}</strong> ·
							<a href={resolve('/c/[slug]', { slug: g.first.campaignSlug })}>Open campaign</a>
						</p>
						<ul class="reports">
							{#each g.items as r (r.id)}
								<li>
									<strong>{r.reasonLabel}</strong>
									<span class="when">{when(r.createdAt)}</span>
									{#if r.details}<p>“{r.details}”</p>{/if}
									{#if r.contact}<span class="contact">Reporter contact: {r.contact}</span>{/if}
								</li>
							{/each}
						</ul>
						<Field label="What you found" hint="Kept in the safety log. Not shown to the host.">
							<input type="text" maxlength="500" bind:value={notes[g.first.campaignId]} />
						</Field>
						{#if messages[g.first.campaignId]}
							<p class="error" role="alert">{messages[g.first.campaignId]}</p>
						{/if}
						<div class="actions">
							<button
								type="button"
								class="primary"
								disabled={busy !== null}
								onclick={() => settle(g, 'reinstate')}
							>
								{g.first.campaignStatus === 'paused' ? 'Dismiss and reactivate' : 'Dismiss reports'}
							</button>
							{#if g.first.campaignStatus === 'active' || g.first.campaignStatus === 'paused'}
								<button
									type="button"
									class="ghost"
									disabled={busy !== null}
									onclick={() => settle(g, 'keep_paused')}
								>
									{g.first.campaignStatus === 'paused' ? 'Keep paused' : 'Pause it'}
								</button>
								<button
									type="button"
									class="danger"
									disabled={busy !== null}
									onclick={() => settle(g, 'take_down')}
								>
									Take it down
								</button>
							{/if}
						</div>
					</article>
				{/each}
			{:else if tab === 'ids'}
				<p class="lede">
					Check that the face in the selfie matches the ID, the ID (and organisation proof, if any)
					looks genuine, and whether the legal/organisation name matches their receiving bank
					account. Documents are deleted within minutes of your decision.
				</p>
				{#if checks.length === 0}
					<section class="card"><p class="none">No ID checks waiting.</p></section>
				{/if}
				{#each checks as c (c.id)}
					<article class="card item">
						<div class="item-head">
							<h2>
								{c.hostName}
								{#if c.verificationKind === 'organisation' && c.orgName}
									· {c.orgName}
								{/if}
							</h2>
							<StatusChip
								label={c.status === 'flagged' ? 'Flagged by your agent' : 'Waiting for review'}
								tone={c.status === 'flagged' ? 'disputed' : 'pending'}
							/>
						</div>
						<p class="meta">
							{c.verificationKind === 'organisation' ? 'Organisation check' : 'Individual host'} ·
							{idLabel(c.idType)} · {c.hostEmail}{c.hostPhone ? ` · ${c.hostPhone}` : ''} · sent {when(
								c.submittedAt
							)}
							· {c.liveCampaigns} live campaign{c.liveCampaigns === 1 ? '' : 's'}
						</p>
						{#if c.receivingAccountNames.length > 0}
							<p class="meta">
								<strong>Receiving bank account names:</strong>
								{c.receivingAccountNames.join(', ')}
							</p>
						{/if}
						{#if c.agentNote}
							<p class="agent-note"><strong>Agent’s note:</strong> {c.agentNote}</p>
						{/if}
						{#if photos[c.id]}
							<div class="photos">
								{#each [['ID', photos[c.id].id], ['Selfie', photos[c.id].selfie], ...(c.orgDocPath ? [['Organisation document', photos[c.id].orgDoc] as const] : [])] as [label, url] (label)}
									<figure>
										{#if url}
											<img src={url} alt="{label} uploaded by {c.hostName}" />
										{:else}
											<p class="none">Could not load. Reload the page.</p>
										{/if}
										<figcaption>{label}</figcaption>
									</figure>
								{/each}
							</div>
						{:else}
							<button type="button" class="ghost" onclick={() => showPhotos(c)}>Show photos</button>
						{/if}
						{#if c.receivingAccountIds.length > 0}
							<label class="bank-match-check">
								<input type="checkbox" bind:checked={bankMatched[c.id]} />
								<span>Receiving bank account name matches this verified ID / organisation</span>
							</label>
						{:else}
							<p class="meta">
								No receiving bank accounts on file yet — bank-name match can be confirmed when their
								campaign is reviewed.
							</p>
						{/if}
						<Field label="Note" hint="Required to decline. The host sees it.">
							<input type="text" maxlength="500" bind:value={notes[c.id]} />
						</Field>
						{#if messages[c.id]}
							<p class="error" role="alert">{messages[c.id]}</p>
						{/if}
						<div class="actions">
							<button
								type="button"
								class="primary"
								disabled={busy !== null}
								onclick={() => decideCheck(c, 'approve')}
							>
								{c.verificationKind === 'organisation'
									? 'Approve: verified organisation'
									: 'Approve: verified host'}
							</button>
							<button
								type="button"
								class="ghost"
								disabled={busy !== null}
								onclick={() => decideCheck(c, 'reject')}
							>
								Decline
							</button>
						</div>
					</article>
				{/each}
			{:else}
				<p class="lede">
					Check the story and that every account name matches the host before approving. Approval
					makes the campaign public and opens it to transfers.
				</p>

				{#if queue.length === 0}
					<section class="card">
						<p class="none">Nothing waiting. New and paused campaigns show up here.</p>
					</section>
				{/if}

				{#each queue as c (c.id)}
					<article class="card item">
						<div class="item-head">
							<h2>{c.title}</h2>
							<StatusChip
								label={c.status === 'paused' ? 'Paused' : 'Waiting for review'}
								tone={c.status === 'paused' ? 'paused' : 'pending'}
							/>
						</div>
						<p class="meta">
							Host: <strong>{c.hostName}</strong> · {categoryLabel(c.category)} · {CAMPAIGN_ISLANDS[
								c.island ?? 'other'
							]}
							· {c.location || 'No location'} · Goal {formatGoal(c.goalCents)}
							{#if c.hostVerified}·
								<strong>
									{c.hostVerifiedKind === 'organisation'
										? 'Verified organisation'
										: 'Verified host'}
								</strong>{/if}
						</p>

						<details>
							<summary>Read the story</summary>
							<p class="story">{c.story}</p>
						</details>

						<section aria-label="Receiving accounts">
							<h3>Where donors will send money</h3>
							<ul class="accounts">
								{#each c.receivingAccounts as a (a.id)}
									<li>
										<BankMark bank={getBank(a.bankId) ?? UNKNOWN_CHANNEL} size="sm" />
										<div>
											<strong>{getBank(a.bankId)?.name ?? a.bankId}</strong>
											<span>Name on account: {a.accountName}</span>
											<span class="mono">
												{a.accountNumber || a.handle}
												{#if a.branch}· {a.branch}{/if}
											</span>
										</div>
									</li>
								{:else}
									<li class="warn">No active account. This campaign cannot be approved.</li>
								{/each}
							</ul>
						</section>

						{#if c.id && c.hostVerified && c.receivingAccounts.length > 0}
							<label class="bank-match-check">
								<input type="checkbox" bind:checked={campaignBankMatched[c.id]} />
								<span>
									Receiving bank account name matches this verified
									{c.hostVerifiedKind === 'organisation' ? 'organisation' : 'host'}
								</span>
							</label>
						{/if}

						{#if c.id}
							<Field label="Reason, if not approving" hint="The host is told this.">
								<input type="text" bind:value={reasons[c.id]} maxlength="300" />
							</Field>
						{/if}

						{#if c.id && messages[c.id]}
							<p class="error" role="alert">{messages[c.id]}</p>
						{/if}

						<div class="actions">
							<button
								type="button"
								class="primary"
								disabled={busy !== null || c.receivingAccounts.length === 0}
								onclick={() => decide(c, 'active')}
							>
								{c.status === 'paused' ? 'Reactivate' : 'Approve and publish'}
							</button>
							{#if c.status !== 'paused'}
								<button
									type="button"
									class="ghost"
									disabled={busy !== null}
									onclick={() => decide(c, 'rejected')}
								>
									Don't approve
								</button>
							{/if}
						</div>
					</article>
				{/each}
			{/if}
		</div>
	{/if}
</main>

<SiteFooter />

<style>
	.page {
		display: grid;
		max-width: 1160px;
		gap: var(--space-5);
		padding-block: var(--space-7) var(--space-9);
	}

	/* Review queues read best at a measure; the dashboard uses the full width. */
	.tab-body {
		display: grid;
		gap: var(--space-5);
		width: 100%;
		max-width: 860px;
		min-width: 0;
	}

	.tab-body.wide {
		max-width: none;
	}

	h1 {
		margin: 0;
	}

	.item {
		display: grid;
		gap: var(--space-4);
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

	h3 {
		margin: 0 0 var(--space-2);
		font-size: var(--text-md);
	}

	.meta,
	.none {
		margin: 0;
		color: var(--ink-60);
	}

	.story {
		white-space: pre-line;
	}

	.accounts {
		display: grid;
		gap: var(--space-3);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.accounts li {
		display: flex;
		align-items: start;
		gap: var(--space-3);
	}

	.accounts li > div {
		display: grid;
		gap: 2px;
	}

	.accounts span {
		color: var(--ink-60);
		font-size: var(--text-sm);
	}

	.mono {
		font-family: var(--font-mono);
	}

	.warn,
	.error {
		margin: 0;
		color: var(--status-dispute);
	}

	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-3);
	}

	.tabs {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
		padding: var(--space-1);
		border: 1px solid var(--line);
		border-radius: var(--radius-full);
		background: var(--surface);
		justify-self: start;
	}

	.tabs button {
		display: inline-flex;
		min-height: var(--control-md);
		align-items: center;
		gap: var(--space-2);
		padding: 0 var(--space-4);
		border: 0;
		border-radius: var(--radius-full);
		background: none;
		color: var(--ink);
		font: inherit;
		font-weight: 600;
		cursor: pointer;
		transition: background var(--dur-fast) var(--ease);
	}

	.tabs button:hover:not([aria-selected='true']) {
		background: var(--aqua-tint);
		color: var(--aqua-deep);
	}

	.tabs button[aria-selected='true'] {
		background: var(--ink);
		color: var(--paper);
	}

	.tabs button:focus-visible {
		outline: none;
		box-shadow: var(--ring);
	}

	.count {
		min-width: 22px;
		padding: 1px 7px;
		border-radius: var(--radius-full);
		background: var(--paper-2);
		color: var(--ink);
		font-size: var(--text-xs);
		text-align: center;
	}

	.count.hot {
		background: var(--gold);
	}

	@media (max-width: 640px) {
		.page {
			gap: var(--space-4);
			padding-block: var(--space-5) var(--space-8);
		}

		h1 {
			font-size: clamp(1.7rem, 8vw, 2.1rem);
		}

		/* Every section visible at once: a 2 × 2 grid instead of a clipped pill. */
		.tabs {
			display: grid;
			grid-template-columns: 1fr 1fr;
			gap: 4px;
			justify-self: stretch;
			border-radius: var(--radius-md);
		}

		.tabs button {
			justify-content: center;
			min-height: 44px;
			padding: 0 var(--space-2);
			border-radius: var(--radius-sm);
			font-size: var(--text-sm);
			white-space: nowrap;
		}
	}

	.reports {
		display: grid;
		gap: var(--space-3);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.reports li {
		display: grid;
		gap: 2px;
		padding: var(--space-3) var(--space-4);
		border-left: 3px solid var(--status-dispute);
		border-radius: var(--radius-sm);
		background: var(--dispute-tint);
	}

	.reports p {
		margin: var(--space-1) 0 0;
		overflow-wrap: anywhere;
	}

	.when,
	.contact {
		color: var(--ink-60);
		font-size: var(--text-sm);
	}

	.agent-note {
		margin: 0;
		padding: var(--space-3) var(--space-4);
		border-left: 3px solid var(--gold-deep);
		border-radius: var(--radius-sm);
		background: var(--gold-tint);
	}

	.photos {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
		align-items: start;
		gap: var(--space-4);
	}

	.photos figure {
		display: grid;
		gap: var(--space-2);
		margin: 0;
	}

	.photos img {
		width: 100%;
		max-height: 360px;
		border: 1px solid var(--line);
		border-radius: var(--radius-md);
		background: var(--paper-2);
		object-fit: contain;
	}

	.photos figcaption {
		color: var(--ink-60);
		font-size: var(--text-sm);
		font-weight: 600;
	}

	.bank-match-check {
		display: flex;
		align-items: center;
		gap: 10px;
		padding: 10px 12px;
		border: 1px solid var(--line);
		border-radius: var(--radius-md);
		background: var(--paper);
		font-size: var(--text-sm);
		font-weight: 600;
		cursor: pointer;
	}

	.bank-match-check input {
		width: 18px;
		height: 18px;
		accent-color: var(--aqua-deep);
	}

	.danger {
		min-height: var(--control-md);
		padding: 0 var(--space-5);
		border: 1.5px solid var(--status-dispute);
		border-radius: var(--radius-full);
		background: var(--surface);
		color: var(--status-dispute);
		font: inherit;
		font-weight: 700;
		cursor: pointer;
		transition:
			background var(--dur-fast) var(--ease),
			color var(--dur-fast) var(--ease);
	}

	.danger:hover:not(:disabled) {
		background: var(--status-dispute);
		color: var(--surface);
	}

	.danger:focus-visible {
		outline: none;
		box-shadow: var(--ring);
	}

	.danger:disabled {
		opacity: 0.5;
		cursor: not-allowed;
	}
</style>
