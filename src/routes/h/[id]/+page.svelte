<script lang="ts">
	/**
	 * A host's public profile: their face, who they are, what they have raised,
	 * and their campaigns. Linked from every campaign page's "Hosted by" line.
	 *
	 * Only hosts with at least one public campaign have a profile; anyone else
	 * gets the same "not found" as a bad link, so an id cannot be used to probe
	 * who has signed up.
	 */
	import { browser } from '$app/environment';
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import Avatar from '$lib/components/Avatar.svelte';
	import Button from '$lib/components/Button.svelte';
	import CampaignCard from '$lib/components/CampaignCard.svelte';
	import SiteFooter from '$lib/components/SiteFooter.svelte';
	import SiteHeader from '$lib/components/SiteHeader.svelte';
	import { dataMode, loadHostProfile, type HostProfilePage } from '$lib/data';

	const live = dataMode === 'live';
	const id = $derived(page.params.id ?? '');

	let data = $state<HostProfilePage | null>(null);
	let loaded = $state(false);
	let failed = $state(false);
	let tab = $state<'live' | 'finished'>('live');
	let shareNote = $state('');

	$effect(() => {
		if (!browser) return;
		const wanted = id;
		loaded = false;
		failed = false;
		loadHostProfile(wanted)
			.then((found) => {
				if (wanted === id) data = found;
			})
			.catch(() => (failed = true))
			.finally(() => (loaded = true));
	});

	const money = new Intl.NumberFormat('en-BS', {
		style: 'currency',
		currency: 'BSD',
		maximumFractionDigits: 0
	});

	const open = $derived(
		(data?.campaigns ?? []).filter((c) => !c.status || ['active', 'goal_met'].includes(c.status))
	);
	const finished = $derived(
		(data?.campaigns ?? []).filter((c) => c.status && ['expired', 'closed'].includes(c.status))
	);
	const shown = $derived(tab === 'live' ? open : finished);

	const since = $derived.by(() => {
		const d = data?.profile.memberSince ? new Date(data.profile.memberSince) : null;
		return d && !Number.isNaN(d.getTime()) ? String(d.getFullYear()) : '';
	});

	function hrefFor(c: { slug: string; hasPage: boolean }) {
		return c.hasPage ? resolve('/c/[slug]', { slug: c.slug }) : undefined;
	}

	async function share() {
		if (!data) return;
		const url = window.location.href;
		try {
			if (navigator.share) {
				await navigator.share({ title: data.profile.displayName, url });
				return;
			}
			await navigator.clipboard.writeText(url);
			shareNote = 'Link copied.';
		} catch {
			shareNote = '';
		}
	}
</script>

<svelte:head>
	<title>{data?.profile.displayName ?? 'Host'} | ChipIn</title>
	{#if data?.profile.bio}
		<meta name="description" content={data.profile.bio} />
	{/if}
</svelte:head>

<SiteHeader />

<main class="shell page">
	{#if !loaded}
		<p class="lede" role="status">Loading…</p>
	{:else if failed}
		<section class="missing">
			<h1>Could not load this profile</h1>
			<p>Check your connection and try again.</p>
		</section>
	{:else if !data}
		<section class="missing">
			<h1>Host not found</h1>
			<p>This host has no public campaigns yet, or the link is wrong.</p>
			<Button href={resolve('/discover')}>Browse campaigns</Button>
		</section>
	{:else}
		{@const p = data.profile}
		<section class="intro">
			<div class="face">
				<Avatar
					name={p.displayName}
					src={p.avatarUrl}
					kind={p.kind}
					verified={p.verified}
					size={112}
				/>
				{#if p.verified}
					<span class="tick" title="ID checked by ChipIn">
						<svg viewBox="0 0 16 16" aria-hidden="true"><path d="m3.5 8.2 3 3 6-6.2" /></svg>
					</span>
				{/if}
			</div>
			<h1>{p.displayName}</h1>
			<p class="kind">
				{p.kind === 'organisation' ? 'Community group' : 'Host'}{since
					? ` · On ChipIn since ${since}`
					: ''}
			</p>
			{#if p.verified}
				<p class="verified">
					<svg viewBox="0 0 24 24" aria-hidden="true"
						><path d="M12 3 4.5 6v5.5c0 4.6 3.2 8.2 7.5 9.5 4.3-1.3 7.5-4.9 7.5-9.5V6L12 3Z" /><path
							d="m9 12 2 2 4-4"
						/></svg
					>
					Verified host · ID checked by ChipIn
				</p>
			{/if}
			{#if p.bio}
				<p class="bio">{p.bio}</p>
			{/if}
			<div class="actions">
				<Button variant="secondary" size="md" onclick={share}>Share profile</Button>
			</div>
			{#if shareNote}<p class="note" role="status">{shareNote}</p>{/if}
		</section>

		<dl class="stats">
			<div>
				<dt>Confirmed by host</dt>
				<dd class="tabular">{money.format(p.raisedCents / 100)}</dd>
			</div>
			<div>
				<dt>Campaigns</dt>
				<dd class="tabular">{p.campaignCount}</dd>
			</div>
			<div>
				<dt>ID check</dt>
				<dd>{p.verified ? 'Passed' : 'Not yet'}</dd>
			</div>
		</dl>

		<section class="campaigns" aria-labelledby="campaigns-heading">
			<h2 id="campaigns-heading" class="visually-hidden">Campaigns</h2>
			<div class="tabs" role="tablist" aria-label="Campaigns">
				<button
					type="button"
					role="tab"
					aria-selected={tab === 'live'}
					onclick={() => (tab = 'live')}>Open ({open.length})</button
				>
				<button
					type="button"
					role="tab"
					aria-selected={tab === 'finished'}
					onclick={() => (tab = 'finished')}>Finished ({finished.length})</button
				>
			</div>
			{#if shown.length === 0}
				<p class="empty">
					{tab === 'live' ? 'No open campaigns right now.' : 'No finished campaigns yet.'}
				</p>
			{:else}
				<div class="card-grid">
					{#each shown as c (c.slug)}
						<CampaignCard
							title={c.title}
							category={c.category}
							location={c.location}
							image={c.coverImage}
							imageAlt={c.coverAlt}
							received={c.received}
							goal={c.goal}
							href={hrefFor(c)}
						/>
					{/each}
				</div>
			{/if}
		</section>

		<p class="fine">
			A verified badge means ChipIn checked who this host is. It does not mean ChipIn checked how
			money is used. Give to people and causes you trust.
			{#if !live}Prototype hosts and totals are fictional.{/if}
		</p>
	{/if}
</main>

<SiteFooter />

<style>
	.page {
		max-width: 980px;
		padding-block: var(--space-6) var(--space-9);
	}

	.intro {
		display: grid;
		justify-items: center;
		text-align: center;
	}

	.face {
		position: relative;
		margin-top: var(--space-3);
	}

	.tick {
		position: absolute;
		right: -2px;
		bottom: 4px;
		display: grid;
		width: 32px;
		height: 32px;
		place-items: center;
		border-radius: 50%;
		background: var(--aqua);
		box-shadow: 0 0 0 3px var(--paper);
	}

	.tick svg {
		width: 16px;
		height: 16px;
		fill: none;
		stroke: white;
		stroke-linecap: round;
		stroke-linejoin: round;
		stroke-width: 2.4;
	}

	h1 {
		margin: var(--space-5) 0 var(--space-1);
		font-size: var(--text-2xl);
	}

	.kind {
		margin: 0;
		color: var(--ink-60);
		font-size: var(--text-sm);
	}

	.verified {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		margin: var(--space-3) 0 0;
		padding: 5px 12px 5px 8px;
		border-radius: var(--radius-full);
		color: var(--aqua-deep);
		background: var(--aqua-tint);
		font-size: var(--text-sm);
		font-weight: 700;
	}

	.verified svg {
		width: 16px;
		height: 16px;
		fill: none;
		stroke: currentColor;
		stroke-linecap: round;
		stroke-linejoin: round;
		stroke-width: 2;
	}

	.bio {
		max-width: 52ch;
		margin: var(--space-4) 0 0;
		color: #24403e;
		font-size: var(--text-md);
		line-height: 1.6;
		white-space: pre-line;
	}

	.actions {
		margin-top: var(--space-5);
	}

	.note {
		margin: var(--space-2) 0 0;
		color: var(--ink-60);
		font-size: var(--text-sm);
	}

	.stats {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		max-width: 560px;
		margin: var(--space-6) auto 0;
		border: 1px solid var(--line);
		border-radius: 18px;
		background: var(--surface);
	}

	.stats div {
		padding: 14px var(--space-2);
		text-align: center;
	}

	.stats div + div {
		border-left: 1px solid var(--paper-2);
	}

	dt {
		color: var(--ink-60);
		font-size: var(--text-xs);
	}

	dd {
		margin: 2px 0 0;
		font-family: var(--font-display);
		font-size: var(--text-lg);
		font-weight: 700;
	}

	.campaigns {
		margin-top: var(--space-7);
	}

	.tabs {
		display: flex;
		gap: 22px;
		margin-bottom: var(--space-5);
		border-bottom: 1px solid var(--line);
	}

	.tabs button {
		min-height: var(--control-md);
		margin-bottom: -1px;
		padding: 0;
		border: 0;
		border-bottom: 3px solid transparent;
		color: var(--ink-60);
		background: none;
		font-size: var(--text-base);
		font-weight: 600;
		cursor: pointer;
		transition:
			color var(--dur-fast) var(--ease),
			border-color var(--dur-fast) var(--ease);
	}

	.tabs button:hover {
		color: var(--ink);
		border-bottom-color: var(--line);
	}

	.tabs button[aria-selected='true'] {
		border-bottom-color: var(--gold);
		color: var(--ink);
		font-weight: 700;
	}

	.empty,
	.lede {
		color: var(--ink-60);
	}

	.fine {
		max-width: 60ch;
		margin: var(--space-7) auto 0;
		color: var(--ink-60);
		font-size: var(--text-xs);
		text-align: center;
	}

	.missing {
		max-width: 40rem;
		padding: var(--space-8) 0;
	}
</style>
