<script lang="ts">
	/**
	 * Owner-only fundraiser management: edit details (title, story, category,
	 * island, location, host name, and goal while still a draft) plus pause,
	 * withdraw, close, or delete a local draft.
	 */
	import { CATEGORY_IDS, categoryLabel } from '#lib/categories.ts';
	import {
		changeHostCampaignStatus,
		dataMode,
		removePrototypeCampaign,
		saveHostCampaignDetails,
		type CampaignView,
		type HostStatusTarget
	} from '#lib/data/index.ts';
	import {
		CAMPAIGN_ISLANDS,
		campaignIsland,
		dollarsToGoalCents,
		toCurrencyUnits,
		type CampaignCategory,
		type CampaignIsland
	} from '#lib/prototype/campaigns.ts';

	let {
		campaign,
		editing = $bindable(false),
		onupdate,
		onstatuschange,
		ondelete
	}: {
		campaign: CampaignView;
		editing?: boolean;
		onupdate: (updated: CampaignView) => void;
		onstatuschange?: (status: string) => void;
		ondelete?: () => void;
	} = $props();

	const uid = $props.id();
	const live = dataMode === 'live';

	const islandEntries = Object.entries(CAMPAIGN_ISLANDS) as Array<[CampaignIsland, string]>;

	const isClosedOrWithdrawn = $derived(
		campaign.status === 'withdrawn' || campaign.status === 'closed'
	);
	const isBuiltinDemo = $derived(!live && campaign.source === 'builtin');
	const canEdit = $derived(!isBuiltinDemo && !isClosedOrWithdrawn);
	const canEditGoal = $derived(
		!live || campaign.status === 'draft' || campaign.status === 'rejected'
	);

	const canPause = $derived(live && Boolean(campaign.id) && campaign.status === 'active');
	const canWithdraw = $derived(
		live &&
			Boolean(campaign.id) &&
			['draft', 'submitted', 'under_review', 'active', 'paused'].includes(campaign.status ?? '')
	);
	const canClose = $derived(
		live &&
			Boolean(campaign.id) &&
			['goal_met', 'expired', 'withdrawn'].includes(campaign.status ?? '')
	);
	const canDeleteDraft = $derived(!live && campaign.source === 'session');

	let title = $state('');
	let category = $state<CampaignCategory>('Community');
	let island = $state<CampaignIsland>('np');
	let location = $state('');
	let hostDisplayName = $state('');
	let goalDollars = $state('');
	let story = $state('');

	let saving = $state(false);
	let saveError = $state('');
	let saveSuccess = $state('');

	let confirmAction = $state<HostStatusTarget | 'delete' | null>(null);
	let actionReason = $state('');
	let actionBusy = $state(false);
	let actionError = $state('');
	let actionSuccess = $state('');

	function syncFromCampaign() {
		title = campaign.title;
		category = campaign.category;
		island = campaignIsland(campaign);
		location = campaign.location;
		hostDisplayName = campaign.hostName;
		goalDollars =
			campaign.goalCents % 100 === 0
				? String(toCurrencyUnits(campaign.goalCents))
				: toCurrencyUnits(campaign.goalCents).toFixed(2);
		story = campaign.story;
		saveError = '';
	}

	let lastSlug = '';
	$effect(() => {
		if (campaign.slug !== lastSlug) {
			lastSlug = campaign.slug;
			syncFromCampaign();
			saveSuccess = '';
			confirmAction = null;
			actionReason = '';
			actionError = '';
			actionSuccess = '';
		}
	});

	function openEdit() {
		syncFromCampaign();
		saveSuccess = '';
		editing = true;
	}

	function cancelEdit() {
		syncFromCampaign();
		editing = false;
	}

	async function handleSave(event: SubmitEvent) {
		event.preventDefault();
		saveError = '';
		saveSuccess = '';

		if (title.trim().length < 5) {
			saveError = 'Give your fundraiser a title of at least 5 characters.';
			return;
		}
		if (hostDisplayName.trim().length < 2) {
			saveError = 'Add the organiser name supporters will recognise.';
			return;
		}
		if (story.trim().length < 20) {
			saveError = 'Write a short story (at least 20 characters) explaining what funds cover.';
			return;
		}

		let parsedGoal: number | undefined = undefined;
		if (canEditGoal) {
			const cents = dollarsToGoalCents(String(goalDollars ?? ''));
			if (cents === null) {
				saveError = 'Enter a goal of at least BSD $100.';
				return;
			}
			parsedGoal = cents;
		}

		saving = true;
		const res = await saveHostCampaignDetails(campaign, {
			title,
			story,
			category,
			island,
			location: location.trim() || CAMPAIGN_ISLANDS[island],
			hostDisplayName,
			...(parsedGoal !== undefined ? { goalCents: parsedGoal } : {})
		});
		saving = false;

		if (res.error || !res.campaign) {
			saveError = res.error || 'Could not save changes.';
			return;
		}

		onupdate(res.campaign);
		editing = false;
		saveSuccess = 'Fundraiser details updated.';
	}

	function startConfirm(target: HostStatusTarget | 'delete') {
		confirmAction = target;
		actionError = '';
		actionSuccess = '';
		if (target === 'paused') actionReason = 'Paused by host';
		else if (target === 'withdrawn') actionReason = 'Withdrawn by host';
		else if (target === 'closed') actionReason = 'Closed by host';
		else actionReason = '';
	}

	async function runConfirmedAction() {
		if (!confirmAction) return;
		actionError = '';
		actionSuccess = '';

		if (confirmAction === 'delete') {
			const ok = removePrototypeCampaign(campaign.slug);
			if (!ok) {
				actionError = 'Could not delete this draft.';
				return;
			}
			confirmAction = null;
			ondelete?.();
			return;
		}

		if (!campaign.id) return;
		const reason = actionReason.trim();
		if (reason.length < 3) {
			actionError = 'Add a short note (at least 3 characters) for your campaign log.';
			return;
		}

		actionBusy = true;
		const res = await changeHostCampaignStatus(campaign.id, confirmAction, reason);
		actionBusy = false;

		if (res.error) {
			actionError = res.error;
			return;
		}

		const nextStatus = res.status || confirmAction;
		confirmAction = null;
		actionReason = '';
		actionSuccess =
			nextStatus === 'paused'
				? 'Fundraiser paused. New contributions are temporarily off.'
				: nextStatus === 'withdrawn'
					? 'Fundraiser withdrawn and removed from Discover.'
					: 'Fundraiser closed.';
		onstatuschange?.(nextStatus);
	}
</script>

<section class="manage-card" id="manage-campaign" aria-labelledby={`${uid}-heading`}>
	<div class="card-head">
		<div>
			<p class="eyebrow">Campaign settings</p>
			<h2 id={`${uid}-heading`}>Edit or manage fundraiser</h2>
		</div>
		{#if canEdit && !editing}
			<button type="button" class="btn-outline" onclick={openEdit}>Edit details</button>
		{/if}
	</div>

	{#if saveSuccess}
		<p class="banner ok" role="status">{saveSuccess}</p>
	{/if}
	{#if actionSuccess}
		<p class="banner ok" role="status">{actionSuccess}</p>
	{/if}

	{#if isBuiltinDemo}
		<p class="muted-note">
			Rainbow Community Centre is the built-in sample fundraiser. Start your own draft from
			<strong>Start a ChipIn</strong> to test editing and deleting.
		</p>
	{:else if editing && canEdit}
		<form class="edit-form" onsubmit={handleSave}>
			<div class="field">
				<label for={`${uid}-title`}>Fundraiser title</label>
				<input id={`${uid}-title`} type="text" bind:value={title} maxlength="120" required />
			</div>

			<div class="row-2">
				<div class="field">
					<label for={`${uid}-category`}>Category</label>
					<select id={`${uid}-category`} bind:value={category}>
						{#each CATEGORY_IDS as cat (cat)}
							<option value={cat}>{categoryLabel(cat)}</option>
						{/each}
					</select>
				</div>

				<div class="field">
					<label for={`${uid}-island`}>Island</label>
					<select id={`${uid}-island`} bind:value={island}>
						{#each islandEntries as [code, label] (code)}
							<option value={code}>{label}</option>
						{/each}
					</select>
				</div>
			</div>

			<div class="row-2">
				<div class="field">
					<label for={`${uid}-location`}>Community / area</label>
					<input
						id={`${uid}-location`}
						type="text"
						bind:value={location}
						placeholder="e.g. Nassau, The Bahamas"
						maxlength="80"
					/>
				</div>

				<div class="field">
					<label for={`${uid}-host`}>Organiser name</label>
					<input
						id={`${uid}-host`}
						type="text"
						bind:value={hostDisplayName}
						maxlength="80"
						required
					/>
				</div>
			</div>

			<div class="field">
				<label for={`${uid}-goal`}>Goal (BSD $)</label>
				{#if canEditGoal}
					<input
						id={`${uid}-goal`}
						type="text"
						inputmode="decimal"
						bind:value={goalDollars}
						required
					/>
				{:else}
					<input id={`${uid}-goal`} type="text" value={`$${goalDollars}`} disabled />
					<span class="hint">Goal is locked once live to protect supporters.</span>
				{/if}
			</div>

			<div class="field">
				<label for={`${uid}-story`}>Story</label>
				<textarea id={`${uid}-story`} rows="5" bind:value={story} required></textarea>
			</div>

			{#if saveError}
				<p class="banner err" role="alert">{saveError}</p>
			{/if}

			<div class="form-actions">
				<button type="submit" class="btn-primary" disabled={saving}>
					{saving ? 'Saving…' : 'Save changes'}
				</button>
				<button type="button" class="btn-ghost" onclick={cancelEdit} disabled={saving}>
					Cancel
				</button>
			</div>
		</form>
	{:else if isClosedOrWithdrawn}
		<p class="muted-note">
			This fundraiser is {campaign.status}. Editing is locked, and existing donor status links stay
			available for your records.
		</p>
	{:else}
		<p class="muted-note">
			Update your title, story, category, island, or organiser name anytime. Receiving bank details
			are kept separate so changes always trigger a safety review.
		</p>
	{/if}

	{#if canPause || canWithdraw || canClose || canDeleteDraft}
		<div class="danger-zone">
			<div class="danger-copy">
				<h3>{canDeleteDraft ? 'Delete draft' : 'Fundraiser status'}</h3>
				<p>
					{#if canDeleteDraft}
						Remove this draft permanently from this browser.
					{:else}
						Pause new transfers temporarily, withdraw from Discover, or close a finished fundraiser.
						Existing donor transfer records stay preserved for accountability.
					{/if}
				</p>
			</div>

			{#if confirmAction}
				<div class="confirm-box" role="region" aria-label="Confirm status change">
					<p class="confirm-title">
						{#if confirmAction === 'delete'}
							Delete “{campaign.title}”? This cannot be undone.
						{:else if confirmAction === 'paused'}
							Pause “{campaign.title}”? Supporters won’t be able to submit new transfers while
							paused.
						{:else if confirmAction === 'withdrawn'}
							Withdraw “{campaign.title}”? It will be removed from Discover and stop accepting
							gifts.
						{:else}
							Close “{campaign.title}” permanently?
						{/if}
					</p>

					{#if confirmAction !== 'delete'}
						<div class="field">
							<label for={`${uid}-reason`}>Short reason (for your campaign log)</label>
							<input
								id={`${uid}-reason`}
								type="text"
								bind:value={actionReason}
								maxlength="200"
								placeholder="e.g. Goal covered offline"
							/>
						</div>
					{/if}

					{#if actionError}
						<p class="banner err" role="alert">{actionError}</p>
					{/if}

					<div class="form-actions">
						<button
							type="button"
							class="btn-danger"
							onclick={runConfirmedAction}
							disabled={actionBusy}
						>
							{#if actionBusy}
								Working…
							{:else if confirmAction === 'delete'}
								Yes, delete draft
							{:else if confirmAction === 'paused'}
								Confirm pause
							{:else if confirmAction === 'withdrawn'}
								Confirm withdraw
							{:else}
								Confirm close
							{/if}
						</button>
						<button
							type="button"
							class="btn-ghost"
							onclick={() => {
								confirmAction = null;
								actionError = '';
							}}
							disabled={actionBusy}
						>
							Keep fundraiser
						</button>
					</div>
				</div>
			{:else}
				<div class="status-buttons">
					{#if canPause}
						<button type="button" class="btn-outline" onclick={() => startConfirm('paused')}>
							Pause fundraiser
						</button>
					{/if}
					{#if canWithdraw}
						<button
							type="button"
							class="btn-danger-outline"
							onclick={() => startConfirm('withdrawn')}
						>
							Withdraw fundraiser
						</button>
					{/if}
					{#if canClose}
						<button type="button" class="btn-danger-outline" onclick={() => startConfirm('closed')}>
							Close fundraiser
						</button>
					{/if}
					{#if canDeleteDraft}
						<button type="button" class="btn-danger-outline" onclick={() => startConfirm('delete')}>
							Delete draft
						</button>
					{/if}
				</div>
			{/if}
		</div>
	{/if}
</section>

<style>
	.manage-card {
		display: grid;
		gap: var(--space-4);
		padding: clamp(18px, 3vw, 24px);
		border: 1px solid var(--line);
		border-radius: var(--radius-lg);
		background: var(--surface);
		box-shadow: var(--shadow-sm);
	}

	.card-head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3);
	}

	.eyebrow {
		margin: 0 0 2px;
		color: var(--aqua-deep);
		font-size: var(--text-xs);
		font-weight: 800;
		letter-spacing: 0.08em;
		text-transform: uppercase;
	}

	h2 {
		margin: 0;
		font-size: var(--text-lg);
	}

	h3 {
		margin: 0 0 4px;
		font-size: var(--text-base);
	}

	.muted-note {
		margin: 0;
		color: var(--ink-60);
		font-size: var(--text-sm);
		line-height: 1.5;
	}

	.banner {
		margin: 0;
		padding: 10px 14px;
		border-radius: var(--radius-md);
		font-size: var(--text-sm);
		font-weight: 600;
	}

	.banner.ok {
		background: var(--aqua-tint);
		color: var(--aqua-deep);
	}

	.banner.err {
		background: #fdecec;
		color: #9e2a2b;
	}

	.edit-form {
		display: grid;
		gap: var(--space-3);
	}

	.row-2 {
		display: grid;
		gap: var(--space-3);
	}

	@media (min-width: 600px) {
		.row-2 {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}

	.field {
		display: grid;
		gap: 5px;
	}

	.field label {
		color: var(--ink);
		font-size: var(--text-xs);
		font-weight: 700;
	}

	.field input,
	.field select,
	.field textarea {
		width: 100%;
		padding: 10px 12px;
		border: 1.5px solid var(--border-strong);
		border-radius: var(--radius-md);
		background: var(--paper);
		color: var(--ink);
		font: inherit;
		font-size: var(--text-sm);
	}

	.field input:disabled {
		opacity: 0.65;
		cursor: not-allowed;
	}

	.field textarea {
		resize: vertical;
		line-height: 1.5;
	}

	.hint {
		color: var(--ink-60);
		font-size: var(--text-xs);
	}

	.form-actions,
	.status-buttons {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 10px;
	}

	.btn-primary,
	.btn-outline,
	.btn-ghost,
	.btn-danger,
	.btn-danger-outline {
		display: inline-flex;
		min-height: 40px;
		align-items: center;
		justify-content: center;
		padding: 0 16px;
		border-radius: var(--radius-full);
		font: inherit;
		font-size: var(--text-sm);
		font-weight: 700;
		cursor: pointer;
		transition:
			background-color var(--dur-fast) var(--ease),
			border-color var(--dur-fast) var(--ease),
			color var(--dur-fast) var(--ease);
	}

	.btn-primary {
		border: 0;
		background: var(--aqua-deep);
		color: #fff;
	}

	.btn-primary:hover:not(:disabled) {
		background: var(--aqua-press);
	}

	.btn-outline {
		border: 1.5px solid var(--border-strong);
		background: var(--paper);
		color: var(--ink);
	}

	.btn-outline:hover:not(:disabled) {
		background: var(--paper-2);
	}

	.btn-ghost {
		border: 0;
		background: transparent;
		color: var(--ink-60);
	}

	.btn-ghost:hover:not(:disabled) {
		color: var(--ink);
	}

	.btn-danger {
		border: 0;
		background: #b42318;
		color: #fff;
	}

	.btn-danger:hover:not(:disabled) {
		background: #912018;
	}

	.btn-danger-outline {
		border: 1.5px solid #f0b4b4;
		background: #fff7f7;
		color: #9e2a2b;
	}

	.btn-danger-outline:hover:not(:disabled) {
		border-color: #b42318;
		background: #fdecec;
	}

	button:disabled {
		opacity: 0.6;
		cursor: not-allowed;
	}

	.danger-zone {
		display: grid;
		gap: var(--space-3);
		padding-top: var(--space-4);
		border-top: 1px solid var(--line);
	}

	.danger-copy p {
		margin: 0;
		color: var(--ink-60);
		font-size: var(--text-xs);
		line-height: 1.5;
	}

	.confirm-box {
		display: grid;
		gap: var(--space-3);
		padding: var(--space-4);
		border: 1px solid #f0b4b4;
		border-radius: var(--radius-md);
		background: #fff9f9;
	}

	.confirm-title {
		margin: 0;
		color: var(--ink);
		font-size: var(--text-sm);
		font-weight: 700;
	}
</style>
