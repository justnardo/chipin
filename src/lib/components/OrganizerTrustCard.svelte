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
		cohostNames = [],
		beneficiaryName = '',
		beneficiaryRelation = ''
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
		beneficiaryName?: string;
		beneficiaryRelation?: string;
	} = $props();
</script>

<section class="org-card" aria-labelledby="organizer-heading">
	<div class="head">
		<p class="eyebrow">Organiser &amp; transparency</p>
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
			</p>
		</div>

		{#if hostVerified}
			<div class="badge-wrap">
				<VerifiedBadge size="sm" kind={hostVerifiedKind} {bankMatched} />
			</div>
		{/if}
	</div>

	{#if beneficiaryName.trim()}
		<div class="beneficiary-row">
			<span class="ben-icon" aria-hidden="true">
				<svg
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					stroke-width="2"
					stroke-linecap="round"
					stroke-linejoin="round"
				>
					<path
						d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"
					/>
				</svg>
			</span>
			<div class="ben-meta">
				<p class="ben-label">Beneficiary</p>
				<p class="ben-name">
					<strong>{beneficiaryName.trim()}</strong>
					{#if beneficiaryRelation.trim()}
						<span class="ben-rel">· {beneficiaryRelation.trim()}</span>
					{/if}
				</p>
			</div>
			<span class="ben-tag">Funds raised for</span>
		</div>
	{/if}

	{#if cohostNames.length > 0}
		<div class="cohost-strip" aria-label="Campaign co-hosts">
			<span class="cohost-label">Co-hosts helping verify transfers</span>
			<div class="cohost-pills">
				{#each cohostNames as name, idx (idx)}
					<span class="cohost-pill">{name}</span>
				{/each}
			</div>
		</div>
	{/if}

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

	.badge-wrap {
		flex: none;
	}

	.beneficiary-row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 12px;
		padding: 14px 18px;
		border: 1px solid #ead8ad;
		border-radius: var(--radius-md);
		background: linear-gradient(135deg, #fffaf0 0%, #f5fbfa 100%);
	}

	.ben-icon {
		display: grid;
		place-items: center;
		flex: none;
		width: 40px;
		height: 40px;
		border-radius: var(--radius-full);
		background: var(--gold-tint);
		color: #9a6400;
	}

	.ben-icon svg {
		width: 19px;
		height: 19px;
	}

	.ben-meta {
		display: grid;
		gap: 2px;
		flex: 1 1 180px;
		min-width: 0;
	}

	.ben-label {
		margin: 0;
		color: #8a5b00;
		font-size: 0.72rem;
		font-weight: 800;
		letter-spacing: 0.06em;
		text-transform: uppercase;
	}

	.ben-name {
		margin: 0;
		color: var(--ink);
		font-size: var(--text-sm);
		line-height: 1.35;
	}

	.ben-rel {
		color: var(--ink-60);
		font-weight: 600;
	}

	.ben-tag {
		flex: none;
		padding: 4px 11px;
		border-radius: var(--radius-full);
		background: var(--gold-tint);
		color: #7c5200;
		font-size: var(--text-xs);
		font-weight: 700;
	}

	.cohost-strip {
		display: grid;
		gap: 8px;
		padding: 12px 16px;
		border: 1px dashed var(--border);
		border-radius: var(--radius-md);
		background: var(--paper);
	}

	.cohost-label {
		color: var(--ink-60);
		font-size: var(--text-xs);
		font-weight: 700;
	}

	.cohost-pills {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}

	.cohost-pill {
		display: inline-flex;
		align-items: center;
		padding: 4px 12px;
		border: 1px solid #cce7e3;
		border-radius: var(--radius-full);
		background: var(--aqua-tint);
		color: var(--aqua-deep);
		font-size: var(--text-xs);
		font-weight: 700;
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
