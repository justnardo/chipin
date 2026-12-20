<script lang="ts">
	import { browser } from '$app/env';
	import Field from '#lib/components/Field.svelte';
	import { loadUpdates, postUpdate } from '#lib/data/index.ts';
	import {
		formatUpdateDate,
		RAINBOW_UPDATE_SEED,
		type CampaignUpdate
	} from '#lib/prototype/updates.ts';

	let {
		campaignSlug,
		campaignId = undefined,
		isHost = false,
		oncountchange

		/** Live campaigns: read and post through the shared table. */
	}: {
		campaignSlug: string;
		campaignId?: string;
		isHost?: boolean;
		oncountchange?: (count: number) => void;
	} = $props();

	let posting = $state(false);

	let updates = $state<CampaignUpdate[]>([]);
	let title = $state('');
	let body = $state('');
	let error = $state('');
	let notice = $state('');
	let formOpen = $state(false);

	async function refresh() {
		let stored: CampaignUpdate[] = [];
		try {
			stored = await loadUpdates({ slug: campaignSlug, campaignId });
		} catch {
			stored = [];
		}
		if (campaignSlug === 'rainbow' && !campaignId) {
			const seeds = RAINBOW_UPDATE_SEED.filter((seed) => !stored.some((u) => u.id === seed.id));
			updates = [...stored, ...seeds];
			oncountchange?.(updates.length);
			return;
		}
		updates = stored;
		oncountchange?.(updates.length);
	}

	$effect(() => {
		if (!browser) return;
		void campaignSlug;
		void campaignId;
		void refresh();
	});

	async function submit(event: Event) {
		event.preventDefault();
		if (posting) return;
		if (title.trim().length < 4 || body.trim().length < 12) {
			error = 'Give the update a short title and a sentence or two.';
			return;
		}
		posting = true;
		error = await postUpdate({ slug: campaignSlug, campaignId }, title.trim(), body.trim());
		posting = false;
		if (error) return;
		title = '';
		body = '';
		formOpen = false;
		notice = 'Update posted to the campaign.';
		await refresh();
	}
</script>

<section class="updates" aria-labelledby="updates-heading">
	<div class="head">
		<div class="head-copy">
			<p class="eyebrow">Organiser updates</p>
			<h2 id="updates-heading">From the organiser</h2>
		</div>
		<div class="head-right">
			{#if updates.length > 0}
				<span class="count tabular">
					{updates.length}
					{updates.length === 1 ? 'update' : 'updates'}
				</span>
			{/if}
			{#if isHost && !formOpen}
				<button type="button" class="new-update" onclick={() => (formOpen = true)}>
					Post an update
				</button>
			{/if}
		</div>
	</div>

	{#if isHost && formOpen}
		<form class="compose" onsubmit={submit}>
			<Field label="Update title">
				<input type="text" bind:value={title} placeholder="Chairs arrived" required />
			</Field>
			<Field label="What happened?">
				<textarea bind:value={body} rows="4" required></textarea>
			</Field>
			{#if error}
				<p class="error" role="alert">{error}</p>
			{/if}
			<div class="compose-actions">
				<button type="submit" class="primary" disabled={posting}>
					{posting ? 'Posting…' : 'Post update'}
				</button>
				<button type="button" class="ghost" onclick={() => (formOpen = false)}>Cancel</button>
			</div>
		</form>
	{/if}

	{#if notice}
		<p class="notice" role="status">{notice}</p>
	{/if}

	{#if updates.length === 0}
		<div class="empty-card">
			<span class="empty-icon" aria-hidden="true">
				<svg viewBox="0 0 24 24">
					<path d="M5 12h14M12 5v14" />
				</svg>
			</span>
			<div>
				<strong>No updates posted yet</strong>
				<p>Progress notes and milestones from the organiser will appear here.</p>
			</div>
		</div>
	{:else}
		<ol class="timeline">
			{#each updates as update, i (update.id)}
				<li class="timeline-item" class:latest={i === 0}>
					<span class="rail" aria-hidden="true">
						<span class="dot"></span>
						{#if i < updates.length - 1}<span class="stem"></span>{/if}
					</span>
					<div class="entry">
						<div class="entry-head">
							<time class="update-date" datetime={update.createdAt}>
								{formatUpdateDate(update.createdAt)}
							</time>
							{#if i === 0}<span class="latest-tag">Latest</span>{/if}
						</div>
						<h3>{update.title}</h3>
						<p>{update.body}</p>
					</div>
				</li>
			{/each}
		</ol>
	{/if}
</section>

<style>
	.updates {
		display: grid;
		gap: var(--space-5);
		padding: clamp(22px, 3vw, 30px);
		border: 1px solid var(--line);
		border-radius: var(--radius-lg);
		background: var(--surface);
		box-shadow: var(--shadow-sm);
	}

	.head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 10px 16px;
	}

	.head-copy {
		display: grid;
		gap: 4px;
	}

	.eyebrow {
		margin: 0;
		color: var(--aqua-deep);
		font-size: var(--text-xs);
		font-weight: 800;
		letter-spacing: 0.08em;
		text-transform: uppercase;
	}

	h2 {
		margin: 0;
		font-size: clamp(1.3rem, 2.2vw, 1.55rem);
		letter-spacing: -0.02em;
	}

	.head-right {
		display: inline-flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 10px;
	}

	.count {
		padding: 5px 12px;
		border: 1px solid var(--line);
		border-radius: var(--radius-full);
		background: var(--paper);
		color: var(--ink);
		font-size: var(--text-xs);
		font-weight: 700;
	}

	.new-update,
	.primary {
		display: inline-flex;
		min-height: 40px;
		align-items: center;
		justify-content: center;
		padding: 0 18px;
		border: none;
		border-radius: var(--radius-full);
		background: var(--aqua-deep);
		color: #fff;
		font: inherit;
		font-size: var(--text-sm);
		font-weight: 700;
		cursor: pointer;
		transition: background-color var(--dur-fast) var(--ease);
	}

	.new-update:hover,
	.primary:hover:not(:disabled) {
		background: var(--aqua-press);
	}

	.ghost {
		display: inline-flex;
		min-height: 40px;
		align-items: center;
		justify-content: center;
		padding: 0 16px;
		border: 1px solid var(--border);
		border-radius: var(--radius-full);
		background: var(--surface);
		color: var(--ink);
		font: inherit;
		font-size: var(--text-sm);
		font-weight: 600;
		cursor: pointer;
	}

	.compose {
		display: grid;
		gap: var(--space-4);
		padding: 18px 20px;
		border: 1.5px solid var(--aqua);
		border-radius: var(--radius-md);
		background: var(--paper);
	}

	.compose-actions {
		display: flex;
		flex-wrap: wrap;
		gap: 10px;
	}

	.notice {
		margin: 0;
		padding: 10px 14px;
		border-radius: var(--radius-md);
		background: var(--received-tint);
		color: var(--status-received);
		font-size: var(--text-sm);
		font-weight: 600;
	}

	.error {
		margin: 0;
		color: var(--status-dispute);
		font-size: var(--text-sm);
		font-weight: 600;
	}

	.empty-card {
		display: flex;
		align-items: center;
		gap: 14px;
		padding: 16px 18px;
		border: 1px dashed var(--border);
		border-radius: var(--radius-md);
		background: var(--paper);
	}

	.empty-icon {
		display: grid;
		width: 38px;
		height: 38px;
		flex: none;
		place-items: center;
		border-radius: 50%;
		border: 1px solid var(--line);
		background: var(--surface);
		color: var(--aqua-deep);
	}

	.empty-icon svg {
		width: 16px;
		height: 16px;
		fill: none;
		stroke: currentColor;
		stroke-width: 2;
		stroke-linecap: round;
	}

	.empty-card strong {
		display: block;
		font-size: var(--text-sm);
	}

	.empty-card p {
		margin: 2px 0 0;
		color: var(--ink-60);
		font-size: var(--text-xs);
		line-height: 1.45;
	}

	/* ---- Vertical timeline ---- */
	.timeline {
		display: grid;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.timeline-item {
		display: grid;
		grid-template-columns: 20px minmax(0, 1fr);
		gap: 14px;
	}

	.rail {
		display: flex;
		flex-direction: column;
		align-items: center;
		padding-top: 6px;
	}

	.dot {
		width: 11px;
		height: 11px;
		flex: none;
		border: 2px solid var(--aqua);
		border-radius: 50%;
		background: var(--surface);
	}

	.timeline-item.latest .dot {
		background: var(--aqua);
		box-shadow: 0 0 0 4px var(--aqua-tint);
	}

	.stem {
		width: 2px;
		flex: 1;
		margin-top: 6px;
		background: var(--line);
	}

	.entry {
		padding-bottom: 22px;
	}

	.timeline-item:last-child .entry {
		padding-bottom: 0;
	}

	.entry-head {
		display: inline-flex;
		align-items: center;
		gap: 8px;
		margin-bottom: 6px;
	}

	.update-date {
		color: var(--ink-60);
		font-size: var(--text-xs);
		font-weight: 700;
		letter-spacing: 0.02em;
	}

	.latest-tag {
		padding: 2px 8px;
		border-radius: var(--radius-full);
		background: var(--aqua-tint);
		color: var(--aqua-deep);
		font-size: 0.68rem;
		font-weight: 800;
		text-transform: uppercase;
		letter-spacing: 0.04em;
	}

	.entry h3 {
		margin: 0 0 6px;
		font-size: var(--text-lg);
		line-height: 1.3;
	}

	.entry p {
		margin: 0;
		color: var(--ink-60);
		font-size: var(--text-base);
		line-height: 1.65;
		white-space: pre-line;
	}
</style>
