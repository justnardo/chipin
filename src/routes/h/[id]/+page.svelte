<script lang="ts">
	/**
	 * A host's public profile: a track record people can trust.
	 *
	 * Who they are and what they care about, badges they earned, every campaign
	 * (open and finished), and a timeline of what they have done in public.
	 * Donors are never on it: gifts stay between a donor and the host.
	 *
	 * Only hosts with at least one public campaign have a profile; anyone else
	 * gets the same "not found" as a bad link, so an id cannot be used to probe
	 * who has signed up.
	 */
	import { browser } from '$app/env';
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import Avatar from '#lib/components/Avatar.svelte';
	import Button from '#lib/components/Button.svelte';
	import CampaignCard from '#lib/components/CampaignCard.svelte';
	import FollowHost from '#lib/components/FollowHost.svelte';
	import ReportCampaign from '#lib/components/ReportCampaign.svelte';
	import ShareButtons from '#lib/components/ShareButtons.svelte';
	import SiteFooter from '#lib/components/SiteFooter.svelte';
	import SiteHeader from '#lib/components/SiteHeader.svelte';
	import { categoryInfo } from '#lib/categories.ts';
	import {
		dataMode,
		loadHostProfile,
		socialUrl,
		type ActivityItem,
		type BadgeId,
		type HostProfilePage,
		type Socials
	} from '#lib/data/index.ts';

	const live = dataMode === 'live';
	const id = $derived(page.params.id ?? '');

	let data = $state<HostProfilePage | null>(null);
	let loaded = $state(false);
	let failed = $state(false);
	let tab = $state<'live' | 'finished'>('live');
	let showAll = $state(false);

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
	// Land on whichever list has something in it.
	$effect(() => {
		if (data && open.length === 0 && finished.length > 0) tab = 'finished';
	});
	const shown = $derived(tab === 'live' ? open : finished);

	const since = $derived.by(() => {
		const d = data?.profile.memberSince ? new Date(data.profile.memberSince) : null;
		return d && !Number.isNaN(d.getTime())
			? d.toLocaleDateString('en-BS', { month: 'long', year: 'numeric' })
			: '';
	});

	function hrefFor(c: { slug: string; hasPage: boolean }) {
		return c.hasPage ? resolve('/c/[slug]', { slug: c.slug }) : undefined;
	}

	/** Five followers before the count shows: "0 followers" puts people off. */
	const FOLLOWERS_SHOWN_FROM = 5;

	const BADGES: Record<BadgeId, { name: string; line: string; icon: string; tone: string }> = {
		verified: {
			name: 'Verified host',
			line: 'ChipIn checked their ID',
			icon: 'M12 3 4.5 6v5.5c0 4.6 3.2 8.2 7.5 9.5 4.3-1.3 7.5-4.9 7.5-9.5V6L12 3Z M9 12l2 2 4-4',
			tone: 'aqua'
		},
		first_campaign: {
			name: 'First campaign',
			line: 'Launched on ChipIn',
			icon: 'M5 21V4 M5 4h11l-2 4 2 4H5',
			tone: 'gold'
		},
		goal_reached: {
			name: 'Goal reached',
			line: 'Hit a campaign goal',
			icon: 'M8 21h8 M12 17v4 M7 4h10v5a5 5 0 0 1-10 0V4Z M7 6H4v1a3 3 0 0 0 3 3 M17 6h3v1a3 3 0 0 1-3 3',
			tone: 'gold'
		},
		keeps_updated: {
			name: 'Keeps donors posted',
			line: 'Shared 3 or more updates',
			icon: 'M4 10v4h3l6 4V6l-6 4H4Z M16.5 9a4 4 0 0 1 0 6 M19 6.5a7.5 7.5 0 0 1 0 11',
			tone: 'aqua'
		},
		community_builder: {
			name: 'Community builder',
			line: 'Brought in co-hosts or team pages',
			icon: 'M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z M16 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z M2.5 20c.6-3.3 2.7-5 5.5-5s4.9 1.7 5.5 5 M13 15.4c.9-.3 1.9-.4 3-.4 2.8 0 4.9 1.7 5.5 5',
			tone: 'gold'
		}
	};

	function earnedOn(at: string): string {
		const d = new Date(at);
		return Number.isNaN(d.getTime())
			? ''
			: d.toLocaleDateString('en-BS', { month: 'short', year: 'numeric' });
	}

	const SOCIALS: Array<{ key: keyof Socials; label: string; icon: string }> = [
		{
			key: 'instagram',
			label: 'Instagram',
			icon: 'M7 3h10a4 4 0 0 1 4 4v10a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V7a4 4 0 0 1 4-4Z M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z M17.5 6.5v.01'
		},
		{
			key: 'facebook',
			label: 'Facebook',
			icon: 'M14 8h3V4h-3a4 4 0 0 0-4 4v3H7v4h3v6h4v-6h3l1-4h-4V8Z'
		},
		{
			key: 'tiktok',
			label: 'TikTok',
			icon: 'M14 3v11.5a3.5 3.5 0 1 1-3.5-3.5 M14 3c.5 2.8 2.3 4.5 5 4.8'
		},
		{
			key: 'website',
			label: 'Website',
			icon: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z M3 12h18 M12 3c2.5 2.5 3.5 5.5 3.5 9s-1 6.5-3.5 9c-2.5-2.5-3.5-5.5-3.5-9s1-6.5 3.5-9Z'
		}
	];

	const links = $derived(
		data
			? SOCIALS.map((s) => ({ ...s, href: socialUrl(s.key, data!.profile.socials[s.key]) })).filter(
					(s) => s.href
				)
			: []
	);

	const ACTIVITY_ICON: Record<ActivityItem['kind'], string> = {
		started: 'M5 21V4 M5 4h11l-2 4 2 4H5',
		milestone: 'M12 3a9 9 0 1 0 9 9 M12 7a5 5 0 1 0 5 5 M12 12l8-8',
		update: 'M4 10v4h3l6 4V6l-6 4H4Z M16.5 9a4 4 0 0 1 0 6',
		verified: 'M12 3 4.5 6v5.5c0 4.6 3.2 8.2 7.5 9.5 4.3-1.3 7.5-4.9 7.5-9.5V6L12 3Z M9 12l2 2 4-4',
		cohost:
			'M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z M2.5 20c.6-3.3 2.7-5 5.5-5s4.9 1.7 5.5 5 M18 8v6 M15 11h6'
	};

	function activityText(item: ActivityItem): string {
		switch (item.kind) {
			case 'started':
				return 'Started a campaign';
			case 'milestone':
				return item.pct === 100 ? 'Reached the goal' : `Reached ${item.pct}% of the goal`;
			case 'update':
				return `Posted an update: “${item.detail}”`;
			case 'verified':
				return 'Became a verified host';
			case 'cohost':
				return 'Joined a campaign as a co-host';
		}
	}

	function ago(at: string): string {
		const then = new Date(at).getTime();
		if (Number.isNaN(then)) return '';
		const days = Math.floor((Date.now() - then) / 86_400_000);
		if (days <= 0) return 'Today';
		if (days === 1) return 'Yesterday';
		if (days < 7) return `${days} days ago`;
		if (days < 30) return `${Math.floor(days / 7)} wk ago`;
		return new Date(at).toLocaleDateString('en-BS', {
			day: 'numeric',
			month: 'short',
			year: 'numeric'
		});
	}

	const activity = $derived(data?.activity ?? []);
	const visibleActivity = $derived(showAll ? activity : activity.slice(0, 6));
</script>

<svelte:head>
	<title>{data?.profile.displayName ?? 'Host'} | ChipIn</title>
	{#if data?.profile.tagline || data?.profile.bio}
		<meta name="description" content={data.profile.tagline || data.profile.bio} />
	{/if}
</svelte:head>

<SiteHeader />

<main class="page">
	{#if !loaded}
		<p class="shell lede" role="status">Loading…</p>
	{:else if failed}
		<section class="shell missing">
			<h1>Could not load this profile</h1>
			<p>Check your connection and try again.</p>
		</section>
	{:else if !data}
		<section class="shell missing">
			<h1>Host not found</h1>

			<p>This host has no public campaigns yet, or the link is wrong.</p>

			<Button href={resolve('/discover')}>Browse campaigns</Button>
		</section>
	{:else}
		{@const p = data.profile}
		<section class="hero" aria-labelledby="host-name">
			<div class="shell hero-grid">
				<div class="face">
					<Avatar
						name={p.displayName}
						src={p.avatarUrl}
						kind={p.kind}
						verified={p.verified}
						surface="var(--paper-2)"
						size={128}
					/>
				</div>

				<div class="who">
					<p class="kind">
						{p.kind === 'organisation' ? 'Community group' : 'Host'}{since
							? ` · On ChipIn since ${since}`
							: ''}
					</p>
					<h1 id="host-name">{p.displayName}</h1>
					{#if p.verified}
						<p class="verified">
							<svg viewBox="0 0 24 24" aria-hidden="true">
								<path d={BADGES.verified.icon}></path>
							</svg>
							Verified host · ID checked by ChipIn
						</p>
					{/if}
					{#if p.tagline}
						<p class="tagline">{p.tagline}</p>
					{/if}
					{#if p.causeTags.length}
						<ul class="causes" aria-label="Causes they care about">
							{#each p.causeTags as tag (tag)}
								{@const info = categoryInfo(tag)}
								<li class="tone-{info.tone}">
									<svg viewBox="0 0 24 24" aria-hidden="true"><path d={info.icon}></path></svg>
									{info.label}
								</li>
							{/each}
						</ul>
					{/if}
					<div class="actions">
						<FollowHost hostId={p.id} hostName={p.displayName} />
						<ShareButtons
							url={page.url.pathname}
							message={`${p.displayName} on ChipIn`}
							layout="inline"
						/>
					</div>
				</div>
			</div>
		</section>

		<div class="shell">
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
					<dt>Goals reached</dt>
					<dd class="tabular">{p.goalsReached}</dd>
				</div>
				{#if p.followerCount >= FOLLOWERS_SHOWN_FROM}
					<div>
						<dt>Followers</dt>
						<dd class="tabular">{p.followerCount}</dd>
					</div>
				{:else}
					<div>
						<dt>ID check</dt>
						<dd>{p.verified ? 'Passed' : 'Not yet'}</dd>
					</div>
				{/if}
			</dl>

			{#if p.badges.length}
				<section class="badges" aria-labelledby="badges-heading">
					<h2 id="badges-heading">Badges</h2>
					<ul>
						{#each p.badges as badge (badge.id)}
							{@const b = BADGES[badge.id]}
							<li class="badge tone-{b.tone}">
								<span class="medal" aria-hidden="true">
									<svg viewBox="0 0 24 24"><path d={b.icon}></path></svg>
								</span>
								<span class="badge-text">
									<strong>{b.name}</strong>
									<span>{b.line}</span>
									{#if earnedOn(badge.earnedAt)}<small>{earnedOn(badge.earnedAt)}</small>{/if}
								</span>
							</li>
						{/each}
					</ul>
				</section>
			{/if}

			<div class="columns">
				<section class="campaigns" aria-labelledby="campaigns-heading">
					<h2 id="campaigns-heading">Causes they have raised for</h2>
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
									endsAt={c.endsAt}
								/>
							{/each}
						</div>
					{/if}
				</section>

				<aside class="side">
					<section class="about" aria-labelledby="about-heading">
						<h2 id="about-heading">About</h2>
						{#if p.bio}
							<p class="bio">{p.bio}</p>
						{:else}
							<p class="bio muted">{p.displayName} has not written about themselves yet.</p>
						{/if}
						<ul class="facts">
							{#if since}<li>Joined {since}</li>{/if}
							<li>
								{p.campaignCount}
								{p.campaignCount === 1 ? 'campaign' : 'campaigns'} on ChipIn
							</li>
						</ul>
						{#if links.length}
							<p class="find">Find them on</p>
							<ul class="socials">
								{#each links as link (link.key)}
									<li>
										<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- external profile -->
										<a href={link.href} target="_blank" rel="noopener noreferrer nofollow">
											<svg viewBox="0 0 24 24" aria-hidden="true"><path d={link.icon}></path></svg>
											{link.label}
										</a>
									</li>
								{/each}
							</ul>
						{/if}
					</section>

					<section class="activity" aria-labelledby="activity-heading">
						<h2 id="activity-heading">Activity</h2>
						{#if activity.length === 0}
							<p class="muted">Nothing yet.</p>
						{:else}
							<ol>
								{#each visibleActivity as item, i (i)}
									<li class="kind-{item.kind}">
										<span class="dot" aria-hidden="true">
											<svg viewBox="0 0 24 24"><path d={ACTIVITY_ICON[item.kind]}></path></svg>
										</span>
										<div class="what">
											<p>{activityText(item)}</p>
											{#if item.slug}
												<a href={resolve('/c/[slug]', { slug: item.slug })}>{item.title}</a>
											{/if}
											<span class="when">
												<time datetime={item.at}>{ago(item.at)}</time>
												{#if item.slug && live}
													<span class="report" title="Report this campaign"
														><ReportCampaign slug={item.slug} /></span
													>
												{/if}
											</span>
										</div>
									</li>
								{/each}
							</ol>
							{#if activity.length > 6}
								<button type="button" class="more" onclick={() => (showAll = !showAll)}>
									{showAll ? 'Show less' : `Show ${activity.length - 6} more`}
								</button>
							{/if}
						{/if}
					</section>
				</aside>
			</div>

			<p class="fine">
				Badges and activity come from what this host has done on ChipIn, never from payment. A
				verified badge means ChipIn checked who this host is, not how money is used. Give to people
				and causes you trust.
				{#if !live}Prototype hosts and totals are fictional.{/if}
			</p>
		</div>
	{/if}
</main>

<SiteFooter />

<style>
	.page {
		padding-bottom: var(--space-9);
	}

	.lede,
	.missing {
		padding-block: var(--space-7);
		text-align: center;
	}

	/* ---- Hero ------------------------------------------------------------- */
	.hero {
		padding: var(--space-7) 0 var(--space-6);
		background:
			radial-gradient(700px 260px at 85% 0%, rgb(5 163 155 / 12%), transparent 70%),
			radial-gradient(500px 220px at 0% 100%, rgb(242 176 30 / 12%), transparent 70%),
			var(--paper-2);
	}

	.hero-grid {
		display: grid;
		justify-items: center;
		gap: var(--space-4);
		text-align: center;
	}

	.who {
		display: grid;
		justify-items: center;
		gap: 8px;
		max-width: 640px;
	}

	.kind {
		margin: 0;
		color: var(--ink-60);
		font-size: var(--text-sm);
		font-weight: 600;
	}

	h1 {
		margin: 0;
		font-size: clamp(2rem, 6vw, 3rem);
		line-height: 1.02;
		letter-spacing: -0.03em;
	}

	.verified {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		margin: 2px 0 0;
		padding: 5px 12px;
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

	.tagline {
		margin: 6px 0 0;
		font-family: var(--font-display);
		font-size: clamp(1.15rem, 2.6vw, 1.45rem);
		font-weight: 700;
		line-height: 1.25;
	}

	.causes {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: 8px;
		margin: 6px 0 0;
		padding: 0;
		list-style: none;
	}

	.causes li {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		padding: 6px 12px 6px 9px;
		border-radius: var(--radius-full);
		background: var(--surface);
		font-size: var(--text-sm);
		font-weight: 700;
		box-shadow: inset 0 0 0 1px var(--line);
	}

	.causes svg,
	.medal svg,
	.dot svg,
	.socials svg {
		fill: none;
		stroke: currentColor;
		stroke-linecap: round;
		stroke-linejoin: round;
		stroke-width: 1.8;
	}

	.causes svg {
		width: 18px;
		height: 18px;
		color: var(--aqua-deep);
	}

	.actions {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: center;
		gap: 10px;
		margin-top: var(--space-3);
	}

	@media (min-width: 820px) {
		.hero-grid {
			grid-template-columns: auto minmax(0, 1fr);
			align-items: center;
			justify-items: start;
			gap: var(--space-6);
			text-align: left;
		}

		.who {
			justify-items: start;
		}

		.causes,
		.actions {
			justify-content: flex-start;
		}
	}

	/* ---- Stats ------------------------------------------------------------ */
	.stats {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		margin: calc(var(--space-5) * -1) 0 0;
		overflow: hidden;
		border: 1px solid var(--line);
		border-radius: 20px;
		background: var(--surface);
		box-shadow: 0 10px 30px rgb(12 27 26 / 6%);
		position: relative;
	}

	.stats div {
		padding: 16px var(--space-3);
		text-align: center;
	}

	.stats div:nth-child(odd) {
		border-right: 1px solid var(--paper-2);
	}

	.stats div:nth-child(-n + 2) {
		border-bottom: 1px solid var(--paper-2);
	}

	dt {
		color: var(--ink-60);
		font-size: var(--text-xs);
		font-weight: 600;
	}

	dd {
		margin: 4px 0 0;
		font-family: var(--font-display);
		font-size: var(--text-xl);
		font-weight: 700;
	}

	@media (min-width: 720px) {
		.stats {
			grid-template-columns: repeat(4, minmax(0, 1fr));
		}

		.stats div {
			border-bottom: 0 !important;
			border-right: 1px solid var(--paper-2);
		}

		.stats div:last-child {
			border-right: 0;
		}
	}

	h2 {
		margin: 0 0 var(--space-3);
		font-size: var(--text-xl);
	}

	/* ---- Badges ----------------------------------------------------------- */
	.badges {
		margin-top: var(--space-6);
	}

	.badges ul {
		display: grid;
		grid-auto-columns: minmax(220px, 1fr);
		grid-auto-flow: column;
		gap: var(--space-3);
		margin: 0;
		padding: 2px 0 8px;
		overflow-x: auto;
		list-style: none;
		scroll-snap-type: x mandatory;
		scrollbar-width: none;
	}

	.badge {
		display: flex;
		align-items: center;
		gap: 12px;
		padding: 12px 14px;
		border: 1px solid var(--line);
		border-radius: 18px;
		background: var(--surface);
		scroll-snap-align: start;
	}

	.medal {
		display: grid;
		width: 48px;
		height: 48px;
		flex: none;
		place-items: center;
		border-radius: 50%;
	}

	.medal svg {
		width: 24px;
		height: 24px;
	}

	.badge.tone-gold .medal {
		color: #8a5b00;
		background: var(--gold-tint);
		box-shadow: inset 0 0 0 2px var(--gold);
	}

	.badge.tone-aqua .medal {
		color: var(--aqua-deep);
		background: var(--aqua-tint);
		box-shadow: inset 0 0 0 2px var(--aqua);
	}

	.badge-text {
		display: grid;
		line-height: 1.25;
	}

	.badge-text strong {
		font-size: var(--text-base);
	}

	.badge-text span {
		color: var(--ink-60);
		font-size: var(--text-sm);
	}

	.badge-text small {
		color: var(--ink-60);
		font-size: var(--text-xs);
		font-weight: 600;
	}

	@media (min-width: 900px) {
		.badges ul {
			grid-auto-flow: row;
			grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
			margin: 0;
			padding: 0;
			overflow: visible;
		}
	}

	/* ---- Columns ---------------------------------------------------------- */
	.columns {
		display: grid;
		gap: var(--space-7);
		margin-top: var(--space-7);
	}

	@media (min-width: 980px) {
		.columns {
			grid-template-columns: minmax(0, 1fr) 340px;
			align-items: start;
		}
	}

	.tabs {
		display: flex;
		gap: var(--space-4);
		margin-bottom: var(--space-5);
		border-bottom: 1px solid var(--line);
	}

	.tabs button {
		min-height: var(--control-md);
		padding: 0;
		border: 0;
		border-bottom: 3px solid transparent;
		margin-bottom: -1px;
		color: var(--ink-60);
		background: none;
		font: inherit;
		font-size: var(--text-base);
		font-weight: 700;
		cursor: pointer;
		transition:
			color var(--dur-fast) var(--ease),
			border-color var(--dur-fast) var(--ease);
	}

	.tabs button:hover {
		color: var(--ink);
		border-bottom-color: var(--aqua);
	}

	.tabs button[aria-selected='true'] {
		border-bottom-color: var(--gold);
		color: var(--ink);
	}

	.empty,
	.muted {
		color: var(--ink-60);
	}

	.side {
		display: grid;
		gap: var(--space-6);
	}

	.about,
	.activity {
		padding: var(--space-5);
		border: 1px solid var(--line);
		border-radius: 20px;
		background: var(--surface);
	}

	.bio {
		margin: 0;
		line-height: 1.6;
		white-space: pre-line;
	}

	.facts {
		display: grid;
		gap: 4px;
		margin: var(--space-4) 0 0;
		padding: 0;
		color: var(--ink-60);
		font-size: var(--text-sm);
		list-style: none;
	}

	.find {
		margin: var(--space-4) 0 8px;
		font-size: var(--text-sm);
		font-weight: 700;
	}

	.socials {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.socials a {
		display: inline-flex;
		min-height: 40px;
		align-items: center;
		gap: 6px;
		padding: 0 12px;
		border: 1px solid var(--line);
		border-radius: var(--radius-full);
		color: var(--ink);
		font-size: var(--text-sm);
		font-weight: 700;
		text-decoration: none;
		transition:
			border-color var(--dur-fast) var(--ease),
			background-color var(--dur-fast) var(--ease),
			color var(--dur-fast) var(--ease);
	}

	.socials a:hover {
		border-color: var(--aqua-deep);
		color: var(--aqua-deep);
		background: var(--aqua-tint);
	}

	.socials svg {
		width: 18px;
		height: 18px;
	}

	/* ---- Activity timeline ---------------------------------------------- */
	.activity ol {
		position: relative;
		display: grid;
		gap: var(--space-4);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.activity ol::before {
		position: absolute;
		top: 8px;
		bottom: 8px;
		left: 17px;
		width: 2px;
		background: var(--paper-2);
		content: '';
	}

	.activity li {
		position: relative;
		display: grid;
		grid-template-columns: 36px minmax(0, 1fr);
		gap: 12px;
	}

	.dot {
		display: grid;
		width: 36px;
		height: 36px;
		place-items: center;
		border-radius: 50%;
		color: var(--aqua-deep);
		background: var(--aqua-tint);
		box-shadow: 0 0 0 4px var(--surface);
	}

	.kind-milestone .dot,
	.kind-verified .dot {
		color: #8a5b00;
		background: var(--gold-tint);
	}

	.dot svg {
		width: 18px;
		height: 18px;
	}

	.what p {
		margin: 6px 0 2px;
		font-size: var(--text-sm);
		font-weight: 700;
		line-height: 1.35;
	}

	.what a {
		color: var(--aqua-deep);
		font-size: var(--text-sm);
		font-weight: 600;
		text-decoration: none;
	}

	.what a:hover {
		color: var(--ink);
		text-decoration: underline;
		text-decoration-color: var(--gold);
		text-decoration-thickness: 2px;
	}

	.when {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 4px 12px;
		margin-top: 2px;
		color: var(--ink-60);
		font-size: var(--text-xs);
	}

	/* Just the flag: the words stay for screen readers, the timeline stays calm. */
	.report :global(.report-link) {
		min-height: 24px;
		min-width: 24px;
		justify-content: center;
		font-size: 0;
		text-decoration: none;
	}

	.report :global(.report-link svg) {
		width: 13px;
		height: 13px;
	}

	.more {
		margin-top: var(--space-4);
		padding: 0;
		border: 0;
		color: var(--aqua-deep);
		background: none;
		font: inherit;
		font-size: var(--text-sm);
		font-weight: 700;
		cursor: pointer;
	}

	.more:hover {
		color: var(--ink);
		text-decoration: underline;
		text-decoration-color: var(--gold);
		text-decoration-thickness: 2px;
	}

	.fine {
		max-width: 70ch;
		margin: var(--space-7) auto 0;
		color: var(--ink-60);
		font-size: var(--text-xs);
		text-align: center;
	}
</style>
