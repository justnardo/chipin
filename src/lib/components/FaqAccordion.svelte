<script lang="ts">
	/**
	 * Accessible, card-styled FAQ accordion with optional topic filter pills.
	 *
	 * Keeps one answer open at a time so long FAQ lists stay scannable on
	 * mobile and desktop, uses real `<button>` elements inside `<h3>` headings
	 * for keyboard and screen-reader navigation, and hides collapsed panels
	 * with the native `hidden` attribute.
	 */
	export type FaqItem = {
		id: string;
		category?: string;
		question: string;
		answer: string;
	};

	let {
		items,
		label
	}: {
		items: readonly FaqItem[];
		label: string;
	} = $props();

	const categories = $derived.by(() => {
		const seen: string[] = [];
		for (const item of items) {
			if (item.category && !seen.includes(item.category)) {
				seen.push(item.category);
			}
		}
		return seen;
	});

	let activeCategory = $state<string>('All');

	const visibleItems = $derived(
		activeCategory === 'All' ? items : items.filter((item) => item.category === activeCategory)
	);

	// svelte-ignore state_referenced_locally
	let open = $state<string | null>(items[0]?.id ?? null);

	function selectCategory(cat: string) {
		activeCategory = cat;
		const nextList = cat === 'All' ? items : items.filter((item) => item.category === cat);
		if (!nextList.some((item) => item.id === open)) {
			open = nextList[0]?.id ?? null;
		}
	}

	function toggle(id: string) {
		open = open === id ? null : id;
	}
</script>

<div class="faq-wrap">
	{#if categories.length > 1}
		<div class="faq-filters" role="group" aria-label="Filter questions by topic">
			<button
				type="button"
				class="filter-pill"
				class:active={activeCategory === 'All'}
				aria-pressed={activeCategory === 'All'}
				onclick={() => selectCategory('All')}
			>
				All <span class="pill-count tabular">{items.length}</span>
			</button>
			{#each categories as cat (cat)}
				<button
					type="button"
					class="filter-pill"
					class:active={activeCategory === cat}
					aria-pressed={activeCategory === cat}
					onclick={() => selectCategory(cat)}
				>
					{cat}
				</button>
			{/each}
		</div>
	{/if}

	<div class="faq" role="group" aria-label={label}>
		{#each visibleItems as item (item.id)}
			{@const isOpen = open === item.id}
			<div class="item" class:open={isOpen}>
				<h3>
					<button
						type="button"
						class="trigger"
						aria-expanded={isOpen}
						aria-controls={`faq-${item.id}`}
						onclick={() => toggle(item.id)}
					>
						<span class="q-wrap">
							{#if item.category && activeCategory === 'All'}
								<span class="q-cat">{item.category}</span>
							{/if}
							<span class="q-text">{item.question}</span>
						</span>
						<span class="glyph" aria-hidden="true">
							<svg viewBox="0 0 16 16">
								<path d="M3.5 8h9" />
								{#if !isOpen}
									<path d="M8 3.5v9" />
								{/if}
							</svg>
						</span>
					</button>
				</h3>
				<div class="answer" id={`faq-${item.id}`} hidden={!isOpen}>
					<p>{item.answer}</p>
				</div>
			</div>
		{/each}
	</div>
</div>

<style>
	.faq-wrap {
		display: grid;
		gap: var(--space-4);
	}

	.faq-filters {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}

	.filter-pill {
		display: inline-flex;
		min-height: 36px;
		align-items: center;
		gap: 6px;
		padding: 0 14px;
		border: 1px solid var(--line);
		border-radius: var(--radius-full);
		background: var(--surface);
		color: var(--ink-60);
		font: inherit;
		font-size: var(--text-xs);
		font-weight: 700;
		cursor: pointer;
		transition:
			background-color var(--dur-fast) var(--ease),
			border-color var(--dur-fast) var(--ease),
			color var(--dur-fast) var(--ease);
	}

	.filter-pill:hover {
		border-color: var(--aqua);
		color: var(--ink);
	}

	.filter-pill.active {
		border-color: var(--ink);
		background: var(--ink);
		color: var(--paper);
	}

	.pill-count {
		padding: 1px 6px;
		border-radius: var(--radius-full);
		background: rgb(255 255 255 / 16%);
		font-size: 0.7rem;
	}

	.filter-pill:not(.active) .pill-count {
		background: var(--paper-2);
		color: var(--ink-60);
	}

	.faq {
		display: grid;
		gap: 10px;
	}

	.item {
		border: 1px solid var(--line);
		border-radius: var(--radius-md);
		background: var(--surface);
		transition:
			border-color var(--dur-fast) var(--ease),
			box-shadow var(--dur-fast) var(--ease);
	}

	.item:hover {
		border-color: rgb(5 163 155 / 45%);
	}

	.item.open {
		border-color: rgb(5 163 155 / 55%);
		box-shadow: var(--shadow-sm);
	}

	h3 {
		margin: 0;
		font-size: inherit;
	}

	.trigger {
		display: flex;
		width: 100%;
		min-height: 64px;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-4);
		padding: 16px 20px;
		border: 0;
		border-radius: var(--radius-md);
		color: var(--ink);
		background: none;
		font-family: var(--font-display);
		font-size: clamp(1rem, 1.4vw, 1.12rem);
		font-weight: 700;
		line-height: 1.3;
		text-align: left;
		cursor: pointer;
	}

	.trigger:hover .q-text {
		color: var(--aqua-deep);
	}

	.q-wrap {
		display: grid;
		gap: 3px;
		min-width: 0;
	}

	.q-cat {
		color: var(--aqua-deep);
		font-family: var(--font-sans);
		font-size: 0.68rem;
		font-weight: 800;
		letter-spacing: 0.06em;
		text-transform: uppercase;
	}

	.glyph {
		display: inline-flex;
		width: 30px;
		height: 30px;
		flex: none;
		align-items: center;
		justify-content: center;
		border: 1px solid var(--line);
		border-radius: 50%;
		background: var(--paper);
		color: var(--aqua-deep);
		transition:
			background-color var(--dur-fast) var(--ease),
			border-color var(--dur-fast) var(--ease),
			color var(--dur-fast) var(--ease);
	}

	.item.open .glyph {
		border-color: var(--aqua);
		background: var(--aqua);
		color: #ffffff;
	}

	.glyph svg {
		width: 14px;
		height: 14px;
		fill: none;
		stroke: currentColor;
		stroke-width: 2.2;
		stroke-linecap: round;
	}

	.answer {
		max-width: 66ch;
		padding: 0 20px 20px;
	}

	.answer p {
		margin: 0;
		color: var(--ink-60);
		font-size: var(--text-sm);
		line-height: 1.65;
	}

	@media (max-width: 600px) {
		.trigger {
			padding: 14px 16px;
		}

		.answer {
			padding: 0 16px 18px;
		}
	}
</style>
