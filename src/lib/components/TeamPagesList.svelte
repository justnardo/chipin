<script lang="ts">
	/**
	 * Campaign page: the supporters fundraising for it, most raised first, and
	 * an invitation to start your own page.
	 */
	import { resolve } from '$app/paths';
	import Avatar from '#lib/components/Avatar.svelte';
	import type { TeamPage } from '#lib/data/index.ts';
	import { formatGoal } from '#lib/prototype/campaigns.ts';

	let { pages, campaignSlug, open }: { pages: TeamPage[]; campaignSlug: string; open: boolean } =
		$props();

	const shown = $derived(pages.filter((p) => !p.hidden).slice(0, 6));
	const pct = (p: TeamPage) =>
		p.goalCents > 0 ? Math.min(100, Math.round((p.raisedCents / p.goalCents) * 100)) : 0;
</script>

<section class="teams" aria-labelledby="teams-heading">
	<p class="eyebrow">Team fundraising</p>
	<h2 id="teams-heading">
		{shown.length ? 'People raising money for this' : 'Raise money for this with your people'}
	</h2>

	{#if shown.length}
		<ul>
			{#each shown as p (p.id)}
				<li>
					<a class="row" href={resolve('/t/[slug]', { slug: p.slug })}>
						<Avatar name={p.displayName} src={p.avatarUrl} size={44} surface="var(--surface)" />
						<span class="text">
							<strong>{p.title}</strong>
							<span class="meta"
								>{p.displayName} · {formatGoal(p.raisedCents)} of {formatGoal(p.goalCents)}</span
							>
							<span class="bar" aria-hidden="true"><span style:width="{pct(p)}%"></span></span>
						</span>
					</a>
				</li>
			{/each}
		</ul>
	{/if}

	{#if open}
		<div class="invite">
			<span class="coins" aria-hidden="true"><span></span><span></span><span></span></span>
			<p>
				<strong>Start your own page for it.</strong> Share it with your church, your job, your family
				abroad. Every gift goes straight to the host.
			</p>
			<a class="primary" href={resolve('/c/[slug]/team/new', { slug: campaignSlug })}
				>Start a team page</a
			>
		</div>
	{/if}
</section>

<style>
	.teams {
		margin-top: var(--space-8);
		padding-top: var(--space-7);
		border-top: 1px solid var(--line);
	}

	h2 {
		margin: 0 0 var(--space-5);
	}

	ul {
		display: grid;
		gap: var(--space-3);
		margin: 0 0 var(--space-5);
		padding: 0;
		list-style: none;
	}

	.row {
		display: flex;
		align-items: center;
		gap: 14px;
		padding: var(--space-3) var(--space-4);
		border: 1px solid var(--line);
		border-radius: var(--radius-lg);
		color: var(--ink);
		background: var(--surface);
		text-decoration: none;
		transition:
			border-color var(--dur-fast) var(--ease),
			background-color var(--dur-fast) var(--ease);
	}

	.row:hover {
		border-color: var(--aqua);
		background: var(--aqua-tint);
	}

	.text {
		display: grid;
		min-width: 0;
		flex: 1;
		gap: 3px;
	}

	.text strong {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.meta {
		color: var(--ink-60);
		font-size: var(--text-sm);
	}

	.bar {
		height: 6px;
		margin-top: 4px;
		overflow: hidden;
		border-radius: var(--radius-full);
		background: var(--paper-2);
	}

	.bar span {
		display: block;
		height: 100%;
		border-radius: inherit;
		background: linear-gradient(90deg, var(--aqua-deep), var(--aqua));
	}

	.invite {
		display: grid;
		gap: var(--space-3);
		padding: var(--space-5);
		border-radius: var(--radius-lg);
		background: var(--ink);
		color: var(--paper);
	}

	.invite p {
		margin: 0;
		color: var(--on-ink-soft);
	}

	.invite strong {
		color: var(--paper);
	}

	.invite .primary {
		justify-self: start;
	}

	/* Three coins dropping in, one after another: many hands, one pot. */
	.coins {
		display: flex;
		gap: 6px;
	}

	.coins span {
		width: 22px;
		height: 22px;
		border-radius: 50%;
		background: radial-gradient(circle at 35% 30%, #ffd66b, var(--gold) 60%, var(--gold-deep));
		animation: drop 1.6s var(--ease) infinite;
	}

	.coins span:nth-child(2) {
		animation-delay: 0.18s;
	}

	.coins span:nth-child(3) {
		animation-delay: 0.36s;
	}

	@keyframes drop {
		0%,
		60%,
		100% {
			transform: translateY(0);
		}
		30% {
			transform: translateY(-8px);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.coins span {
			animation: none;
		}
	}
</style>
