<script lang="ts">
	/**
	 * Owner-only fundraiser management card with a polished Edit modal sheet
	 * and a dedicated "Are you sure?" confirmation dialog for delete, pause,
	 * withdraw, and close actions.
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
		formatGoal,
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

	let editDialog = $state<HTMLDialogElement | null>(null);
	let confirmDialog = $state<HTMLDialogElement | null>(null);

	let title = $state('');
	let category = $state<CampaignCategory>('Community');
	let island = $state<CampaignIsland>('np');
	let location = $state('');
	let hostDisplayName = $state('');
	let beneficiaryName = $state('');
	let beneficiaryRelation = $state('');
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

	function formatEditableGoal(cents: number): string {
		return cents % 100 === 0 ? String(toCurrencyUnits(cents)) : toCurrencyUnits(cents).toFixed(2);
	}

	function syncFromCampaign() {
		title = campaign.title;
		category = campaign.category;
		island = campaignIsland(campaign);
		location = campaign.location;
		hostDisplayName = campaign.hostName;
		beneficiaryName = campaign.beneficiaryName ?? '';
		beneficiaryRelation = campaign.beneficiaryRelation ?? '';
		goalDollars = formatEditableGoal(campaign.goalCents);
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

	// Keep native Edit <dialog> synced with bindable `editing` state (including header button triggers).
	$effect(() => {
		const el = editDialog;
		if (!el) return;
		if (editing && canEdit) {
			if (!el.open) {
				syncFromCampaign();
				el.showModal();
			}
		} else if (el.open) {
			el.close();
		}
	});

	// Keep native "Are you sure?" <dialog> synced with `confirmAction`.
	$effect(() => {
		const el = confirmDialog;
		if (!el) return;
		if (confirmAction) {
			if (!el.open) el.showModal();
		} else if (el.open) {
			el.close();
		}
	});

	function openEdit() {
		if (!canEdit) return;
		saveSuccess = '';
		syncFromCampaign();
		editing = true;
	}

	function closeEdit() {
		if (saving) return;
		editing = false;
	}

	function onEditBackdropClick(event: MouseEvent) {
		if (event.target === editDialog) closeEdit();
	}

	function closeConfirm() {
		if (actionBusy) return;
		confirmAction = null;
		actionError = '';
	}

	function onConfirmBackdropClick(event: MouseEvent) {
		if (event.target === confirmDialog) closeConfirm();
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

		const nextBenName = beneficiaryName.trim();
		const nextBenRel = beneficiaryRelation.trim();
		const prevBenName = (campaign.beneficiaryName ?? '').trim();
		const prevBenRel = (campaign.beneficiaryRelation ?? '').trim();

		saving = true;
		const res = await saveHostCampaignDetails(campaign, {
			title,
			story,
			category,
			island,
			location: location.trim() || CAMPAIGN_ISLANDS[island],
			hostDisplayName,
			...(nextBenName !== prevBenName ? { beneficiaryName: nextBenName } : {}),
			...(nextBenRel !== prevBenRel ? { beneficiaryRelation: nextBenRel } : {}),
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
			<h2 id={`${uid}-heading`}>Fundraiser details &amp; status</h2>
		</div>
		{#if canEdit}
			<button type="button" class="btn-edit" onclick={openEdit}>
				<svg viewBox="0 0 20 20" aria-hidden="true">
					<path
						d="M13.586 3.586a2 2 0 1 1 2.828 2.828l-9.193 9.193-3.535.707.707-3.535 9.193-9.193Z"
					></path>
				</svg>
				Edit fundraiser
			</button>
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
			Start your own fundraiser from <strong>Start a ChipIn</strong> to edit details or manage status
			here.
		</p>
	{:else}
		<dl class="summary-grid">
			<div class="summary-item wide">
				<dt>Title</dt>
				<dd>{campaign.title}</dd>
			</div>
			<div class="summary-item">
				<dt>Category</dt>
				<dd><span class="meta-chip">{categoryLabel(campaign.category)}</span></dd>
			</div>
			<div class="summary-item">
				<dt>Location</dt>
				<dd>{campaign.location || CAMPAIGN_ISLANDS[campaignIsland(campaign)]}</dd>
			</div>
			<div class="summary-item">
				<dt>Organiser</dt>
				<dd>{campaign.hostName}</dd>
			</div>
			<div class="summary-item">
				<dt>Goal</dt>
				<dd class="tabular">
					{formatGoal(campaign.goalCents)}
					{#if !canEditGoal}
						<span class="lock-pill">Locked live</span>
					{/if}
				</dd>
			</div>
		</dl>

		{#if isClosedOrWithdrawn}
			<p class="muted-note">
				This fundraiser is {campaign.status}. Editing is locked, and existing donor status links
				stay available for your records.
			</p>
		{/if}
	{/if}

	{#if canPause || canWithdraw || canClose || canDeleteDraft}
		<div class="danger-zone">
			<div class="danger-copy">
				<h3>{canDeleteDraft ? 'Delete fundraiser' : 'Manage status'}</h3>
				<p>
					{#if canDeleteDraft}
						Remove this fundraiser permanently from this browser.
					{:else}
						Pause new transfers temporarily, withdraw from Discover, or close a finished fundraiser.
						Existing donor transfer records stay preserved for accountability.
					{/if}
				</p>
			</div>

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
						Delete fundraiser
					</button>
				{/if}
			</div>
		</div>
	{/if}
</section>

<!-- Polished Edit Fundraiser Modal Sheet -->
<dialog
	bind:this={editDialog}
	class="edit-dialog"
	aria-labelledby={`${uid}-edit-title`}
	onclick={onEditBackdropClick}
	oncancel={(e) => {
		if (saving) {
			e.preventDefault();
			return;
		}
		editing = false;
	}}
>
	<form class="edit-sheet" onsubmit={handleSave}>
		<header class="sheet-head">
			<div>
				<p class="eyebrow">Edit fundraiser</p>
				<h2 id={`${uid}-edit-title`}>Update your campaign details</h2>
				<p class="sheet-sub">Changes appear on your public page as soon as you save.</p>
			</div>
			<button
				type="button"
				class="icon-close"
				aria-label="Close editor"
				onclick={closeEdit}
				disabled={saving}
			>
				<svg viewBox="0 0 24 24" aria-hidden="true">
					<path d="M6 6l12 12M18 6 6 18"></path>
				</svg>
			</button>
		</header>

		<div class="sheet-body">
			<fieldset class="group-box">
				<legend>Basics</legend>
				<div class="field">
					<div class="label-row">
						<label for={`${uid}-title`}>Fundraiser title</label>
						<span class="counter tabular">{title.trim().length}/120</span>
					</div>
					<input
						id={`${uid}-title`}
						type="text"
						bind:value={title}
						maxlength="120"
						placeholder="Give your fundraiser a clear, honest title"
						required
					/>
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

				<div class="field">
					<label for={`${uid}-location`}>Community or settlement</label>
					<input
						id={`${uid}-location`}
						type="text"
						bind:value={location}
						placeholder="e.g. Nassau, New Providence"
						maxlength="80"
					/>
				</div>
			</fieldset>

			<fieldset class="group-box">
				<legend>Organiser &amp; goal</legend>
				<div class="row-2">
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

					<div class="field">
						<label for={`${uid}-goal`}>Fundraising goal</label>
						{#if canEditGoal}
							<div class="money-input">
								<span class="money-prefix" aria-hidden="true">BSD $</span>
								<input
									id={`${uid}-goal`}
									type="text"
									inputmode="decimal"
									bind:value={goalDollars}
									required
								/>
							</div>
						{:else}
							<div class="money-input locked">
								<span class="money-prefix" aria-hidden="true">BSD $</span>
								<input id={`${uid}-goal`} type="text" value={goalDollars} disabled />
							</div>
							<span class="hint">Locked once live to protect supporters.</span>
						{/if}
					</div>
				</div>
			</fieldset>

			<fieldset class="group-box">
				<legend>Beneficiary (optional)</legend>
				<div class="field-grid">
					<div class="field">
						<label for={`${uid}-ben-name`}>Who are funds raised for?</label>
						<input
							id={`${uid}-ben-name`}
							type="text"
							bind:value={beneficiaryName}
							maxlength="120"
							placeholder="e.g. Mrs. Elaine Rolle or Fox Hill Youth Choir"
						/>
					</div>
					<div class="field">
						<label for={`${uid}-ben-rel`}>Relationship or role</label>
						<input
							id={`${uid}-ben-rel`}
							type="text"
							bind:value={beneficiaryRelation}
							maxlength="80"
							placeholder="e.g. Mother, Church building fund, Neighbour"
						/>
					</div>
				</div>
				<span class="hint">
					Shown on your public fundraiser card so supporters immediately know who receives the
					funds.
				</span>
			</fieldset>

			<fieldset class="group-box">
				<legend>Your story</legend>
				<div class="field">
					<div class="label-row">
						<label for={`${uid}-story`}>What will these funds cover?</label>
						<span class="counter tabular">{story.trim().length} chars</span>
					</div>
					<textarea
						id={`${uid}-story`}
						rows="6"
						bind:value={story}
						placeholder="Share who you're raising funds for, what the money covers, and how supporters can help."
						required></textarea>
				</div>
			</fieldset>

			{#if saveError}
				<p class="banner err" role="alert">{saveError}</p>
			{/if}
		</div>

		<footer class="sheet-foot">
			<button type="button" class="btn-outline" onclick={closeEdit} disabled={saving}>
				Cancel
			</button>
			<button type="submit" class="btn-primary" disabled={saving}>
				{saving ? 'Saving changes…' : 'Save changes'}
			</button>
		</footer>
	</form>
</dialog>

<!-- Dedicated "Are you sure?" Confirmation Modal -->
<dialog
	bind:this={confirmDialog}
	class="confirm-dialog"
	aria-labelledby={`${uid}-confirm-title`}
	onclick={onConfirmBackdropClick}
	oncancel={(e) => {
		if (actionBusy) {
			e.preventDefault();
			return;
		}
		closeConfirm();
	}}
>
	<div class="confirm-sheet">
		<div class="warn-icon" class:amber={confirmAction === 'paused'} aria-hidden="true">
			<svg viewBox="0 0 24 24">
				<path
					d="M12 9v4m0 4h.01M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z"
				></path>
			</svg>
		</div>

		<h2 id={`${uid}-confirm-title`}>
			{#if confirmAction === 'delete'}
				Are you sure you want to delete this fundraiser?
			{:else if confirmAction === 'paused'}
				Are you sure you want to pause this fundraiser?
			{:else if confirmAction === 'withdrawn'}
				Are you sure you want to withdraw this fundraiser?
			{:else}
				Are you sure you want to close this fundraiser?
			{/if}
		</h2>

		<p class="confirm-target">{campaign.title}</p>

		<p class="confirm-copy">
			{#if confirmAction === 'delete'}
				This permanently removes the fundraiser from this browser. You won’t be able to undo this
				action.
			{:else if confirmAction === 'paused'}
				Supporters won’t be able to submit new bank transfer reports while it’s paused. Existing
				confirmed gifts stay visible.
			{:else if confirmAction === 'withdrawn'}
				This removes your fundraiser from Discover and stops new contributions. Existing donor
				records remain intact for accountability.
			{:else}
				This marks your fundraiser permanently closed. Existing donor status links remain accessible
				for your records.
			{/if}
		</p>

		{#if confirmAction && confirmAction !== 'delete'}
			<div class="field confirm-reason">
				<label for={`${uid}-reason`}>Short reason (saved to your campaign log)</label>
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

		<div class="confirm-actions">
			<button type="button" class="btn-outline" onclick={closeConfirm} disabled={actionBusy}>
				Cancel
			</button>
			<button type="button" class="btn-danger" onclick={runConfirmedAction} disabled={actionBusy}>
				{#if actionBusy}
					Working…
				{:else if confirmAction === 'delete'}
					Yes, delete fundraiser
				{:else if confirmAction === 'paused'}
					Yes, pause fundraiser
				{:else if confirmAction === 'withdrawn'}
					Yes, withdraw fundraiser
				{:else}
					Yes, close fundraiser
				{/if}
			</button>
		</div>
	</div>
</dialog>

<style>
	.manage-card {
		display: grid;
		gap: var(--space-4);
		padding: clamp(18px, 3vw, 26px);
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
		letter-spacing: -0.015em;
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

	.summary-grid {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 12px 16px;
		margin: 0;
		padding: 16px 18px;
		border: 1px solid var(--line);
		border-radius: var(--radius-md);
		background: var(--paper);
	}

	@media (min-width: 720px) {
		.summary-grid {
			grid-template-columns: repeat(4, minmax(0, 1fr));
		}
	}

	.summary-item {
		display: grid;
		gap: 3px;
		align-content: start;
	}

	.summary-item.wide {
		grid-column: 1 / -1;
		padding-bottom: 10px;
		border-bottom: 1px solid var(--line);
	}

	.summary-item dt {
		color: var(--ink-60);
		font-size: 11px;
		font-weight: 700;
		letter-spacing: 0.04em;
		text-transform: uppercase;
	}

	.summary-item dd {
		margin: 0;
		color: var(--ink);
		font-size: var(--text-sm);
		font-weight: 600;
		line-height: 1.35;
	}

	.summary-item.wide dd {
		font-family: var(--font-display);
		font-size: var(--text-base);
		font-weight: 700;
	}

	.meta-chip {
		display: inline-flex;
		padding: 2px 9px;
		border-radius: var(--radius-full);
		background: var(--aqua-tint);
		color: var(--aqua-deep);
		font-size: var(--text-xs);
		font-weight: 700;
	}

	.lock-pill {
		display: inline-block;
		margin-left: 6px;
		padding: 1px 7px;
		border-radius: var(--radius-full);
		background: var(--paper-2);
		color: var(--ink-60);
		font-size: 11px;
		font-weight: 700;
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

	.danger-zone {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3);
		padding-top: var(--space-4);
		border-top: 1px solid var(--line);
	}

	.danger-copy {
		max-width: 52ch;
	}

	.danger-copy p {
		margin: 0;
		color: var(--ink-60);
		font-size: var(--text-xs);
		line-height: 1.5;
	}

	.status-buttons {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 10px;
	}

	/* ---- Buttons ---- */
	.btn-edit,
	.btn-primary,
	.btn-outline,
	.btn-danger,
	.btn-danger-outline {
		display: inline-flex;
		min-height: 42px;
		align-items: center;
		justify-content: center;
		gap: 7px;
		padding: 0 18px;
		border-radius: var(--radius-full);
		font: inherit;
		font-size: var(--text-sm);
		font-weight: 700;
		cursor: pointer;
		transition:
			background-color var(--dur-fast) var(--ease),
			border-color var(--dur-fast) var(--ease),
			color var(--dur-fast) var(--ease),
			transform var(--dur-fast) var(--ease);
	}

	.btn-edit {
		border: 1.5px solid rgb(4 118 110 / 28%);
		background: var(--aqua-tint);
		color: var(--aqua-deep);
	}

	.btn-edit:hover {
		border-color: var(--aqua-deep);
		background: var(--aqua-deep);
		color: #fff;
	}

	.btn-edit svg {
		width: 15px;
		height: 15px;
		fill: none;
		stroke: currentColor;
		stroke-width: 1.8;
		stroke-linecap: round;
		stroke-linejoin: round;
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
		background: var(--surface);
		color: var(--ink);
	}

	.btn-outline:hover:not(:disabled) {
		background: var(--paper-2);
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

	/* ---- Edit Modal Sheet ---- */
	.edit-dialog,
	.confirm-dialog {
		padding: 0;
		border: 0;
		color: var(--ink);
		background: transparent;
		overflow: visible;
	}

	.edit-dialog {
		width: min(640px, calc(100vw - 24px));
		max-width: none;
		max-height: min(88dvh, 820px);
		margin: auto;
	}

	.edit-dialog::backdrop,
	.confirm-dialog::backdrop {
		background: rgb(12 27 26 / 54%);
		backdrop-filter: blur(4px);
	}

	.edit-sheet {
		display: flex;
		flex-direction: column;
		max-height: min(88dvh, 820px);
		border: 1px solid var(--line);
		border-radius: 24px;
		background: var(--paper);
		box-shadow: 0 24px 70px rgb(12 27 26 / 32%);
		overflow: hidden;
	}

	.sheet-head {
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		gap: var(--space-3);
		padding: 20px 22px 16px;
		border-bottom: 1px solid var(--line);
		background: var(--surface);
	}

	.sheet-sub {
		margin: 4px 0 0;
		color: var(--ink-60);
		font-size: var(--text-xs);
	}

	.icon-close {
		display: grid;
		width: 36px;
		height: 36px;
		flex: none;
		place-items: center;
		padding: 0;
		border: 1px solid var(--line);
		border-radius: 50%;
		background: var(--paper);
		color: var(--ink);
		cursor: pointer;
	}

	.icon-close:hover:not(:disabled) {
		background: var(--paper-2);
	}

	.icon-close svg {
		width: 18px;
		height: 18px;
		fill: none;
		stroke: currentColor;
		stroke-width: 2;
		stroke-linecap: round;
	}

	.sheet-body {
		display: grid;
		gap: 14px;
		padding: 18px 22px;
		overflow-y: auto;
	}

	.group-box {
		display: grid;
		gap: 12px;
		margin: 0;
		padding: 16px;
		border: 1px solid var(--line);
		border-radius: 16px;
		background: var(--surface);
	}

	.group-box legend {
		padding: 0 6px;
		color: var(--aqua-deep);
		font-size: 11px;
		font-weight: 800;
		letter-spacing: 0.08em;
		text-transform: uppercase;
	}

	.row-2 {
		display: grid;
		gap: 12px;
	}

	@media (min-width: 560px) {
		.row-2 {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}

	.field {
		display: grid;
		gap: 6px;
	}

	.label-row {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: 8px;
	}

	.field label {
		color: var(--ink);
		font-size: var(--text-xs);
		font-weight: 700;
	}

	.counter {
		color: var(--ink-60);
		font-size: 11px;
		font-weight: 600;
	}

	.field input,
	.field select,
	.field textarea {
		width: 100%;
		padding: 10px 12px;
		border: 1.5px solid var(--border-strong);
		border-radius: 12px;
		background: var(--paper);
		color: var(--ink);
		font: inherit;
		font-size: var(--text-sm);
		transition: border-color var(--dur-fast) var(--ease);
	}

	.field input:focus,
	.field select:focus,
	.field textarea:focus {
		outline: none;
		border-color: var(--aqua-deep);
		background: var(--surface);
	}

	.field textarea {
		resize: vertical;
		line-height: 1.55;
	}

	.money-input {
		display: flex;
		align-items: center;
		border: 1.5px solid var(--border-strong);
		border-radius: 12px;
		background: var(--paper);
		overflow: hidden;
		transition: border-color var(--dur-fast) var(--ease);
	}

	.money-input:focus-within {
		border-color: var(--aqua-deep);
		background: var(--surface);
	}

	.money-input.locked {
		opacity: 0.7;
	}

	.money-prefix {
		padding: 0 10px 0 12px;
		color: var(--ink-60);
		font-size: var(--text-xs);
		font-weight: 800;
		white-space: nowrap;
	}

	.money-input input {
		border: 0;
		border-radius: 0;
		padding-left: 0;
		background: transparent;
	}

	.money-input input:focus {
		background: transparent;
	}

	.hint {
		color: var(--ink-60);
		font-size: var(--text-xs);
	}

	.sheet-foot {
		display: flex;
		align-items: center;
		justify-content: flex-end;
		gap: 10px;
		padding: 14px 22px;
		border-top: 1px solid var(--line);
		background: var(--surface);
	}

	/* ---- "Are you sure?" Confirmation Modal ---- */
	.confirm-dialog {
		width: min(440px, calc(100vw - 24px));
		max-width: none;
		max-height: min(90dvh, 620px);
		margin: auto;
	}

	.confirm-sheet {
		display: grid;
		gap: 12px;
		max-height: min(90dvh, 620px);
		overflow-y: auto;
		padding: 24px 22px 22px;
		border: 1px solid var(--line);
		border-radius: 22px;
		background: var(--surface);
		box-shadow: 0 24px 70px rgb(12 27 26 / 34%);
		text-align: center;
	}

	.warn-icon {
		display: grid;
		width: 48px;
		height: 48px;
		margin: 0 auto 2px;
		place-items: center;
		border-radius: 50%;
		background: #fdecec;
		color: #b42318;
	}

	.warn-icon.amber {
		background: #fef3c7;
		color: #b45309;
	}

	.warn-icon svg {
		width: 24px;
		height: 24px;
		fill: none;
		stroke: currentColor;
		stroke-width: 2;
		stroke-linecap: round;
		stroke-linejoin: round;
	}

	.confirm-sheet h2 {
		font-size: 1.2rem;
		line-height: 1.25;
	}

	.confirm-target {
		margin: 0 auto;
		padding: 4px 12px;
		border-radius: var(--radius-full);
		background: var(--paper);
		border: 1px solid var(--line);
		color: var(--ink);
		font-size: var(--text-xs);
		font-weight: 700;
		max-width: 100%;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.confirm-copy {
		margin: 0;
		color: var(--ink-60);
		font-size: var(--text-sm);
		line-height: 1.5;
	}

	.confirm-reason {
		text-align: left;
		margin-top: 4px;
	}

	.confirm-actions {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 10px;
		margin-top: 6px;
	}

	@media (max-width: 420px) {
		.confirm-actions {
			grid-template-columns: 1fr;
		}
	}
</style>
