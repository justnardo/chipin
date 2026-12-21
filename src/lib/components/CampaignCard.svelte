<script lang="ts">
	/**
	 * A campaign in a grid: the photo, where it is, the cause, who is behind it,
	 * and how far along it is. The host's face is on the card because people give
	 * to people; the gold "Verified host" chip only appears when ChipIn checked
	 * their ID.
	 */
	import Avatar from './Avatar.svelte';
	import ProgressCoinBar from './ProgressCoinBar.svelte';
	import StatusChip from './StatusChip.svelte';
	import { categoryLabel } from '#lib/categories.ts';
	import { deadlineLabel } from '#lib/deadline.ts';

	let {
		title,
		category,
		location,
		image,
		imageAlt,
		received,
		goal,
		href,
		hostName = '',
		hostAvatar = '',
		hostKind = 'person',
		hostVerified = false,
		hostVerifiedKind = 'person',
		endsAt = undefined,
		example = false
	}: {
		title: string;
		category: string;
		location: string;
		image: string;
		imageAlt: string;
		received: number;
		goal: number;
		href?: string;
		hostName?: string;
		hostAvatar?: string;
		hostKind?: 'person' | 'organisation';
		hostVerified?: boolean;
		/** Reviewer-controlled verification tier (never derived from editable profile kind). */
		hostVerifiedKind?: 'person' | 'organisation';
		/** When giving closes, if the host set an end date. */
		endsAt?: string;
		/** A labelled showcase example: no link, no deadline, an "Example" ribbon. */
		example?: boolean;
	} = $props();

	const deadline = $derived(deadlineLabel(endsAt));

	// href arrives already resolved by the caller; see discover/+page.svelte.

	const money = new Intl.NumberFormat('en-BS', {
		style: 'currency',
		currency: 'BSD',
		maximumFractionDigits: 0
	});
	const percent = $derived(goal > 0 ? Math.min(100, Math.round((received / goal) * 100)) : 0);
</script>

<article
	class="card flush"
	class:example
	aria-label={example ? `Example fundraiser: ${title}` : undefined}
>
	<div class="image-wrap">
		<!--
			The square source keeps the whole height of the original scene; the 4:3
			window trims a quarter of it, and `object-position` decides which quarter.
			These two attributes are the source's nominal dimensions — the wrapper's
			aspect-ratio is what actually reserves the space, so there is no shift.
		-->
		<img src={image} alt={imageAlt} loading="lazy" width="832" height="832" />
		<StatusChip label={categoryLabel(category)} tone="active" />
		{#if example}
			<span class="example-tag">Example</span>
		{:else if hostVerified}
			<span class="verified" class:org={hostVerifiedKind === 'organisation'}>
				<svg viewBox="0 0 16 16" aria-hidden="true"
					><circle cx="8" cy="8" r="7" /><path d="m4.9 8.2 2.1 2.1 4.1-4.3" /></svg
				>
				{hostVerifiedKind === 'organisation' ? 'Verified organisation' : 'Verified host'}
			</span>
		{/if}
	</div>
	<div class="body">
		<p class="location">{location}</p>
		<h3>
			{#if href}
				<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- resolved by the caller -->
				<a {href}>{title}</a>
			{:else}
				{title}
			{/if}
		</h3>
		{#if hostName}
			<p class="host">
				<Avatar
					name={hostName}
					src={hostAvatar}
					kind={hostKind}
					size={26}
					verified={hostVerified}
					surface="var(--surface)"
				/>
				<span>by <strong>{hostName}</strong></span>
			</p>
		{/if}
		<div class="progress-block">
			<ProgressCoinBar {received} {goal} showLabel={false} />
			<p class="figures">
				<span><strong>{money.format(received)}</strong> of {money.format(goal)}</span>
				<span class="pct">{percent}%</span>
			</p>
			{#if example}
				<p class="example-note">Example only · not accepting gifts</p>
			{:else if deadline}
				<p class="deadline" class:ended={deadline === 'Ended'}>
					<svg viewBox="0 0 24 24" aria-hidden="true"
						><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></svg
					>
					{deadline}
				</p>
			{/if}
		</div>
	</div>
</article>

<style>
	.card {
		display: flex;
		height: 100%;
		min-width: 0;
		flex-direction: column;
		border: 1px solid var(--line);
		border-radius: var(--radius-lg);
		background: var(--surface);
		overflow: hidden;
		transition:
			transform var(--dur-fast) var(--ease),
			box-shadow var(--dur-fast) var(--ease),
			border-color var(--dur-fast) var(--ease);
	}

	.card:hover {
		border-color: var(--aqua);
		box-shadow: var(--shadow-md);
		transform: translateY(-3px);
	}

	.image-wrap {
		position: relative;
		/*
		 * 4:3 rather than the mockup's 3:2. The supplied sources are 3:2, and a 3:2
		 * window on the square crop would throw away a third of the scene height —
		 * exactly where the faces are. 4:3 keeps three quarters of it and still
		 * reads as a wide card.
		 */
		aspect-ratio: 4 / 3;
		background: var(--paper-2);
		overflow: hidden;
	}

	img {
		width: 100%;
		height: 100%;
		object-fit: cover;
		/* Biased slightly below centre: people, tables, and storybooks sit in the
		   middle-to-lower two-thirds of these scenes while ceilings and sky occupy the top. */
		object-position: center 58%;
		transition: transform 320ms var(--ease);
	}

	.card:hover img {
		transform: scale(1.025);
	}

	.image-wrap :global(.chip) {
		position: absolute;
		top: var(--space-3);
		left: var(--space-3);
		border: 1px solid rgb(255 255 255 / 65%);
		box-shadow: 0 1px 4px rgb(12 27 26 / 14%);
	}

	.verified {
		position: absolute;
		top: var(--space-3);
		right: var(--space-3);
		display: inline-flex;
		align-items: center;
		gap: 5px;
		padding: 4px 10px 4px 6px;
		border-radius: var(--radius-full);
		color: var(--ink);
		background: var(--gold-tint);
		box-shadow: 0 1px 4px rgb(12 27 26 / 14%);
		font-size: var(--text-xs);
		font-weight: 700;
	}

	.example-tag {
		position: absolute;
		top: var(--space-3);
		right: var(--space-3);
		padding: 5px 12px;
		border-radius: var(--radius-full);
		color: var(--surface);
		background: var(--ink);
		box-shadow: 0 1px 4px rgb(12 27 26 / 20%);
		font-size: var(--text-xs);
		font-weight: 800;
		letter-spacing: 0.06em;
		text-transform: uppercase;
	}

	.example-note {
		margin: var(--space-2) 0 0;
		color: var(--ink-60);
		font-size: var(--text-xs);
		font-weight: 700;
	}

	/* Examples are not links, so they do not lift or zoom like a real card. */
	.card.example:hover {
		border-color: var(--line);
		box-shadow: none;
		transform: none;
	}

	.card.example:hover img {
		transform: none;
	}

	.verified svg {
		width: 16px;
		height: 16px;
	}

	.verified circle {
		fill: var(--gold);
	}

	.verified path {
		fill: none;
		stroke: var(--ink);
		stroke-linecap: round;
		stroke-linejoin: round;
		stroke-width: 1.8;
	}

	.body {
		display: flex;
		flex: 1;
		flex-direction: column;
		padding: var(--space-5);
	}

	.location {
		margin-bottom: var(--space-2);
		color: var(--aqua-deep);
		font-size: var(--text-xs);
		font-weight: 700;
		letter-spacing: 0.06em;
		text-transform: uppercase;
	}

	h3 {
		margin-bottom: var(--space-3);
		font-size: var(--text-lg);
	}

	h3 a {
		color: inherit;
		text-decoration: none;
	}

	h3 a::after {
		position: absolute;
		content: '';
		inset: 0;
	}

	.card:has(h3 a) {
		position: relative;
	}

	.card:has(h3 a):hover h3 a {
		color: var(--aqua-deep);
	}

	.host {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		margin: 0 0 var(--space-5);
		color: var(--ink-60);
		font-size: var(--text-sm);
	}

	.host strong {
		color: var(--ink);
		font-weight: 600;
	}

	.progress-block {
		margin-top: auto;
	}

	.figures {
		display: flex;
		justify-content: space-between;
		gap: var(--space-3);
		margin: var(--space-1) 0 0;
		color: var(--ink-60);
		font-size: var(--text-sm);
	}

	.figures strong {
		color: var(--ink);
	}

	.deadline {
		display: flex;
		align-items: center;
		gap: 4px;
		margin: var(--space-2) 0 0;
		color: var(--ink);
		font-size: var(--text-xs);
		font-weight: 700;
	}

	.deadline.ended {
		color: var(--status-dispute);
	}

	.deadline svg {
		width: 14px;
		height: 14px;
		fill: none;
		stroke: currentColor;
		stroke-linecap: round;
		stroke-width: 2;
	}

	.pct {
		color: var(--aqua-deep);
		font-weight: 700;
	}
</style>
