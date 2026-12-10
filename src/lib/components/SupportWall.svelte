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
		<div>
			<p class="eyebrow">Words of support</p>
			<h2 id="support-heading">Encourage the host</h2>
		</div>
		{#if visibleCount > 0}
			<span class="count">{visibleCount} {visibleCount === 1 ? 'note' : 'notes'}</span>
		{/if}
	</div>
	<p class="lede">A kind word keeps a fundraiser going. Notes are public and free.</p>

	{#if !isHost}
		{#if composing}
			<form class="composer card" onsubmit={submit}>
				<label class="field">
					<span>Your note</span>
					<textarea
						bind:this={textarea}
						bind:value={message}
						rows="3"
						maxlength="600"
						placeholder="We’re with you."
						required></textarea>
				</label>
				<div class="quick" role="group" aria-label="Quick notes">
					{#each QUICK_NOTES as q (q)}
						<button type="button" class="chip" onclick={() => (message = q)}>{q}</button>
					{/each}
				</div>
				<label class="field">
					<span>Your name <em>(optional, leave blank to stay anonymous)</em></span>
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
					<button type="submit" class="primary" disabled={posting}
						>{posting ? 'Posting…' : 'Post your note'}</button
					>

					<button type="button" class="ghost" onclick={() => (composing = false)}>Cancel</button>
				</div>
			</form>
		{:else}
			<div class="invite card">
				<span class="invite-icon" aria-hidden="true">
					<svg viewBox="0 0 24 24">
						<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10Z"></path>
					</svg>
				</span>
				<div class="invite-text">
					<strong>Send {hostName || 'the host'} some love</strong>
					<div class="quick" role="group" aria-label="Quick notes">
						{#each QUICK_NOTES.slice(0, 3) as q (q)}
							<button type="button" class="chip" onclick={() => openComposer(q)}>{q}</button>
						{/each}
					</div>
				</div>
				<button type="button" class="primary write" onclick={() => openComposer()}
					>Leave a note</button
				>
			</div>
		{/if}
		{#if notice}
			<p class="notice" role="status">{notice}</p>
		{/if}
	{/if}

	{#if messages.length === 0}
		<p class="empty">No notes yet. Be the first to cheer them on.</p>
	{:else}
		<ul class="list">
			{#each messages as entry (entry.id)}
				<li class="note card" class:hidden-note={entry.hidden}>
					<p class="quote">“{entry.message}”</p>
					<div class="byline">
						<Avatar name={entry.name} size={32} surface="var(--surface)" />
						<strong>{isAnonymous(entry.name) ? 'A neighbour' : entry.name}</strong>
						{#if stamp(entry.createdAt)}<time datetime={entry.createdAt}
								>{stamp(entry.createdAt)}</time
							>{/if}
						{#if entry.hidden}<span class="hidden-label">Hidden from the public</span>{/if}
					</div>

					{#each entry.replies as reply (reply.id)}
						<div class="reply">
							{#if hostName}
								<Avatar
									name={hostName}
									src={hostAvatar}
									kind={hostKind}
									size={28}
									surface="var(--gold-tint)"
								/>
							{/if}
							<p>
								<strong>{hostName ? `${hostName} replied` : 'Host reply'}</strong>
								{reply.message}
							</p>
						</div>
					{/each}

					{#if isHost}
						{#if openReply === entry.id}
							<div class="reply-form">
								<Field label="Thank-you reply">
									<textarea bind:value={replyDrafts[entry.id]} rows="2" required></textarea>
								</Field>
								<div class="composer-actions">
									<button type="button" class="primary" onclick={() => submitReply(entry.id)}
										>Post reply</button
									>

									<button type="button" class="ghost" onclick={() => (openReply = null)}
										>Cancel</button
									>
								</div>
							</div>
						{:else}
							<div class="host-actions">
								{#if !live || entry.replies.length === 0}
									<button type="button" class="link" onclick={() => (openReply = entry.id)}
										>Say thank you</button
									>
								{/if}
								{#if live}
									<button type="button" class="link quiet" onclick={() => toggleHidden(entry)}>
										{entry.hidden ? 'Show on page' : 'Hide from page'}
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
		margin-top: var(--space-8);
		padding-top: var(--space-7);
		border-top: 1px solid var(--line);
	}

	.head {
		display: flex;
		align-items: end;
		justify-content: space-between;
		gap: var(--space-3);
	}

	h2 {
		margin: 0;
		font-size: var(--text-2xl);
	}

	.count {
		flex: none;
		padding: 4px 12px;
		border-radius: var(--radius-full);
		color: var(--aqua-deep);
		background: var(--aqua-tint);
		font-size: var(--text-sm);
		font-weight: 700;
	}

	.lede {
		margin: var(--space-2) 0 var(--space-5);
		color: var(--ink-60);
	}

	.card {
		padding: var(--space-5);
		border-radius: var(--radius-lg);
	}

	/* The invitation: warm, one tap away from a note. */
	.invite {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		gap: var(--space-3) 14px;
		align-items: start;
		border-color: #f0dca6;
		background: var(--gold-tint);
		box-shadow: none;
	}

	.invite-icon {
		display: grid;
		width: 44px;
		height: 44px;
		place-items: center;
		border-radius: 50%;
		background: var(--gold);
	}

	.invite-icon svg {
		width: 22px;
		height: 22px;
		fill: var(--ink);
	}

	.invite-text strong {
		display: block;
		margin: 10px 0 var(--space-3);
		font-family: var(--font-display);
		font-size: var(--text-lg);
	}

	.write {
		grid-column: 1 / -1;
	}

	.quick {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}

	.chip {
		min-height: var(--control-sm);
		padding: 0 14px;
		border: 1.5px solid var(--line);
		border-radius: var(--radius-full);
		color: var(--ink);
		background: var(--surface);
		font-size: var(--text-sm);
		font-weight: 600;
		cursor: pointer;
		transition:
			border-color var(--dur-fast) var(--ease),
			background-color var(--dur-fast) var(--ease);
	}

	.chip:hover {
		border-color: var(--aqua-deep);
		background: var(--aqua-tint);
	}

	.composer {
		display: grid;
		gap: var(--space-4);
	}

	.field {
		display: grid;
		gap: var(--space-2);
		font-size: var(--text-sm);
		font-weight: 600;
	}

	.field em {
		color: var(--ink-60);
		font-style: normal;
		font-weight: 400;
	}

	.field textarea,
	.field input {
		font-weight: 400;
	}

	textarea {
		min-height: 96px;
		resize: vertical;
	}

	.composer-actions {
		display: grid;
		grid-template-columns: 1fr auto;
		gap: var(--space-3);
	}

	.notice {
		margin: var(--space-3) 0 0;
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

	.empty {
		margin: var(--space-5) 0 0;
		color: var(--ink-60);
	}

	.list {
		display: grid;
		gap: var(--space-3);
		margin: var(--space-5) 0 0;
		padding: 0;
		list-style: none;
	}

	.note {
		display: grid;
		gap: var(--space-3);
		padding: 18px var(--space-5);
		box-shadow: none;
	}

	.quote {
		margin: 0;
		font-size: var(--text-md);
		line-height: 1.55;
		overflow-wrap: anywhere;
	}

	.byline {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2);
		font-size: var(--text-sm);
	}

	.byline time {
		color: var(--ink-60);
	}

	.byline time::before {
		margin-right: var(--space-2);
		color: var(--line);
		content: '·';
	}

	.hidden-note {
		opacity: 0.65;
	}

	.hidden-label {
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
		padding: var(--space-3) 14px;
		border-radius: var(--radius-md);
		background: var(--gold-tint);
	}

	.reply p {
		margin: 0;
		font-size: var(--text-sm);
		line-height: 1.5;
	}

	.reply strong {
		display: block;
		color: var(--ink);
	}

	.host-actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-4);
	}

	.link {
		min-height: var(--control-md);
		padding: 0;
		border: 0;
		color: var(--aqua-deep);
		background: transparent;
		font-size: var(--text-sm);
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
		.invite {
			grid-template-columns: auto minmax(0, 1fr) auto;
			align-items: center;
		}

		.write {
			grid-column: auto;
		}
	}
</style>
