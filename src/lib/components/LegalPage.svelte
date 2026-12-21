<script lang="ts">
	/**
	 * Shared layout for the Terms of Use and Privacy Policy: a short summary up
	 * top, a contents list (sticky on wide screens, folded on phones), then the
	 * full sections. Content lives in #lib/legal.ts.
	 */
	import { resolve } from '$app/paths';
	import SiteFooter from '#lib/components/SiteFooter.svelte';
	import SiteHeader from '#lib/components/SiteHeader.svelte';
	import { LEGAL_UPDATED, runs, type LegalDoc } from '#lib/legal.ts';

	let { doc, other }: { doc: LegalDoc; other: { href: string; label: string } } = $props();
</script>

<SiteHeader />

<main class="legal">
	<section class="hero">
		<div class="shell hero-inner">
			<p class="eyebrow">{doc.eyebrow}</p>
			<h1>{doc.title}</h1>
			<p class="lede">{doc.lede}</p>
			<p class="updated">Last updated {LEGAL_UPDATED}</p>
		</div>
	</section>

	<div class="shell body">
		<section class="summary" aria-labelledby="summary-heading">
			<h2 id="summary-heading">{doc.summaryTitle}</h2>
			<ul>
				{#each doc.summary as point (point)}
					<li>
						<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>
						<span>{point}</span>
					</li>
				{/each}
			</ul>
		</section>

		<div class="layout">
			<nav class="toc" aria-label="On this page">
				<details open>
					<summary>On this page</summary>
					<ol>
						{#each doc.sections as s (s.id)}
							<li><a href={`#${s.id}`}>{s.title.replace(/^\d+\.\s*/, '')}</a></li>
						{/each}
					</ol>
				</details>
			</nav>

			<article class="content">
				{#each doc.sections as s (s.id)}
					<section id={s.id} aria-labelledby={`${s.id}-h`}>
						<h2 id={`${s.id}-h`}>{s.title}</h2>
						{#each s.blocks as block, i (i)}
							{#if Array.isArray(block)}
								<ul>
									{#each block as item (item)}
										<li>
											{#each runs(item) as r, j (j)}{#if r.bold}<strong>{r.text}</strong
													>{:else}{r.text}{/if}{/each}
										</li>
									{/each}
								</ul>
							{:else}
								<p>
									{#each runs(block) as r, j (j)}{#if r.bold}<strong>{r.text}</strong
											>{:else}{r.text}{/if}{/each}
								</p>
							{/if}
						{/each}
					</section>
				{/each}

				<aside class="see-also">
					<p>See also</p>
					<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- resolved by the caller -->
					<a href={other.href}>{other.label} →</a>
					<a href={resolve('trust')}>Trust &amp; verification →</a>
					<a href={resolve('contact')}>Contact us →</a>
				</aside>
			</article>
		</div>
	</div>
</main>

<SiteFooter />

<style>
	.hero {
		padding: clamp(48px, 8vw, 88px) 0 clamp(28px, 4vw, 40px);
		background:
			radial-gradient(700px 360px at 80% 0%, rgb(242 176 30 / 14%), transparent 70%),
			radial-gradient(700px 360px at 10% 100%, rgb(5 163 155 / 10%), transparent 70%);
	}

	.hero-inner {
		display: grid;
		gap: var(--space-3);
		max-width: 820px;
	}

	.eyebrow {
		margin: 0;
		color: var(--aqua-deep);
		font-size: var(--text-xs);
		font-weight: 800;
		letter-spacing: 0.08em;
		text-transform: uppercase;
	}

	h1 {
		margin: 0;
		font-size: clamp(2rem, 5vw, 3.2rem);
		line-height: 1.05;
		letter-spacing: -0.03em;
	}

	.lede {
		margin: 0;
		max-width: 62ch;
		color: var(--ink-60);
		font-size: var(--text-base);
		line-height: 1.62;
	}

	.updated {
		margin: 0;
		color: var(--ink-60);
		font-size: var(--text-sm);
		font-weight: 700;
	}

	.body {
		padding-bottom: clamp(48px, 8vw, 96px);
	}

	.summary {
		margin-bottom: clamp(28px, 4vw, 48px);
		padding: clamp(20px, 3vw, 32px);
		border: 1px solid var(--line);
		border-left: 6px solid var(--gold);
		border-radius: var(--radius-lg);
		background: var(--surface);
	}

	.summary h2 {
		margin: 0 0 var(--space-3);
		font-size: var(--text-lg);
	}

	.summary ul {
		display: grid;
		gap: 12px;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.summary li {
		display: flex;
		gap: 12px;
		line-height: 1.5;
	}

	.summary svg {
		flex: none;
		width: 24px;
		height: 24px;
		padding: 3px;
		border-radius: 50%;
		background: var(--aqua);
		fill: none;
		stroke: #ffffff;
		stroke-width: 3;
		stroke-linecap: round;
		stroke-linejoin: round;
	}

	.layout {
		display: grid;
		gap: clamp(24px, 4vw, 56px);
	}

	@media (min-width: 960px) {
		.layout {
			grid-template-columns: 260px minmax(0, 1fr);
			align-items: start;
		}

		.toc {
			position: sticky;
			top: 96px;
		}

		.toc summary {
			pointer-events: none;
			list-style: none;
		}

		.toc summary::-webkit-details-marker {
			display: none;
		}
	}

	.toc details {
		padding: 16px 18px;
		border: 1px solid var(--line);
		border-radius: var(--radius-md);
		background: var(--surface);
	}

	.toc summary {
		cursor: pointer;
		font-size: var(--text-xs);
		font-weight: 800;
		letter-spacing: 0.08em;
		text-transform: uppercase;
		color: var(--ink-60);
	}

	.toc ol {
		display: grid;
		gap: 4px;
		margin: 12px 0 0;
		padding-left: 1.3em;
		font-size: var(--text-sm);
	}

	.toc a,
	.see-also a {
		color: var(--ink);
		text-decoration: none;
	}

	.toc a:hover,
	.see-also a:hover {
		color: var(--aqua-deep);
		text-decoration: underline;
		text-decoration-color: var(--gold);
		text-decoration-thickness: 2px;
		text-underline-offset: 3px;
	}

	.content {
		max-width: 72ch;
	}

	.content section {
		scroll-margin-top: 96px;
		padding-bottom: var(--space-5);
	}

	.content section + section {
		padding-top: var(--space-5);
		border-top: 1px solid var(--line);
	}

	.content h2 {
		margin: 0 0 var(--space-3);
		font-size: var(--text-xl);
		letter-spacing: -0.015em;
	}

	.content p,
	.content li {
		color: var(--ink);
		line-height: 1.68;
	}

	.content p {
		margin: 0 0 var(--space-3);
	}

	.content ul {
		display: grid;
		gap: 8px;
		margin: 0 0 var(--space-3);
		padding-left: 1.25em;
	}

	.content li::marker {
		color: var(--aqua);
	}

	.see-also {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 12px 22px;
		margin-top: var(--space-5);
		padding: 18px 20px;
		border-radius: var(--radius-md);
		background: var(--paper-2);
		font-weight: 700;
	}

	.see-also p {
		margin: 0;
		color: var(--ink-60);
		font-size: var(--text-xs);
		letter-spacing: 0.08em;
		text-transform: uppercase;
	}
</style>
