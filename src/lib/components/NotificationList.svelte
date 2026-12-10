<script lang="ts">
	/**
	 * "What you missed": the in-app copy of the emails ChipIn sends a host. New
	 * ones are tinted until opened or until the host marks them all read.
	 */
	import { browser } from '$app/env';
	import {
		loadNotifications,
		markNotificationsRead,
		safeLink,
		type AppNotification
	} from '#lib/data/index.ts';
	import { refreshSession } from '#lib/session.svelte.ts';

	let items = $state<AppNotification[]>([]);
	let loaded = $state(false);
	let error = $state('');

	const unread = $derived(items.filter((n) => !n.read).length);

	async function load() {
		try {
			items = await loadNotifications();
		} catch {
			error = 'Could not load your notifications.';
		} finally {
			loaded = true;
		}
	}

	$effect(() => {
		if (browser) void load();
	});

	async function markAll() {
		error = await markNotificationsRead();
		if (error) return;
		items = items.map((n) => ({ ...n, read: true }));
		await refreshSession();
	}

	async function opened(n: AppNotification) {
		if (n.read) return;
		n.read = true;
		await markNotificationsRead([n.id]);
		void refreshSession();
	}

	const when = new Intl.DateTimeFormat('en-BS', { dateStyle: 'medium', timeStyle: 'short' });
	function stamp(iso: string): string {
		const d = new Date(iso);
		return Number.isNaN(d.getTime()) ? '' : when.format(d);
	}
</script>

<section class="card notes" id="notifications" aria-labelledby="notes-heading">
	<div class="head">
		<h2 id="notes-heading">
			What you missed
			{#if unread > 0}<span class="count">{unread} new</span>{/if}
		</h2>
		{#if unread > 0}
			<button type="button" class="text-button" onclick={markAll}>Mark all read</button>
		{/if}
	</div>

	{#if !loaded}
		<p class="muted" role="status">Loading…</p>
	{:else if items.length === 0}
		<p class="muted">
			Nothing yet. When someone chips in or ChipIn reviews your campaign, it shows here and in your
			email.
		</p>
	{:else}
		<ul>
			{#each items as n (n.id)}
				<li class:unread={!n.read}>
					{#if safeLink(n.link)}
						<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- a checked site path from the database -->
						<a href={safeLink(n.link)} onclick={() => opened(n)}>
							<strong>{n.title}</strong>
							{#if n.body}<span class="body">{n.body}</span>{/if}
							<time datetime={n.createdAt}>{stamp(n.createdAt)}</time>
						</a>
					{:else}
						<div class="plain">
							<strong>{n.title}</strong>
							{#if n.body}<span class="body">{n.body}</span>{/if}
							<time datetime={n.createdAt}>{stamp(n.createdAt)}</time>
						</div>
					{/if}
				</li>
			{/each}
		</ul>
	{/if}
	{#if error}<p class="error" role="alert">{error}</p>{/if}
</section>

<style>
	.notes {
		display: grid;
		gap: var(--space-3);
		padding: var(--space-5);
		border-radius: var(--radius-lg);
	}

	.head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2);
	}

	h2 {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		margin: 0;
		font-size: var(--text-lg);
	}

	.count {
		padding: 2px 9px;
		border-radius: var(--radius-full);
		background: var(--gold);
		font-family: var(--font-body);
		font-size: var(--text-xs);
		font-weight: 800;
	}

	ul {
		display: grid;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	li + li {
		border-top: 1px solid var(--paper-2);
	}

	a,
	.plain {
		display: grid;
		gap: 2px;
		margin-inline: calc(-1 * var(--space-3));
		padding: var(--space-3);
		border-radius: var(--radius-md);
		color: var(--ink);
		text-decoration: none;
		transition: background-color var(--dur-fast) var(--ease);
	}

	a:hover {
		background: var(--aqua-tint);
	}

	li.unread a,
	li.unread .plain {
		background: var(--gold-tint);
	}

	li.unread a:hover {
		background: #f8e3ad;
	}

	li.unread strong::before {
		display: inline-block;
		width: 8px;
		height: 8px;
		margin-right: 8px;
		border-radius: 50%;
		background: var(--gold-deep);
		content: '';
		vertical-align: 2px;
	}

	.body {
		color: var(--ink-60);
		font-size: var(--text-sm);
	}

	time {
		color: var(--ink-60);
		font-size: var(--text-xs);
	}

	.muted {
		margin: 0;
		color: var(--ink-60);
	}

	.text-button {
		min-height: var(--control-md);
		padding: 0;
		border: 0;
		color: var(--aqua-deep);
		background: none;
		font-size: var(--text-sm);
		font-weight: 600;
		cursor: pointer;
	}

	.text-button:hover {
		color: var(--ink);
		text-decoration: underline;
		text-decoration-color: var(--gold);
		text-decoration-thickness: 2px;
	}

	.error {
		margin: 0;
		color: var(--status-dispute);
		font-size: var(--text-sm);
	}
</style>
