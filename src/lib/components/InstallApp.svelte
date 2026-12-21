<script lang="ts">
	/**
	 * "Get the ChipIn app": puts the site on the home screen.
	 *
	 * On Android and desktop Chrome the button opens the browser's own install
	 * sheet. On iPhone and iPad it opens the two Safari steps instead, because
	 * Safari has no install button a page can press. On a device that already
	 * has it, or a browser that cannot install, nothing shows.
	 */
	import { install, installOffered, promptInstall } from '#lib/install.svelte.ts';

	let { variant = 'row' }: { variant?: 'row' | 'link' } = $props();

	const uid = $props.id();
	const offered = $derived(installOffered());
	let steps = $state<HTMLDialogElement | null>(null);

	async function onclick() {
		const result = await promptInstall();
		if (result === 'ios') steps?.showModal();
	}

	function closeSteps() {
		steps?.close();
	}

	function onStepsClick(event: MouseEvent) {
		if (event.target === steps) closeSteps();
	}
</script>

{#snippet appIcon(size: number, idPrefix: string, cls: string)}
	<svg class={cls} viewBox="0 0 512 512" width={size} height={size} aria-hidden="true">
		<defs>
			<linearGradient id={`${idPrefix}-bg`} x1="0.1" y1="0.05" x2="0.9" y2="0.95">
				<stop offset="0" stop-color="#0D9488" />
				<stop offset="0.55" stop-color="#066E68" />
				<stop offset="1" stop-color="#043F3E" />
			</linearGradient>
			<linearGradient id={`${idPrefix}-coin`} x1="0.2" y1="0.15" x2="0.85" y2="0.9">
				<stop offset="0" stop-color="#FFE27A" />
				<stop offset="0.5" stop-color="#F5B700" />
				<stop offset="1" stop-color="#D98F00" />
			</linearGradient>
		</defs>
		<rect width="512" height="512" rx="124" fill={`url(#${idPrefix}-bg)`} />
		<rect
			x="6"
			y="6"
			width="500"
			height="500"
			rx="118"
			fill="none"
			stroke="#FFFFFF"
			stroke-opacity="0.16"
			stroke-width="6"
		/>
		<path
			d="M 341.71 350.99 A 124 124 0 1 1 341.71 161.01"
			fill="none"
			stroke="#FBF7EE"
			stroke-width="68"
			stroke-linecap="round"
		/>
		<circle cx="362" cy="256" r="46" fill={`url(#${idPrefix}-coin)`} />
	</svg>
{/snippet}

{#if offered}
	{#if variant === 'row'}
		<button type="button" class="row" {onclick}>
			{@render appIcon(44, `${uid}-row`, 'app-icon')}

			<span class="text">
				<strong>Get the ChipIn app</strong>
				<span>Free. Opens like an app, no App Store.</span>
			</span>
			<span class="go">{install.ios ? 'How' : 'Install'}</span>
		</button>
	{:else}
		<button type="button" class="link" {onclick}>Get the app</button>
	{/if}
{/if}

<dialog
	bind:this={steps}
	class="steps"
	aria-labelledby="install-steps-title"
	onclick={onStepsClick}
>
	<div class="sheet">
		{@render appIcon(64, `${uid}-sheet`, 'icon')}

		<h2 id="install-steps-title">Add ChipIn to your home screen</h2>
		<p class="lede">It opens like an app. No App Store, nothing to pay.</p>
		<ol>
			<li>
				<span class="n">1</span>

				<span>
					Tap
					<strong>Share</strong>

					<svg viewBox="0 0 24 24" aria-label="the Share button">
						<path d="M12 15V3.5M8 7.5l4-4 4 4"></path><path d="M7 10.5H5.5v10h13v-10H17"></path>
					</svg>

					in Safari’s toolbar.
				</span>
			</li>
			<li>
				<span class="n">2</span>
				<span>Scroll down and tap <strong>Add to Home Screen</strong>.</span>
			</li>
			<li>
				<span class="n">3</span>
				<span>Tap <strong>Add</strong>. ChipIn is on your home screen.</span>
			</li>
		</ol>
		<button type="button" class="done" onclick={closeSteps}>Got it</button>
	</div>
</dialog>

<style>
	.row {
		position: relative;
		display: flex;
		width: 100%;
		align-items: center;
		gap: 12px;
		padding: 12px 12px 12px 12px;
		border: 1px solid var(--line);
		border-radius: 18px;
		color: var(--ink);
		background:
			radial-gradient(120% 140% at 0% 0%, var(--aqua-tint), transparent 60%), var(--surface);
		box-shadow: 0 1px 2px rgb(12 27 26 / 6%);
		font: inherit;
		text-align: left;
		cursor: pointer;
		transition:
			border-color var(--dur-fast) var(--ease),
			box-shadow var(--dur-fast) var(--ease),
			transform var(--dur-fast) var(--ease);
	}

	.row:hover {
		border-color: var(--aqua-deep);
		box-shadow: 0 6px 18px rgb(12 27 26 / 12%);
		transform: translateY(-1px);
	}

	.row:active {
		transform: none;
	}

	.row .app-icon {
		display: block;
		flex: none;
		border-radius: 12px;
		box-shadow:
			0 0 0 1px rgb(12 27 26 / 8%),
			0 4px 10px rgb(12 27 26 / 18%);
	}

	.text {
		display: grid;
		min-width: 0;
		flex: 1;
		gap: 2px;
		line-height: 1.25;
	}

	.text strong {
		font-size: var(--text-base);
	}

	.text span {
		color: var(--ink-60);
		font-size: var(--text-xs);
	}

	.go {
		flex: none;
		padding: 8px 16px;
		border-radius: var(--radius-full);
		color: var(--paper);
		background: var(--ink);
		font-size: var(--text-sm);
		font-weight: 700;
		transition: background-color var(--dur-fast) var(--ease);
	}

	.row:hover .go {
		background: var(--aqua-deep);
	}

	.row:focus-visible {
		outline: 3px solid var(--aqua-deep);
		outline-offset: 2px;
	}

	/* Sized and coloured to sit among the footer's links, on ink. */
	.link {
		display: inline-flex;
		min-height: 36px;
		align-items: center;
		padding: 0;
		border: 0;
		color: #c8d0cf;
		background: none;
		font: inherit;
		font-size: var(--text-sm);
		text-align: left;
		cursor: pointer;
	}

	.link:hover {
		color: var(--paper);
		text-decoration: underline;
	}

	.steps {
		width: min(400px, calc(100vw - 32px));
		max-width: none;
		margin: auto auto 16px;
		padding: 0;
		border: 0;
		border-radius: 24px;
		color: var(--ink);
		background: var(--paper);
		box-shadow: 0 20px 60px rgb(12 27 26 / 35%);
	}

	.steps[open] {
		animation: up 360ms cubic-bezier(0.16, 1, 0.3, 1);
	}

	.steps::backdrop {
		background: rgb(12 27 26 / 55%);
	}

	@keyframes up {
		from {
			opacity: 0;
			transform: translateY(24px);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.steps[open] {
			animation: none;
		}
	}

	.sheet {
		display: grid;
		justify-items: center;
		padding: 24px 20px 20px;
		text-align: center;
	}

	.icon {
		border-radius: 16px;
		box-shadow: 0 8px 20px rgb(12 27 26 / 20%);
	}

	h2 {
		margin: 14px 0 4px;
		font-size: 1.3rem;
	}

	.lede {
		margin: 0;
		color: var(--ink-60);
		font-size: var(--text-sm);
	}

	ol {
		display: grid;
		width: 100%;
		gap: 10px;
		margin: 18px 0;
		padding: 0;
		list-style: none;
		text-align: left;
	}

	li {
		display: flex;
		align-items: center;
		gap: 12px;
		padding: 12px;
		border-radius: 14px;
		background: var(--surface);
		font-size: var(--text-sm);
	}

	.n {
		display: grid;
		width: 28px;
		height: 28px;
		flex: none;
		place-items: center;
		border-radius: 50%;
		background: var(--gold);
		font-weight: 800;
	}

	li svg {
		width: 18px;
		height: 18px;
		margin: 0 2px;
		vertical-align: -3px;
		fill: none;
		stroke: #0a84ff;
		stroke-linecap: round;
		stroke-linejoin: round;
		stroke-width: 2;
	}

	.done {
		width: 100%;
		min-height: var(--control-lg);
		border: 0;
		border-radius: 14px;
		color: var(--ink);
		background: var(--gold);
		font: inherit;
		font-weight: 800;
		cursor: pointer;
		transition: background-color var(--dur-fast) var(--ease);
	}

	.done:hover {
		background: var(--gold-deep);
	}
</style>
