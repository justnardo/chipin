<script lang="ts">
	import { browser } from '$app/environment';
	import Field from '$lib/components/Field.svelte';
	import { loadSupport, postSupport, replyToSupport, setSupportHidden } from '$lib/data';
	import { RAINBOW_SUPPORT_SEED, type SupportMessage } from '$lib/prototype/support';

	let {
		campaignSlug,
		campaignId = undefined,
		isHost = false
	}: {
		campaignSlug: string;
		/** Live campaigns: everyone shares one wall, kept in the database. */
		campaignId?: string;
		isHost?: boolean;
	} = $props();

	/** Live hosts can hide a note from the public page and reply to it once. */
	const live = $derived(Boolean(campaignId));

	let messages = $state<(SupportMessage & { hidden?: boolean })[]>([]);
	let posting = $state(false);
	let rowError = $state<Record<string, string>>({});
	let name = $state('');
	let message = $state('');
	let error = $state('');
	let notice = $state('');
	let replyDrafts = $state<Record<string, string>>({});
	let openReply = $state<string | null>(null);

	async function refresh() {
		let stored: (SupportMessage & { hidden?: boolean })[] = [];
		try {
			stored = await loadSupport({ slug: campaignSlug, campaignId });
		} catch {
			stored = [];
		}
		if (campaignSlug === 'rainbow' && !campaignId) {
			const seeds = RAINBOW_SUPPORT_SEED.filter((seed) => !stored.some((s) => s.id === seed.id));
			messages = [...stored, ...seeds];
			return;
		}
		messages = stored;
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
		if (message.trim().length < 8) {
			error = 'Write a short note of support.';
			return;
		}
		posting = true;
		error = await postSupport(
			{ slug: campaignSlug, campaignId },
			name.trim() || 'Anonymous',
			message.trim()
		);
		posting = false;
		if (error) return;
		name = '';
		message = '';
		notice = 'Thank you — your words are on the wall.';
		await refresh();
	}

	async function submitReply(id: string) {
		const draft = (replyDrafts[id] ?? '').trim();
		if (draft.length < 4) return;
		const failed = await replyToSupport({ slug: campaignSlug, campaignId }, id, draft);
		if (failed) {
			rowError = { ...rowError, [id]: failed };
			return;
		}
		replyDrafts = { ...replyDrafts, [id]: '' };
		openReply = null;
		await refresh();
	}

	async function toggleHidden(entry: SupportMessage & { hidden?: boolean }) {
		const failed = await setSupportHidden(entry.id, !entry.hidden);
		if (failed) {
			rowError = { ...rowError, [entry.id]: failed };
			return;
		}
		await refresh();
	}
</script>

<section class="wall" aria-labelledby="support-heading">
	<p class="eyebrow">Words of support</p>
	<h2 id="support-heading">Encourage the host</h2>
	<p class="lede">
		Leave a public note — like a GoFundMe comment — without ChipIn taking any money.
	</p>

	<form class="form" onsubmit={submit}>
		<Field label="Name (optional)">
			<input type="text" bind:value={name} placeholder="Anonymous" />
		</Field>
		<Field label="Your message">
			<textarea bind:value={message} rows="3" placeholder="We're with you." required></textarea>
		</Field>
		{#if error}
			<p class="error" role="alert">{error}</p>
		{/if}
		{#if notice}
			<p class="notice" role="status">{notice}</p>
		{/if}
		<button type="submit" disabled={posting}>{posting ? 'Posting…' : 'Post support'}</button>
	</form>

	<ul class="list">
		{#each messages as entry (entry.id)}
			<li>
				<div class="avatar" aria-hidden="true">{entry.name.slice(0, 1)}</div>
				<div class="thread" class:hidden-note={entry.hidden}>
					<p class="meta">
						<strong>{entry.name}</strong>
						{#if entry.hidden}<span class="hidden-label">· Hidden from the public</span>{/if}
					</p>
					<p class="body">{entry.message}</p>

					{#each entry.replies as reply (reply.id)}
						<div class="reply">
							<p class="meta host">
								<strong>Host reply</strong>
								<span>· thank-you note</span>
							</p>
							<p class="body">{reply.message}</p>
						</div>
					{/each}

					{#if isHost}
						{#if openReply === entry.id}
							<div class="reply-form">
								<Field label="Thank-you reply">
									<textarea bind:value={replyDrafts[entry.id]} rows="2" required></textarea>
								</Field>
								<div class="reply-actions">
									<button type="button" class="small" onclick={() => submitReply(entry.id)}>
										Post reply
									</button>
									<button type="button" class="small ghost" onclick={() => (openReply = null)}>
										Cancel
									</button>
								</div>
							</div>
						{:else}
							<div class="host-actions">
								{#if !live || entry.replies.length === 0}
									<button type="button" class="reply-toggle" onclick={() => (openReply = entry.id)}>
										Reply
									</button>
								{/if}
								{#if live}
									<button type="button" class="reply-toggle" onclick={() => toggleHidden(entry)}>
										{entry.hidden ? 'Show on page' : 'Hide from page'}
									</button>
								{/if}
							</div>
						{/if}
						{#if rowError[entry.id]}
							<p class="error" role="alert">{rowError[entry.id]}</p>
						{/if}
					{/if}
				</div>
			</li>
		{/each}
	</ul>
</section>

<style>
	.host-actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-4);
	}

	.hidden-note {
		opacity: 0.65;
	}

	.hidden-label {
		color: var(--status-dispute);
		font-weight: 600;
	}

	.wall {
		margin-top: var(--space-8);
		padding-top: var(--space-7);
		border-top: 1px solid var(--line);
	}

	h2 {
		margin: 0 0 var(--space-3);
		font-size: var(--text-2xl);
	}

	.lede {
		margin: 0 0 var(--space-5);
		color: var(--ink-60);
	}

	.form {
		display: grid;
		gap: var(--space-3);
		margin-bottom: var(--space-6);
		padding: var(--space-5);
		border: 1px solid var(--line);
		border-radius: var(--radius-md);
		background: var(--surface);
	}

	textarea {
		min-height: 96px;
		resize: vertical;
	}

	button {
		min-height: 52px;
		border: 0;
		border-radius: var(--radius-md);
		color: white;
		background: var(--aqua-deep);
		font-weight: 700;
		cursor: pointer;
	}

	.error {
		margin: 0;
		color: var(--status-dispute);
		font-size: var(--text-sm);
		font-weight: 600;
	}

	.notice {
		margin: 0;
		color: var(--status-received);
		font-size: var(--text-sm);
		font-weight: 600;
	}

	.list {
		padding: 0;
		margin: 0;
		list-style: none;
	}

	.list > li {
		display: grid;
		grid-template-columns: 40px 1fr;
		gap: var(--space-3);
		padding: var(--space-4) 0;
		border-bottom: 1px solid var(--line);
	}

	.avatar {
		display: grid;
		width: 40px;
		height: 40px;
		place-items: center;
		border-radius: 50%;
		color: var(--paper);
		background: var(--ink);
		font-family: var(--font-display);
		font-weight: 700;
	}

	.thread {
		min-width: 0;
	}

	.meta {
		margin: 0 0 var(--space-1);
		font-size: var(--text-sm);
	}

	.meta span {
		color: var(--ink-60);
		font-weight: 400;
	}

	.meta.host strong {
		color: var(--aqua-deep);
	}

	.body {
		margin: 0;
		color: var(--ink-60);
	}

	.reply {
		margin-top: var(--space-3);
		padding-left: var(--space-4);
		border-left: 2px solid var(--line);
	}

	.reply-toggle {
		min-height: var(--control-md);
		padding: 0;
		border: 0;
		background: transparent;
		color: var(--aqua-deep);
		font-size: var(--text-sm);
		font-weight: 700;
		text-align: left;
		text-decoration: underline;
		text-underline-offset: 0.2em;
	}

	.reply-form {
		display: grid;
		gap: var(--space-3);
		margin-top: var(--space-3);
		padding-top: var(--space-3);
		border-top: 1px dashed var(--line);
	}

	.reply-actions {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: var(--space-3);
	}

	button.small {
		min-height: 44px;
		font-size: var(--text-sm);
	}

	button.small.ghost {
		border: 1px solid var(--line);
		color: var(--ink);
		background: transparent;
	}
</style>
