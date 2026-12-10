<script lang="ts">
	/**
	 * Host tools: team fundraising. The owner turns it on; then supporters can
	 * start their own pages for the campaign. The whole team can hide a page.
	 */
	import { browser } from '$app/env';
	import { resolve } from '$app/paths';
	import Avatar from '#lib/components/Avatar.svelte';
	import {
		loadCampaignTeamPages,
		setAllowTeamPages,
		setTeamPageHidden,
		type TeamPage
	} from '#lib/data/index.ts';
	import { formatGoal } from '#lib/prototype/campaigns.ts';
	import { absoluteUrl, whatsappHref } from '#lib/share.ts';

	let {
		campaignId,
		campaignSlug,
		campaignTitle,
		allowed,
		isOwner,
		onchange = () => {}
	}: {
		campaignId: string;
		campaignSlug: string;
		campaignTitle: string;
		allowed: boolean;
		isOwner: boolean;
		onchange?: (allowed: boolean) => void;
	} = $props();

	let pages = $state<TeamPage[]>([]);
	let busy = $state(false);
	let error = $state('');

	async function load() {
		pages = await loadCampaignTeamPages(campaignSlug);
	}

	$effect(() => {
		if (browser) void load();
	});

	async function toggle() {
		busy = true;
		error = '';
		const res = await setAllowTeamPages(campaignId, !allowed);
		busy = false;
		if (res.error) {
			error = res.error;
			return;
		}
		onchange(!allowed);
	}

	async function hide(page: TeamPage) {
		const res = await setTeamPageHidden(page.id, !page.hidden);
		if (res.error) {
			error = res.error;
			return;
		}
		await load();
	}

	const startLink = $derived(
		browser
			? absoluteUrl(resolve('/c/[slug]/team/new', { slug: campaignSlug }), window.location.origin)
			: ''
	);
</script>

<section class="card pages" aria-labelledby="pages-heading">
	<p class="eyebrow">Team fundraising</p>
	<h2 id="pages-heading">Let supporters fundraise for you</h2>
	<p class="hint">
		A supporter makes their own page: “I’m walking Bay Street for the choir.” Gifts through it still
		go straight to your bank accounts and count toward your total. You see each page and can hide
		any of them.
	</p>

	{#if isOwner}
		<label class="switch">
			<input type="checkbox" checked={allowed} onchange={toggle} disabled={busy} />
			<span>{allowed ? 'Team pages are on' : 'Team pages are off'}</span>
		</label>
	{:else}
		<p class="hint">
			<strong>{allowed ? 'Team pages are on.' : 'Team pages are off.'}</strong> Only the owner can change
			this.
		</p>
	{/if}

	{#if allowed && startLink}
		<div class="actions">
			<!-- eslint-disable svelte/no-navigation-without-resolve -- external WhatsApp link -->
			<a
				class="ghost"
				href={whatsappHref(
					`Want to help "${campaignTitle}"? Start your own fundraising page for it:`,
					startLink
				)}
				target="_blank"
				rel="noopener noreferrer">Invite supporters on WhatsApp</a
			>
			<!-- eslint-enable svelte/no-navigation-without-resolve -->
		</div>
	{/if}

	{#if pages.length > 0}
		<ul class="list">
			{#each pages as p (p.id)}
				<li class:hidden-page={p.hidden}>
					<Avatar name={p.displayName} src={p.avatarUrl} size={36} surface="var(--surface)" />
					<span class="who">
						<a href={resolve('/t/[slug]', { slug: p.slug })}>{p.title}</a>
						<span
							>{p.displayName} · {formatGoal(p.raisedCents)} of {formatGoal(p.goalCents)}{p.hidden
								? ' · hidden'
								: ''}</span
						>
					</span>
					<button type="button" class="text-button" onclick={() => hide(p)}
						>{p.hidden ? 'Show' : 'Hide'}</button
					>
				</li>
			{/each}
		</ul>
	{:else if allowed}
		<p class="hint">No team pages yet.</p>
	{/if}

	{#if error}<p class="error" role="alert">{error}</p>{/if}
</section>

<style>
	.pages {
		display: grid;
		gap: var(--space-3);
		padding: var(--space-5);
		border-radius: var(--radius-lg);
	}

	.eyebrow,
	h2 {
		margin: 0;
	}

	.hint {
		margin: 0;
		color: var(--ink-60);
		font-size: var(--text-sm);
	}

	.switch {
		display: inline-flex;
		min-height: var(--control-md);
		align-items: center;
		gap: var(--space-3);
		font-weight: 700;
		cursor: pointer;
	}

	.switch input {
		width: 44px;
		height: 26px;
		margin: 0;
		appearance: none;
		border-radius: var(--radius-full);
		background: var(--line);
		cursor: pointer;
		transition: background-color var(--dur-fast) var(--ease);
		position: relative;
	}

	.switch input::after {
		position: absolute;
		top: 3px;
		left: 3px;
		width: 20px;
		height: 20px;
		border-radius: 50%;
		background: white;
		box-shadow: 0 1px 3px rgb(12 27 26 / 25%);
		content: '';
		transition: transform var(--dur-fast) var(--ease);
	}

	.switch input:checked {
		background: var(--aqua-deep);
	}

	.switch input:checked::after {
		transform: translateX(18px);
	}

	.switch input:focus-visible {
		outline: 3px solid var(--gold);
		outline-offset: 2px;
	}

	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-3);
	}

	.list {
		display: grid;
		gap: var(--space-3);
		margin: var(--space-2) 0 0;
		padding: 0;
		list-style: none;
	}

	.list li {
		display: flex;
		align-items: center;
		gap: var(--space-3);
	}

	.hidden-page {
		opacity: 0.6;
	}

	.who {
		display: grid;
		min-width: 0;
		flex: 1;
	}

	.who a {
		font-weight: 700;
	}

	.who span {
		color: var(--ink-60);
		font-size: var(--text-xs);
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
