<script lang="ts">
	/**
	 * "People are already helping": a calm, cohesive list of recent supporters.
	 *
	 * Uses a unified ChipIn aqua palette for every supporter avatar (initials for
	 * named donors, minimal person icon for anonymous neighbours) so the list
	 * reads as one polished system rather than a clash of unrelated colours.
	 */
	import Avatar from '#lib/components/Avatar.svelte';
	import { isAnonymous } from '#lib/avatar.ts';

	type Gift = {
		name: string;
		/** Whole Bahamian dollars. */
		amount: number;
		when: string;
		/** True once the host has marked it received. */
		confirmed?: boolean;
	};

	let {
		gifts,
		/** All gifts so far, when known; the list shows only the latest. */
		total = undefined,
		note = ''
	}: { gifts: Gift[]; total?: number; note?: string } = $props();

	let sortBy = $state<'recent' | 'largest'>('recent');

	const money = new Intl.NumberFormat('en-BS', {
		style: 'currency',
		currency: 'BSD',
		maximumFractionDigits: 0
	});

	const shown = $derived(
		gifts.map((g, idx) => ({
			...g,
			idx,
			label: isAnonymous(g.name) ? 'A neighbour' : g.name
		}))
	);

	const ordered = $derived(
		sortBy === 'largest' ? [...shown].sort((a, b) => b.amount - a.amount) : shown
	);

	const named = $derived(
		shown.filter((g) => !isAnonymous(g.name)).map((g) => g.label.split(' ')[0])
	);
	const count = $derived(total ?? gifts.length);

	const summary = $derived.by(() => {
		const others = count - Math.min(named.length, 2);
		if (named.length === 0)
			return `${count} ${count === 1 ? 'neighbour has' : 'neighbours have'} chipped in`;
		if (named.length === 1 || others <= 0) return `${named.slice(0, 2).join(' and ')} chipped in`;
		return `${named.slice(0, 2).join(', ')} and ${others} ${others === 1 ? 'other' : 'others'} chipped in`;
	});
</script>

<section class="gifts" aria-labelledby="gifts-heading">
	<div class="head">
		<div class="head-copy">
			<p class="eyebrow">Recent chips</p>
			<h2 id="gifts-heading">People are already helping</h2>
		</div>

		{#if shown.length > 1}
			<div class="sort-tabs" role="group" aria-label="Sort recent gifts">
				<button
					type="button"
					class="sort-pill"
					class:active={sortBy === 'recent'}
					aria-pressed={sortBy === 'recent'}
					onclick={() => (sortBy = 'recent')}
				>
					Recent
				</button>
				<button
					type="button"
					class="sort-pill"
					class:active={sortBy === 'largest'}
					aria-pressed={sortBy === 'largest'}
					onclick={() => (sortBy = 'largest')}
				>
					Largest
				</button>
			</div>
		{/if}
	</div>

	<div class="summary-bar">
		<span class="summary-icon" aria-hidden="true">
			<svg viewBox="0 0 24 24">
				<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10Z" />
			</svg>
		</span>
		<div class="summary-text">
			<strong>{summary}</strong>
			<span>Every confirmed gift goes straight to the host · 0% platform fee</span>
		</div>
	</div>

	<ul class="gift-list">
		{#each ordered as g, rank (g.idx)}
			<li class:top-row={sortBy === 'largest' && rank === 0}>
				<Avatar name={g.name} size={40} uniform />
				<div class="who">
					<span class="donor-name">{g.label}</span>
					<span class="meta">
						<time>{g.when}</time>
						<span class="sep" aria-hidden="true">·</span>
						{#if g.confirmed}
							<span class="state ok">
								<svg viewBox="0 0 16 16" aria-hidden="true"><path d="m3.5 8.2 3 3 6-6.2" /></svg>
								Confirmed
							</span>
						{:else}
							<span class="state waiting">Awaiting confirmation</span>
						{/if}
					</span>
				</div>
				<span class="amount tabular">{money.format(g.amount)}</span>
			</li>
		{/each}
	</ul>

	{#if note}<p class="note">{note}</p>{/if}
</section>

<style>
	.gifts {
		display: grid;
		gap: var(--space-4);
		padding: clamp(22px, 3vw, 30px);
		border: 1px solid var(--line);
		border-radius: var(--radius-lg);
		background: var(--surface);
		box-shadow: var(--shadow-sm);
	}

	.head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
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

	.sort-tabs {
		display: inline-flex;
		padding: 3px;
		border: 1px solid var(--line);
		border-radius: var(--radius-full);
		background: var(--paper);
		gap: 2px;
	}

	.sort-pill {
		min-height: 32px;
		padding: 0 13px;
		border: none;
		border-radius: var(--radius-full);
		background: transparent;
		color: var(--ink-60);
		font: inherit;
		font-size: var(--text-xs);
		font-weight: 700;
		cursor: pointer;
		transition:
			background-color var(--dur-fast) var(--ease),
			color var(--dur-fast) var(--ease);
	}

	.sort-pill.active {
		background: var(--surface);
		color: var(--ink);
		box-shadow: 0 1px 2px rgb(12 27 26 / 8%);
	}

	/* ---- Clean summary strip ---- */
	.summary-bar {
		display: flex;
		align-items: center;
		gap: 12px;
		padding: 13px 16px;
		border: 1px solid rgb(5 163 155 / 18%);
		border-radius: var(--radius-md);
		background: #f2f9f8;
	}

	.summary-icon {
		display: grid;
		width: 36px;
		height: 36px;
		flex: none;
		place-items: center;
		border-radius: 50%;
		background: var(--surface);
		border: 1px solid rgb(5 163 155 / 20%);
		color: var(--aqua-deep);
	}

	.summary-icon svg {
		width: 17px;
		height: 17px;
		fill: none;
		stroke: currentColor;
		stroke-width: 2;
		stroke-linecap: round;
		stroke-linejoin: round;
	}

	.summary-text {
		display: grid;
		gap: 2px;
		min-width: 0;
	}

	.summary-text strong {
		font-size: var(--text-sm);
		color: var(--ink);
		line-height: 1.3;
	}

	.summary-text span {
		color: var(--ink-60);
		font-size: var(--text-xs);
		line-height: 1.35;
	}

	/* ---- Clean donor rows ---- */
	.gift-list {
		display: grid;
		gap: 2px;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.gift-list li {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr) auto;
		align-items: center;
		gap: 14px;
		padding: 12px 10px;
		border-radius: var(--radius-md);
		transition: background-color var(--dur-fast) var(--ease);
	}

	.gift-list li:hover {
		background: var(--paper);
	}

	.gift-list li.top-row {
		background: #f2f9f8;
	}

	.who {
		display: grid;
		gap: 2px;
		min-width: 0;
	}

	.donor-name {
		font-size: var(--text-base);
		font-weight: 700;
		color: var(--ink);
		line-height: 1.25;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.meta {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 5px;
		color: var(--ink-60);
		font-size: var(--text-xs);
	}

	.sep {
		color: var(--border-strong);
	}

	.state {
		display: inline-flex;
		align-items: center;
		gap: 3px;
		font-weight: 600;
	}

	.state.ok {
		color: var(--status-received);
	}

	.state.ok svg {
		width: 12px;
		height: 12px;
		fill: none;
		stroke: currentColor;
		stroke-width: 2.4;
		stroke-linecap: round;
		stroke-linejoin: round;
	}

	.state.waiting {
		color: #8a5a00;
	}

	.amount {
		font-family: var(--font-display);
		font-size: var(--text-lg);
		font-weight: 800;
		color: var(--ink);
		white-space: nowrap;
	}

	.top-row .amount {
		color: var(--aqua-deep);
	}

	.note {
		margin: 0;
		padding-top: 12px;
		border-top: 1px solid var(--line);
		color: var(--ink-60);
		font-size: var(--text-xs);
		line-height: 1.5;
	}
</style>
