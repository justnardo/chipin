<script lang="ts">
	/**
	 * Compact "Organiser & trust" card shown below the campaign story.
	 *
	 * Gives donors — especially on mobile — an immediate place to confirm who is
	 * behind the fundraiser, see verification and bank-name match badges, and
	 * reach ChipIn's trust guide or support team without scrolling back up.
	 */
	import { resolve } from '$app/paths';
	import Avatar from './Avatar.svelte';
	import VerifiedBadge from './VerifiedBadge.svelte';

	let {
		hostName,
		hostAvatar = '',
		hostKind = 'person',
		hostVerified = false,
		hostVerifiedKind = 'person',
		bankMatched = false,
		location,
		profileHref = '',
		cohostNames = []
	}: {
		hostName: string;
		hostAvatar?: string;
		hostKind?: 'person' | 'organisation';
		hostVerified?: boolean;
		hostVerifiedKind?: 'person' | 'organisation';
		bankMatched?: boolean;
		location: string;
		profileHref?: string;
		cohostNames?: string[];
	} = $props();
</script>

<section class="org-card" aria-labelledby="organizer-heading">
	<div class="head">
		<p class="eyebrow">Organiser</p>
		<h2 id="organizer-heading">Who is behind this fundraiser</h2>
	</div>

	<div class="person-row">
		<Avatar
			name={hostName}
			src={hostAvatar}
			kind={hostKind}
			verified={hostVerified}
			size={56}
			surface="var(--surface)"
		/>
		<div class="person-meta">
			<p class="person-name">
				{#if profileHref}
					<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- caller resolves href -->
					<a href={profileHref}>{hostName}</a>
				{:else}
					<strong>{hostName}</strong>
				{/if}
			</p>
			<p class="person-sub">
				Organiser · {location}
				{#if cohostNames.length > 0}
					<span class="cohosts">
						· Co-hosted with {cohostNames.join(', ').replace(/, ([^,]*)$/, ' and $1')}
					</span>
				{/if}
			</p>
		</div>

		{#if hostVerified}
			<div class="badge-wrap">
				<VerifiedBadge size="sm" kind={hostVerifiedKind} {bankMatched} />
			</div>
		{/if}
	</div>

	<p class="trust-note">
		Transfers go straight from your Bahamian bank to the organiser’s {bankMatched
			? 'reviewed'
			: 'listed'} account. ChipIn never holds or pools funds, and charges 0% platform fees.
	</p>

	<div class="actions">
		<a class="action-pill" href={resolve('/trust')}>How verification works</a>
		<a class="action-pill quiet" href={resolve('/contact')}>Contact ChipIn</a>
	</div>
</section>

<style>
	.org-card {
		display: grid;
		gap: var(--space-4);
		padding: clamp(22px, 3vw, 30px);
		border: 1px solid var(--line);
		border-radius: var(--radius-lg);
		background: var(--surface);
		box-shadow: var(--shadow-sm);
	}

	.head {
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
		font-size: clamp(1.25rem, 2.1vw, 1.45rem);
		letter-spacing: -0.02em;
	}

	.person-row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 14px;
		padding: 16px 18px;
		border: 1px solid var(--line);
		border-radius: var(--radius-md);
		background: var(--paper);
	}

	.person-meta {
		display: grid;
		gap: 3px;
		flex: 1 1 200px;
		min-width: 0;
	}

	.person-name {
		margin: 0;
		font-family: var(--font-display);
		font-size: var(--text-lg);
		font-weight: 800;
		line-height: 1.2;
	}

	.person-name a {
		color: var(--ink);
		text-decoration: none;
	}

	.person-name a:hover {
		color: var(--aqua-deep);
		text-decoration: underline;
		text-underline-offset: 3px;
	}

	.person-sub {
		margin: 0;
		color: var(--ink-60);
		font-size: var(--text-sm);
		line-height: 1.45;
	}

	.cohosts {
		color: var(--ink-60);
	}

	.badge-wrap {
		flex: none;
	}

	.trust-note {
		margin: 0;
		color: var(--ink-60);
		font-size: var(--text-sm);
		line-height: 1.55;
	}

	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: 10px;
	}

	.action-pill {
		display: inline-flex;
		min-height: 40px;
		align-items: center;
		justify-content: center;
		padding: 0 18px;
		border: 1px solid var(--border);
		border-radius: var(--radius-full);
		background: var(--paper);
		color: var(--aqua-deep);
		font-size: var(--text-sm);
		font-weight: 700;
		text-decoration: none;
		transition:
			border-color var(--dur-fast) var(--ease),
			background-color var(--dur-fast) var(--ease);
	}

	.action-pill:hover {
		border-color: var(--aqua);
		background: var(--aqua-tint);
	}

	.action-pill.quiet {
		color: var(--ink-60);
	}

	.action-pill.quiet:hover {
		color: var(--ink);
		background: var(--paper-2);
		border-color: var(--border-strong);
	}
</style>
