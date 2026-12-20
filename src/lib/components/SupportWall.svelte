<script lang="ts">
	import { browser } from '$app/env';
	import Avatar from '#lib/components/Avatar.svelte';
	import { isAnonymous } from '#lib/avatar.ts';
	import Field from '#lib/components/Field.svelte';
	import { loadSupport, postSupport, replyToSupport, setSupportHidden } from '#lib/data/index.ts';
	import { RAINBOW_SUPPORT_SEED, type SupportMessage } from '#lib/prototype/support.ts';

	let {
		campaignSlug,
		campaignId = undefined,
		isHost = false,
		hostName = '',
		hostAvatar = '',
		hostKind = 'person'

		/** Live campaigns: everyone shares one wall, kept in the database. */
		/** Shown on the host's thank-you replies, with their face. */
	}: {
		campaignSlug: string;
		campaignId?: string;
		isHost?: boolean;
		hostName?: string;
		hostAvatar?: string;
		hostKind?: 'person' | 'organisation';
	} = $props();

	/** One tap fills the note; people who would never type a sentence will still tap. */
	const QUICK_NOTES = [
		'Praying for you all.',
		'We’re with you. Keep going!',
		'Proud of this community.',
		'So glad to help.'
	];

	let composing = $state(false);
	let textarea = $state<HTMLTextAreaElement | null>(null);

	function openComposer(prefill = '') {
		composing = true;
		notice = '';
		if (prefill) message = prefill;
		queueMicrotask(() => textarea?.focus());
	}

	const when = new Intl.DateTimeFormat('en-BS', { month: 'short', day: 'numeric' });
	function stamp(iso: string): string {
		const d = new Date(iso);
		return Number.isNaN(d.getTime()) ? '' : when.format(d);
	}

	/** Live hosts can hide a note from the public page and reply to it once. */
	const live = $derived(Boolean(campaignId));

	let messages = $state<(SupportMessage & { hidden?: boolean })[]>([]);
	let posting = $state(false);
	const visibleCount = $derived(messages.filter((m) => !m.hidden).length);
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
		composing = false;
		notice = 'Thank you. Your words are on the wall.';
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
	<div class="head">
		<div class="head-copy">
			<p class="eyebrow">Words of encouragement</p>
			<h2 id="support-heading">Community support</h2>
			<p class="lede">
				A few kind words carry a fundraiser further than you think. Notes are free and public.
			</p>
		</div>
		{#if visibleCount > 0}
			<span class="count tabular">{visibleCount} {visibleCount === 1 ? 'note' : 'notes'}</span>
		{/if}
	</div>

	{#if !isHost}
		{#if composing}
			<form class="composer" onsubmit={submit}>
				<div class="composer-top">
					<strong>Write a note for {hostName || 'the organiser'}</strong>
					<button
						type="button"
						class="close-btn"
						aria-label="Close note composer"
						onclick={() => (composing = false)}
					>
						×
					</button>
				</div>
				<label class="field">
					<span>Your message</span>
					<textarea
						bind:this={textarea}
						bind:value={message}
						rows="3"
						maxlength="600"
						placeholder="Share a word of encouragement…"
						required></textarea>
				</label>
				<div class="quick" role="group" aria-label="Quick notes">
					{#each QUICK_NOTES as q (q)}
						<button type="button" class="chip" onclick={() => (message = q)}>{q}</button>
					{/each}
				</div>
				<label class="field">
					<span>Your name <em>(optional — leave blank to appear as “A neighbour”)</em></span>
					<input
						type="text"
						bind:value={name}
						maxlength="80"
						autocomplete="name"
						placeholder="A neighbour"
					/>
				</label>
				{#if error}
					<p class="error" role="alert">{error}</p>
				{/if}
				<div class="composer-actions">
					<button type="submit" class="primary" disabled={posting}>
						{posting ? 'Posting…' : 'Post note'}
					</button>
					<button type="button" class="ghost" onclick={() => (composing = false)}>Cancel</button>
				</div>
			</form>
		{:else}
			<div class="invite">
				<div class="invite-main">
					<span class="invite-icon" aria-hidden="true">
						<svg viewBox="0 0 24 24">
							<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10Z"></path>
						</svg>
					</span>
					<div class="invite-copy">
						<strong>Send {hostName || 'the host'} some encouragement</strong>
						<p>Tap a quick cheer or write your own message.</p>
					</div>
					<button type="button" class="primary write" onclick={() => openComposer()}>
						Write a note
					</button>
				</div>

				<div class="quick" role="group" aria-label="Quick notes">
					{#each QUICK_NOTES as q (q)}
						<button type="button" class="chip" onclick={() => openComposer(q)}>
							<span class="chip-spark" aria-hidden="true">+</span>
							{q}
						</button>
					{/each}
				</div>
			</div>
		{/if}
		{#if notice}
			<p class="notice" role="status">{notice}</p>
		{/if}
	{/if}

	{#if messages.length === 0}
		<div class="empty-card">
			<span class="empty-heart" aria-hidden="true">
				<svg viewBox="0 0 24 24">
					<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10Z"></path>
				</svg>
			</span>
			<div>
				<strong>Be the first to cheer them on</strong>
				<p>Every word of support lets the organiser know their community is behind them.</p>
			</div>
		</div>
	{:else}
		<ul class="list" class:single={messages.length === 1}>
			{#each messages as entry (entry.id)}
				<li class="note" class:hidden-note={entry.hidden}>
					<div class="note-body">
						<span class="quote-mark" aria-hidden="true">“</span>
						<p class="quote">{entry.message}</p>
					</div>

					<div class="byline">
						<Avatar name={entry.name} size={34} uniform surface="var(--surface)" />
						<div class="byline-meta">
							<strong>{isAnonymous(entry.name) ? 'A neighbour' : entry.name}</strong>
							{#if stamp(entry.createdAt)}
								<time datetime={entry.createdAt}>{stamp(entry.createdAt)}</time>
							{/if}
						</div>
						{#if entry.hidden}<span class="hidden-label">Hidden</span>{/if}
					</div>

					{#each entry.replies as reply (reply.id)}
						<div class="reply">
							{#if hostName}
								<Avatar
									name={hostName}
									src={hostAvatar}
									kind={hostKind}
									size={28}
									surface="var(--aqua-tint)"
								/>
							{/if}
							<div class="reply-body">
								<span class="reply-author">
									<strong>{hostName || 'Organiser'}</strong>
									<span class="reply-badge">Organiser</span>
								</span>
								<p>{reply.message}</p>
							</div>
						</div>
					{/each}

					{#if isHost}
						{#if openReply === entry.id}
							<div class="reply-form">
								<Field label="Thank-you reply">
									<textarea bind:value={replyDrafts[entry.id]} rows="2" required></textarea>
								</Field>
								<div class="composer-actions">
									<button type="button" class="primary" onclick={() => submitReply(entry.id)}>
										Post reply
									</button>
									<button type="button" class="ghost" onclick={() => (openReply = null)}>
										Cancel
									</button>
								</div>
							</div>
						{:else}
							<div class="host-actions">
								{#if entry.replies.length === 0}
									<button type="button" class="link" onclick={() => (openReply = entry.id)}>
										Reply with thanks
									</button>
								{/if}
								{#if live}
									<button type="button" class="link quiet" onclick={() => toggleHidden(entry)}>
										{entry.hidden ? 'Show on campaign' : 'Hide from campaign'}
									</button>
								{/if}
							</div>
						{/if}
						{#if rowError[entry.id]}
							<p class="error" role="alert">{rowError[entry.id]}</p>
						{/if}
					{/if}
				</li>
			{/each}
		</ul>
	{/if}
</section>

<style>
	.wall {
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
		align-items: flex-start;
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

	.lede {
		margin: 2px 0 0;
		color: var(--ink-60);
		font-size: var(--text-sm);
		line-height: 1.5;
	}

	.count {
		padding: 5px 12px;
		border: 1px solid var(--line);
		border-radius: var(--radius-full);
		background: var(--paper);
		color: var(--ink);
		font-size: var(--text-xs);
		font-weight: 700;
		white-space: nowrap;
	}

	/* ---- Invite panel ---- */
	.invite {
		display: grid;
		gap: 14px;
		padding: 18px 20px;
		border: 1px solid var(--line);
		border-radius: var(--radius-md);
		background: linear-gradient(135deg, #fbf9f3 0%, #f1f9f8 100%);
	}

	.invite-main {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		align-items: center;
		gap: 12px 14px;
	}

	.invite-icon {
		display: grid;
		width: 44px;
		height: 44px;
		place-items: center;
		border-radius: 14px;
		background: #fbe7e1;
		color: #b44332;
	}

	.invite-icon svg {
		width: 22px;
		height: 22px;
		fill: currentColor;
	}

	.invite-copy {
		display: grid;
		gap: 2px;
		min-width: 0;
	}

	.invite-copy strong {
		font-family: var(--font-display);
		font-size: var(--text-md);
		line-height: 1.25;
	}

	.invite-copy p {
		margin: 0;
		color: var(--ink-60);
		font-size: var(--text-xs);
	}

	.write {
		grid-column: 1 / -1;
		width: 100%;
	}

	.quick {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}

	.chip {
		display: inline-flex;
		min-height: 36px;
		align-items: center;
		gap: 6px;
		padding: 0 14px;
		border: 1px solid var(--line);
		border-radius: var(--radius-full);
		background: var(--surface);
		color: var(--ink);
		font: inherit;
		font-size: var(--text-xs);
		font-weight: 600;
		cursor: pointer;
		transition:
			border-color var(--dur-fast) var(--ease),
			background-color var(--dur-fast) var(--ease),
			color var(--dur-fast) var(--ease);
	}

	.chip:hover {
		border-color: var(--aqua);
		background: var(--aqua-tint);
		color: var(--aqua-deep);
	}

	.chip-spark {
		color: var(--aqua-deep);
		font-weight: 800;
	}

	/* ---- Buttons ---- */
	.primary {
		display: inline-flex;
		min-height: var(--control-md);
		align-items: center;
		justify-content: center;
		padding: 0 20px;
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

	.primary:hover:not(:disabled) {
		background: var(--aqua-press);
	}

	.primary:disabled {
		opacity: 0.6;
		cursor: default;
	}

	.ghost {
		display: inline-flex;
		min-height: var(--control-md);
		align-items: center;
		justify-content: center;
		padding: 0 18px;
		border: 1px solid var(--border);
		border-radius: var(--radius-full);
		background: var(--surface);
		color: var(--ink);
		font: inherit;
		font-size: var(--text-sm);
		font-weight: 600;
		cursor: pointer;
	}

	.ghost:hover {
		background: var(--paper-2);
	}

	/* ---- Composer ---- */
	.composer {
		display: grid;
		gap: var(--space-4);
		padding: 18px 20px;
		border: 1.5px solid var(--aqua);
		border-radius: var(--radius-md);
		background: var(--paper);
	}

	.composer-top {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 10px;
	}

	.composer-top strong {
		font-family: var(--font-display);
		font-size: var(--text-md);
	}

	.close-btn {
		display: grid;
		width: 32px;
		height: 32px;
		place-items: center;
		border: 1px solid var(--line);
		border-radius: 50%;
		background: var(--surface);
		color: var(--ink-60);
		font-size: 1.15rem;
		line-height: 1;
		cursor: pointer;
	}

	.close-btn:hover {
		color: var(--ink);
		background: var(--paper-2);
	}

	.field {
		display: grid;
		gap: 6px;
		font-size: var(--text-sm);
		font-weight: 600;
	}

	.field em {
		color: var(--ink-60);
		font-style: normal;
		font-weight: 400;
	}

	textarea {
		min-height: 92px;
		resize: vertical;
	}

	.composer-actions {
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

	/* ---- Empty state ---- */
	.empty-card {
		display: flex;
		align-items: center;
		gap: 14px;
		padding: 18px 20px;
		border: 1px dashed var(--border);
		border-radius: var(--radius-md);
		background: var(--paper);
	}

	.empty-heart {
		display: grid;
		width: 40px;
		height: 40px;
		flex: none;
		place-items: center;
		border-radius: 50%;
		background: var(--surface);
		border: 1px solid var(--line);
		color: var(--aqua-deep);
	}

	.empty-heart svg {
		width: 18px;
		height: 18px;
		fill: none;
		stroke: currentColor;
		stroke-width: 1.8;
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

	/* ---- Note grid ---- */
	.list {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 270px), 1fr));
		align-items: start;
		gap: 14px;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.list.single {
		grid-template-columns: minmax(0, 1fr);
	}

	.note {
		display: flex;
		flex-direction: column;
		justify-content: space-between;
		gap: 14px;
		padding: 18px 20px;
		border: 1px solid var(--line);
		border-radius: var(--radius-md);
		background: var(--paper);
	}

	.note-body {
		display: grid;
		gap: 2px;
	}

	.quote-mark {
		font-family: Georgia, serif;
		font-size: 2rem;
		line-height: 0.75;
		color: rgb(5 163 155 / 38%);
		user-select: none;
	}

	.quote {
		margin: 0;
		font-size: var(--text-base);
		line-height: 1.55;
		color: var(--ink);
		overflow-wrap: anywhere;
	}

	.byline {
		display: flex;
		align-items: center;
		gap: 10px;
		padding-top: 12px;
		border-top: 1px solid var(--line);
	}

	.byline-meta {
		display: grid;
		gap: 1px;
		min-width: 0;
	}

	.byline-meta strong {
		font-size: var(--text-sm);
		line-height: 1.2;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.byline-meta time {
		color: var(--ink-60);
		font-size: var(--text-xs);
	}

	.hidden-note {
		opacity: 0.65;
	}

	.hidden-label {
		margin-left: auto;
		padding: 2px 8px;
		border-radius: var(--radius-full);
		color: var(--status-dispute);
		background: var(--dispute-tint);
		font-size: var(--text-xs);
		font-weight: 700;
	}

	.reply {
		display: flex;
		align-items: flex-start;
		gap: 10px;
		padding: 12px 14px;
		border-radius: var(--radius-md);
		background: var(--aqua-tint);
	}

	.reply-body {
		display: grid;
		gap: 3px;
		min-width: 0;
	}

	.reply-author {
		display: inline-flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 6px;
		font-size: var(--text-xs);
	}

	.reply-badge {
		padding: 1px 7px;
		border-radius: var(--radius-full);
		background: var(--surface);
		color: var(--aqua-deep);
		font-size: 0.68rem;
		font-weight: 700;
	}

	.reply-body p {
		margin: 0;
		font-size: var(--text-sm);
		line-height: 1.45;
		color: var(--ink);
	}

	.host-actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-4);
	}

	.link {
		min-height: 36px;
		padding: 0;
		border: 0;
		color: var(--aqua-deep);
		background: transparent;
		font: inherit;
		font-size: var(--text-xs);
		font-weight: 700;
		cursor: pointer;
	}

	.link.quiet {
		color: var(--ink-60);
		font-weight: 600;
	}

	.link:hover {
		color: var(--ink);
		text-decoration: underline;
		text-decoration-color: var(--gold);
		text-decoration-thickness: 2px;
	}

	.reply-form {
		display: grid;
		gap: var(--space-3);
		padding-top: var(--space-3);
		border-top: 1px dashed var(--line);
	}

	@media (min-width: 560px) {
		.invite-main {
			grid-template-columns: auto minmax(0, 1fr) auto;
		}

		.write {
			grid-column: auto;
			width: auto;
		}
	}
</style>
