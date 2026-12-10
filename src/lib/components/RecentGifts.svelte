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

	const money = new Intl.NumberFormat('en-BS', {
		style: 'currency',
		currency: 'BSD',
		maximumFractionDigits: 0
	});

	const shown = $derived(
		gifts.map((g) => ({ ...g, label: isAnonymous(g.name) ? 'A neighbour' : g.name }))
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
	<p class="eyebrow">Recent chips</p>
	<h2 id="gifts-heading">People are already helping</h2>

	<div class="card">
		<div class="crowd">
			<div class="faces" aria-hidden="true">
				{#each shown.slice(0, 5) as g, i (i)}
					<span class="face"><Avatar name={g.name} size={36} surface="var(--surface)" /></span>
				{/each}
			</div>
			<p>{summary}</p>
		</div>

		<ul>
			{#each shown as g, i (i)}
				<li>
					<Avatar name={g.name} size={44} />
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
	</div>

	{#if note}<p class="note">{note}</p>{/if}
</section>

<style>
	.gifts {
		padding-block: var(--space-7);
		border-top: 1px solid var(--line);
	}

	h2 {
		margin-bottom: var(--space-5);
	}

	.card {
		padding: 0;
		overflow: hidden;
		border-radius: var(--radius-lg);
	}

	.crowd {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-3);
		padding: var(--space-4) var(--space-5);
		background: var(--gold-tint);
	}

	.faces {
		display: flex;
		padding-left: 8px;
	}

	.face {
		display: inline-flex;
		margin-left: -8px;
		border-radius: 50%;
		box-shadow: 0 0 0 2px var(--gold-tint);
	}

	.crowd p {
		margin: 0;
		font-size: var(--text-sm);
		font-weight: 700;
	}

	ul {
		margin: 0;
		padding: var(--space-1) var(--space-5);
		list-style: none;
	}

	li {
		display: flex;
		align-items: center;
		gap: 14px;
		padding-block: 14px;
	}

	li + li {
		border-top: 1px solid var(--paper-2);
	}

	.who {
		display: grid;
		min-width: 0;
		flex: 1;
		gap: 2px;
	}

	.who strong {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.meta {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 2px var(--space-3);
		color: var(--ink-60);
		font-size: var(--text-xs);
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
		width: 13px;
		height: 13px;
		fill: none;
		stroke: currentColor;
		stroke-linecap: round;
		stroke-linejoin: round;
		stroke-width: 2.4;
	}

	.state.waiting {
		color: var(--status-pending);
	}

	.amount {
		flex: none;
		padding: 5px 12px;
		border-radius: var(--radius-full);
		color: var(--ink);
		background: var(--gold-tint);
		font-family: var(--font-display);
		font-size: var(--text-md);
		font-weight: 700;
	}

	.note {
		margin: var(--space-3) 0 0;
		color: var(--ink-60);
		font-size: var(--text-xs);
	}
</style>
