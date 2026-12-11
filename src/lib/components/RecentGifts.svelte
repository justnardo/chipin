<script lang="ts">
	/**
	 * "People are already helping": the latest gifts, with faces.
	 *
	 * A row of overlapping faces says "you would not be the first" before
	 * anyone reads a name. Each gift shows whether the host has confirmed it,
	 * because a total that only moves on confirmation should not be undercut
	 * by a list that looks like settled money.
	 *
	 * Donors who chose not to show a name appear as "A neighbour" with the gold
	 * coin, never as a blank.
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

	<div class="crowd">
		<div class="faces" aria-hidden="true">
			{#each shown.slice(0, 5) as g (g.idx)}
				<span class="face"><Avatar name={g.name} size={34} surface="var(--paper)" /></span>
			{/each}
		</div>
		<p>{summary}</p>
	</div>

	<ul class="gift-list">
		{#each ordered as g (g.idx)}
			<li>
				<Avatar name={g.name} size={42} />
				<div class="who">
					<strong>{g.label}</strong>
					<span class="meta">
						<time>{g.when}</time>
						{#if g.confirmed}
							<span class="state ok">
								<svg viewBox="0 0 16 16" aria-hidden="true"><path d="m3.5 8.2 3 3 6-6.2" /></svg>
								Confirmed by host
							</span>
						{:else}
							<span class="state waiting">Waiting for host</span>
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
		padding: 0 12px;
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

	.crowd {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-3);
		padding: 12px 16px;
		border: 1px solid var(--line);
		border-radius: var(--radius-md);
		background: linear-gradient(135deg, #fbf9f3 0%, #f1f9f8 100%);
	}

	.faces {
		display: flex;
		padding-left: 8px;
	}

	.face {
		display: inline-flex;
		margin-left: -8px;
		border-radius: 50%;
		box-shadow: 0 0 0 2px #fbf9f3;
	}

	.crowd p {
		margin: 0;
		font-size: var(--text-sm);
		font-weight: 700;
		color: var(--ink);
	}

	.gift-list {
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.gift-list li {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr) auto;
		align-items: center;
		gap: 14px;
		padding: 14px 4px;
		border-bottom: 1px solid var(--line);
	}

	.gift-list li:last-child {
		padding-bottom: 4px;
		border-bottom: 0;
	}

	.who {
		display: grid;
		gap: 3px;
		min-width: 0;
	}

	.who strong {
		font-size: var(--text-base);
		line-height: 1.25;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.meta {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 4px 10px;
		color: var(--ink-60);
		font-size: var(--text-xs);
	}

	.state {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		padding: 2px 8px;
		border-radius: var(--radius-full);
		font-weight: 700;
	}

	.state.ok {
		background: var(--received-tint);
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
		background: var(--gold-tint);
		color: #8a5a00;
	}

	.amount {
		font-family: var(--font-display);
		font-size: var(--text-lg);
		font-weight: 800;
		color: var(--ink);
		white-space: nowrap;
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
