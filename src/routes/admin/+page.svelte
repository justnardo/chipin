<script lang="ts">
	/**
	 * Pilot review queue. Every campaign is checked by a person before it goes
	 * public: the story, and above all the accounts strangers will send money to.
	 * A swapped account number is the classic takeover fraud, so a campaign whose
	 * accounts change is paused and lands back here too.
	 *
	 * Only admins see anything: the page asks the database, and the database's
	 * own rules decide (public.is_admin). Hiding the page is not the protection.
	 */
	import { browser } from '$app/environment';
	import { resolve } from '$app/paths';
	import BankMark from '$lib/components/BankMark.svelte';
	import Field from '$lib/components/Field.svelte';
	import HostSignIn from '$lib/components/HostSignIn.svelte';
	import SiteFooter from '$lib/components/SiteFooter.svelte';
	import SiteHeader from '$lib/components/SiteHeader.svelte';
	import StatusChip from '$lib/components/StatusChip.svelte';
	import { UNKNOWN_CHANNEL, getBank } from '$lib/prototype/banks';
	import { CAMPAIGN_ISLANDS, formatGoal } from '$lib/prototype/campaigns';
	import {
		dataMode,
		hostUser,
		isAdmin,
		loadReviewQueue,
		reviewCampaign,
		type CampaignView
	} from '$lib/data';

	const live = dataMode === 'live';

	let view = $state<'loading' | 'signed_out' | 'not_admin' | 'ready' | 'error'>('loading');
	let queue = $state<CampaignView[]>([]);
	/** Per-campaign reject reason and messages, keyed by campaign id. */
	let reasons = $state<Record<string, string>>({});
	let messages = $state<Record<string, string>>({});
	let busy = $state<string | null>(null);

	async function load() {
		try {
			const user = await hostUser();
			if (!user) {
				view = 'signed_out';
				return;
			}
			if (!(await isAdmin())) {
				view = 'not_admin';
				return;
			}
			queue = await loadReviewQueue();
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
		const error = await reviewCampaign(c.id, to, reason);
		busy = null;
		if (error) {
			messages = { ...messages, [c.id]: error };
			return;
		}
		queue = queue.filter((q) => q.id !== c.id);
	}
</script>

<svelte:head>
	<title>Review queue | ChipIn</title>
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
			<h1>Review queue</h1>
			<p>This page is for ChipIn reviewers.</p>
			<a class="ghost" href={resolve('/host')}>Your campaigns</a>
		</section>
	{:else if view === 'error'}
		<section class="card">
			<p>Could not load the queue. Check your connection and reload.</p>
		</section>
	{:else}
		<div>
			<p class="eyebrow">Reviewers</p>
			<h1>Review queue</h1>
			<p class="lede">
				Check the story and that every account name matches the host before approving. Approval
				makes the campaign public and opens it to transfers.
			</p>
		</div>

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
						label={c.status === 'paused' ? 'Paused: accounts changed' : 'Waiting for review'}
						tone={c.status === 'paused' ? 'paused' : 'pending'}
					/>
				</div>
				<p class="meta">
					Host: <strong>{c.hostName}</strong> · {c.category} · {CAMPAIGN_ISLANDS[
						c.island ?? 'other'
					]}
					· {c.location || 'No location'} · Goal {formatGoal(c.goalCents)}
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
</style>
