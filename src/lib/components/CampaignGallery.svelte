<script lang="ts">
	/**
	 * Swipeable campaign media carousel with interleaved ChipIn CTA slides.
	 *
	 * Hosts are only required to upload one feature photo and may add up to 5
	 * more. Between photos, two branded ChipIn slides invite supporters to read
	 * the story or share the fundraiser — matching the swipe-through rhythm
	 * donors know, in ChipIn's ink / aqua / gold palette.
	 */
	import { browser } from '$app/env';

	export type GalleryPhoto = {
		src: string;
		alt: string;
	};

	let {
		photos,
		title,
		storySummary = '',
		hostName,
		supporters = null,
		supporterInitials = ['K', 'M', 'R'],
		shareUrl = '',
		shareMessage = '',
		onshare
	}: {
		photos: GalleryPhoto[];
		title: string;
		storySummary?: string;
		hostName: string;
		supporters?: number | null;
		supporterInitials?: string[];
		shareUrl?: string;
		shareMessage?: string;
		onshare?: () => void;
	} = $props();

	type Slide =
		| { kind: 'photo'; src: string; alt: string; key: string }
		| { kind: 'story-cta'; key: string }
		| { kind: 'share-cta'; key: string };

	const slides = $derived.by((): Slide[] => {
		const valid = photos.filter((p) => Boolean(p.src));
		if (valid.length === 0) return [];
		const out: Slide[] = [];
		// Feature photo always leads.
		out.push({ kind: 'photo', src: valid[0].src, alt: valid[0].alt, key: 'photo-0' });
		// Story / momentum CTA slide right after the lead photo.
		out.push({ kind: 'story-cta', key: 'story-cta' });
		if (valid.length === 1) {
			out.push({ kind: 'share-cta', key: 'share-cta' });
		} else {
			// Interleave remaining photos with the Share CTA slide in the middle.
			out.push({ kind: 'photo', src: valid[1].src, alt: valid[1].alt, key: 'photo-1' });
			out.push({ kind: 'share-cta', key: 'share-cta' });
			for (let i = 2; i < valid.length; i++) {
				out.push({ kind: 'photo', src: valid[i].src, alt: valid[i].alt, key: `photo-${i}` });
			}
		}
		return out;
	});

	let index = $state(0);
	let dragStartX = $state<number | null>(null);
	let dragDeltaX = $state(0);
	let shareCopied = $state(false);

	// Keep index within bounds when photos change.
	$effect(() => {
		if (index >= slides.length) index = 0;
	});

	const total = $derived(slides.length);
	const canPrev = $derived(index > 0);
	const canNext = $derived(index < total - 1);

	const leadPhoto = $derived(photos[0] ?? { src: '', alt: '' });
	const hostInitial = $derived((hostName.trim()[0] ?? 'C').toUpperCase());
	const ctaHeadline = $derived(storySummary.trim() || title);
	const initials = $derived(
		supporterInitials.length > 0 ? supporterInitials.slice(0, 3) : ['K', 'M', 'R']
	);

	function go(next: number) {
		if (total === 0) return;
		index = Math.max(0, Math.min(total - 1, next));
	}

	function prev() {
		go(index - 1);
	}

	function next() {
		go(index + 1);
	}

	function onPointerDown(e: PointerEvent) {
		// Don't hijack clicks on buttons/links inside CTA slides.
		const target = e.target as HTMLElement | null;
		if (target?.closest('button, a')) return;
		dragStartX = e.clientX;
		dragDeltaX = 0;
	}

	function onPointerMove(e: PointerEvent) {
		if (dragStartX === null) return;
		dragDeltaX = e.clientX - dragStartX;
	}

	function onPointerUp() {
		if (dragStartX === null) return;
		const threshold = 48;
		if (dragDeltaX <= -threshold && canNext) next();
		else if (dragDeltaX >= threshold && canPrev) prev();
		dragStartX = null;
		dragDeltaX = 0;
	}

	function onKeyDown(e: KeyboardEvent) {
		if (e.key === 'ArrowLeft') {
			e.preventDefault();
			prev();
		} else if (e.key === 'ArrowRight') {
			e.preventDefault();
			next();
		}
	}

	function scrollToStory() {
		if (!browser) return;
		const el = document.getElementById('story');
		el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
	}

	async function shareCampaign() {
		if (!browser) return;
		const fullUrl = shareUrl
			? new URL(shareUrl, window.location.origin).toString()
			: window.location.href;
		const text = shareMessage || `${title}: chip in here`;

		if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
			try {
				await navigator.share({ title, text, url: fullUrl });
				onshare?.();
				return;
			} catch {
				// User dismissed or share unavailable — fall back to clipboard.
			}
		}
		try {
			await navigator.clipboard.writeText(fullUrl);
			onshare?.();
			shareCopied = true;
			setTimeout(() => (shareCopied = false), 2400);
		} catch {
			// Clipboard unavailable in restricted context.
		}
	}
</script>

{#if total > 0}
	<!-- svelte-ignore a11y_no_noninteractive_tabindex a11y_no_noninteractive_element_interactions -->
	<div
		class="gallery"
		role="region"
		aria-roledescription="carousel"
		aria-label="Campaign photos and highlights"
		tabindex="0"
		onkeydown={onKeyDown}
		onpointerdown={onPointerDown}
		onpointermove={onPointerMove}
		onpointerup={onPointerUp}
		onpointercancel={onPointerUp}
	>
		<div
			class="track"
			class:dragging={dragStartX !== null}
			style:transform={`translate3d(calc(${-index * 100}% + ${dragDeltaX}px), 0, 0)`}
		>
			{#each slides as slide, i (slide.key)}
				<div
					class="slide"
					role="group"
					aria-roledescription="slide"
					aria-label={`Slide ${i + 1} of ${total}`}
					aria-hidden={i !== index}
					inert={i !== index}
				>
					{#if slide.kind === 'photo'}
						<img
							src={slide.src}
							alt={slide.alt}
							fetchpriority={i === 0 ? 'high' : undefined}
							loading={i === 0 ? 'eager' : 'lazy'}
							draggable="false"
						/>
						{#if photos.length > 1 && i === 0}
							<span class="photo-count tabular">
								<svg viewBox="0 0 20 20" aria-hidden="true">
									<rect x="3" y="5" width="14" height="11" rx="2" />
									<circle cx="8" cy="9.5" r="1.4" />
									<path d="m17 13.5-3.5-3.5L7 16" />
								</svg>
								{photos.length} photos · swipe
							</span>
						{/if}
					{:else if slide.kind === 'story-cta'}
						<div class="cta-backdrop">
							<div class="cta-card">
								<p class="cta-eyebrow">ChipIn · 0% platform fee</p>
								<p class="cta-headline">{ctaHeadline}</p>
								<div class="cta-footer">
									<div class="cta-supporters">
										<span class="initial-stack" aria-hidden="true">
											{#each initials as letter, idx (idx)}
												<span class="init-dot init-{idx}">{letter}</span>
											{/each}
										</span>
										<span class="supporter-text tabular">
											{#if supporters && supporters > 0}
												{supporters.toLocaleString('en-BS')}
												{supporters === 1 ? 'neighbour chipped in' : 'neighbours chipped in'}
											{:else}
												Direct to host · 0% fee
											{/if}
										</span>
									</div>
									<button type="button" class="story-btn" onclick={scrollToStory}>
										Read story
									</button>
								</div>
							</div>
						</div>
					{:else}
						<div class="cta-backdrop share-backdrop">
							<div class="share-preview-card">
								<div class="share-thumb">
									<img src={leadPhoto.src} alt="" aria-hidden="true" draggable="false" />
								</div>
								<div class="share-preview-body">
									<p class="share-preview-title">{title}</p>
									<div class="share-preview-host">
										<span class="host-dot" aria-hidden="true">{hostInitial}</span>
										<span>by {hostName}</span>
									</div>
								</div>
							</div>
							<button type="button" class="share-pill-btn" onclick={shareCampaign}>
								<svg viewBox="0 0 20 20" aria-hidden="true">
									<path d="M10 13V4m0 0L6.5 7.5M10 4l3.5 3.5" />
									<path d="M4 12.5v2.5A1.5 1.5 0 0 0 5.5 16.5h9a1.5 1.5 0 0 0 1.5-1.5v-2.5" />
								</svg>
								{shareCopied ? 'Link copied!' : 'Share'}
							</button>
						</div>
					{/if}
				</div>
			{/each}
		</div>

		{#if total > 1}
			<div class="dots" role="tablist" aria-label="Choose slide">
				{#each slides as slide, i (slide.key)}
					<button
						type="button"
						class="dot"
						class:active={i === index}
						role="tab"
						aria-selected={i === index}
						aria-label={`Go to slide ${i + 1}`}
						onclick={() => go(i)}
					></button>
				{/each}
			</div>

			<div class="arrows">
				<button
					type="button"
					class="arrow-btn"
					aria-label="Previous slide"
					disabled={!canPrev}
					onclick={prev}
				>
					<svg viewBox="0 0 20 20" aria-hidden="true">
						<path d="M12.5 5 7.5 10l5 5" />
					</svg>
				</button>
				<button
					type="button"
					class="arrow-btn"
					aria-label="Next slide"
					disabled={!canNext}
					onclick={next}
				>
					<svg viewBox="0 0 20 20" aria-hidden="true">
						<path d="M7.5 5 12.5 10l-5 5" />
					</svg>
				</button>
			</div>
		{/if}
	</div>
{/if}

<style>
	.gallery {
		position: relative;
		overflow: hidden;
		aspect-ratio: 16 / 10;
		border: 1px solid var(--line);
		border-radius: var(--radius-lg);
		background: var(--ink);
		box-shadow: var(--shadow-sm);
		user-select: none;
		touch-action: pan-y;
	}

	.gallery:focus-visible {
		outline: var(--ring-width) solid var(--aqua);
		outline-offset: 2px;
	}

	.track {
		display: flex;
		width: 100%;
		height: 100%;
		transition: transform 340ms var(--ease);
	}

	.track.dragging {
		transition: none;
	}

	.slide {
		position: relative;
		flex: 0 0 100%;
		width: 100%;
		height: 100%;
	}

	.slide > img {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
		pointer-events: none;
	}

	.photo-count {
		position: absolute;
		top: 14px;
		left: 14px;
		display: inline-flex;
		align-items: center;
		gap: 6px;
		padding: 5px 11px;
		border-radius: var(--radius-full);
		background: rgb(12 27 26 / 74%);
		color: #fff;
		font-size: var(--text-xs);
		font-weight: 700;
		backdrop-filter: blur(6px);
	}

	.photo-count svg {
		width: 14px;
		height: 14px;
		fill: none;
		stroke: currentColor;
		stroke-width: 1.8;
		stroke-linecap: round;
		stroke-linejoin: round;
	}

	/* ---- Branded ChipIn CTA backdrops ---- */
	.cta-backdrop {
		display: grid;
		width: 100%;
		height: 100%;
		place-items: center;
		padding: clamp(18px, 4vw, 34px) clamp(18px, 4vw, 38px) clamp(48px, 6vw, 56px);
		background:
			radial-gradient(ellipse 60% 70% at 15% 15%, rgb(5 163 155 / 26%), transparent 68%),
			radial-gradient(ellipse 50% 60% at 88% 85%, rgb(242 176 30 / 18%), transparent 65%),
			linear-gradient(135deg, #0c1b1a 0%, #103230 100%);
	}

	.cta-card {
		display: grid;
		gap: clamp(14px, 2.4vw, 22px);
		width: min(100%, 580px);
		padding: clamp(18px, 3vw, 30px) clamp(20px, 3.2vw, 32px);
		border-radius: 22px;
		background: var(--surface);
		color: var(--ink);
		box-shadow: 0 18px 40px rgb(0 0 0 / 28%);
	}

	.cta-eyebrow {
		margin: 0;
		color: var(--aqua-deep);
		font-size: var(--text-xs);
		font-weight: 800;
		letter-spacing: 0.08em;
		text-transform: uppercase;
	}

	.cta-headline {
		margin: 0;
		font-family: var(--font-display);
		font-size: clamp(1.15rem, 2.3vw, 1.65rem);
		font-weight: 800;
		line-height: 1.2;
		letter-spacing: -0.02em;
		display: -webkit-box;
		-webkit-line-clamp: 3;
		line-clamp: 3;
		-webkit-box-orient: vertical;
		overflow: hidden;
	}

	.cta-footer {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
	}

	.cta-supporters {
		display: inline-flex;
		align-items: center;
		gap: 10px;
	}

	.initial-stack {
		display: inline-flex;
	}

	.init-dot {
		display: grid;
		width: 32px;
		height: 32px;
		margin-left: -8px;
		place-items: center;
		border: 2px solid var(--surface);
		border-radius: 50%;
		font-size: 0.78rem;
		font-weight: 800;
	}

	.init-dot:first-child {
		margin-left: 0;
	}

	.init-0 {
		background: var(--aqua-tint);
		color: var(--aqua-deep);
	}

	.init-1 {
		background: var(--gold-tint);
		color: #8a5a00;
	}

	.init-2 {
		background: #fbe7e1;
		color: #a8402f;
	}

	.supporter-text {
		color: var(--ink-60);
		font-size: var(--text-sm);
		font-weight: 600;
	}

	.story-btn {
		padding: 10px 22px;
		border: none;
		border-radius: var(--radius-full);
		background: var(--ink);
		color: #fff;
		font: inherit;
		font-size: var(--text-sm);
		font-weight: 700;
		cursor: pointer;
		transition:
			background-color var(--dur-fast) var(--ease),
			transform var(--dur-fast) var(--ease);
	}

	.story-btn:hover {
		background: var(--aqua-deep);
		transform: translateY(-1px);
	}

	/* ---- Share CTA slide ---- */
	.share-backdrop {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 12px;
		padding: 16px 20px 52px;
	}

	.share-preview-card {
		display: flex;
		flex-direction: column;
		flex: none;
		width: min(100%, 284px);
		overflow: hidden;
		border-radius: 18px;
		background: var(--surface);
		color: var(--ink);
		box-shadow: 0 18px 36px rgb(0 0 0 / 32%);
	}

	.share-thumb {
		position: relative;
		flex: none;
		width: 100%;
		height: 144px;
		overflow: hidden;
		background: var(--paper-2);
	}

	.share-thumb img {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
		object-position: center 40%;
	}

	.share-preview-body {
		display: flex;
		flex-direction: column;
		flex: none;
		gap: 7px;
		padding: 12px 14px 13px;
		background: var(--surface);
	}

	.share-preview-title {
		margin: 0;
		color: var(--ink);
		font-family: var(--font-display);
		font-size: 0.95rem;
		font-weight: 800;
		line-height: 1.24;
		display: -webkit-box;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		-webkit-box-orient: vertical;
		overflow: hidden;
	}

	.share-preview-host {
		display: inline-flex;
		align-items: center;
		gap: 8px;
		min-width: 0;
		color: var(--ink-60);
		font-size: var(--text-xs);
		font-weight: 600;
	}

	.share-preview-host span:last-child {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.host-dot {
		display: grid;
		width: 22px;
		height: 22px;
		flex: none;
		place-items: center;
		border-radius: 50%;
		background: var(--paper-2);
		color: var(--ink);
		font-size: 0.7rem;
		font-weight: 800;
	}

	.share-pill-btn {
		display: inline-flex;
		align-items: center;
		gap: 8px;
		padding: 9px 22px;
		border: 1.5px solid rgb(255 255 255 / 72%);
		border-radius: var(--radius-full);
		background: rgb(12 27 26 / 45%);
		color: #fff;
		font: inherit;
		font-size: var(--text-sm);
		font-weight: 700;
		cursor: pointer;
		transition:
			background-color var(--dur-fast) var(--ease),
			border-color var(--dur-fast) var(--ease);
	}

	.share-pill-btn:hover {
		border-color: var(--aqua-bright);
		background: var(--aqua-deep);
	}

	.share-pill-btn svg {
		width: 16px;
		height: 16px;
		fill: none;
		stroke: currentColor;
		stroke-width: 2;
		stroke-linecap: round;
		stroke-linejoin: round;
	}

	/* ---- Bottom controls: dots left, arrows right ---- */
	.dots {
		position: absolute;
		bottom: 14px;
		left: 16px;
		z-index: 2;
		display: inline-flex;
		align-items: center;
		gap: 6px;
		padding: 6px 10px;
		border-radius: var(--radius-full);
		background: rgb(12 27 26 / 46%);
		backdrop-filter: blur(6px);
	}

	.dot {
		width: 7px;
		height: 7px;
		padding: 0;
		border: none;
		border-radius: var(--radius-full);
		background: rgb(255 255 255 / 45%);
		cursor: pointer;
		transition:
			width var(--dur-fast) var(--ease),
			background-color var(--dur-fast) var(--ease);
	}

	.dot.active {
		width: 20px;
		background: #fff;
	}

	.arrows {
		position: absolute;
		right: 14px;
		bottom: 12px;
		z-index: 2;
		display: inline-flex;
		gap: 8px;
	}

	.arrow-btn {
		display: grid;
		width: 36px;
		height: 36px;
		place-items: center;
		border: 1px solid rgb(255 255 255 / 22%);
		border-radius: 50%;
		background: rgb(12 27 26 / 74%);
		color: #fff;
		cursor: pointer;
		backdrop-filter: blur(6px);
		transition:
			background-color var(--dur-fast) var(--ease),
			opacity var(--dur-fast) var(--ease);
	}

	.arrow-btn:hover:not(:disabled) {
		background: var(--aqua-deep);
	}

	.arrow-btn:disabled {
		opacity: 0.35;
		cursor: default;
	}

	.arrow-btn svg {
		width: 18px;
		height: 18px;
		fill: none;
		stroke: currentColor;
		stroke-width: 2.2;
		stroke-linecap: round;
		stroke-linejoin: round;
	}

	@media (max-width: 560px) {
		.gallery {
			aspect-ratio: 6 / 5;
			min-height: 292px;
		}

		.share-backdrop {
			gap: 10px;
			padding: 14px 16px 48px;
		}

		.share-preview-card {
			width: min(100%, 242px);
		}

		.share-thumb {
			height: 110px;
		}

		.share-preview-body {
			gap: 5px;
			padding: 10px 12px 11px;
		}

		.share-preview-title {
			font-size: 0.88rem;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.track,
		.dot,
		.story-btn {
			transition: none;
		}

		.story-btn:hover {
			transform: none;
		}
	}
</style>
