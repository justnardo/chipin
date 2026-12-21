<script lang="ts">
	/**
	 * The brand mark + wordmark. `tone="onDark"` flips it for the ink panels and the
	 * transparent header over the hero, where ink on ink is invisible. The aqua
	 * shifts a step brighter there too: --aqua on --ink is 3.4:1, under the 4.5:1
	 * the 22px/28px letters need.
	 */
	let { compact = false, tone = 'default' }: { compact?: boolean; tone?: 'default' | 'onDark' } =
		$props();
	const uid = $props.id();
</script>

<span class:compact class="brand" class:on-dark={tone === 'onDark'} aria-label="ChipIn">
	<svg class="brand-icon" viewBox="0 0 512 512" aria-hidden="true">
		<defs>
			<linearGradient id={`${uid}-bg`} x1="0.1" y1="0.05" x2="0.9" y2="0.95">
				<stop offset="0" stop-color="#0D9488" />
				<stop offset="0.55" stop-color="#066E68" />
				<stop offset="1" stop-color="#043F3E" />
			</linearGradient>
			<linearGradient id={`${uid}-coin`} x1="0.2" y1="0.15" x2="0.85" y2="0.9">
				<stop offset="0" stop-color="#FFE27A" />
				<stop offset="0.5" stop-color="#F5B700" />
				<stop offset="1" stop-color="#D98F00" />
			</linearGradient>
		</defs>
		<rect width="512" height="512" rx="124" fill={`url(#${uid}-bg)`} />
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
		<circle cx="362" cy="256" r="46" fill={`url(#${uid}-coin)`} />
	</svg>
	<span class="wordmark"><span>Chip</span><span class="aqua">In</span></span>
</span>

<style>
	.brand {
		display: inline-flex;
		align-items: center;
		gap: 0.4em;
		color: var(--ink);
		font-family: var(--font-display);
		font-size: 1.65rem;
		font-weight: 700;
		line-height: 1;
		letter-spacing: -0.055em;
	}

	.brand.compact {
		gap: 0.36em;
		font-size: 1.25rem;
	}

	.brand-icon {
		width: 1.18em;
		height: 1.18em;
		flex-shrink: 0;
		display: block;
		border-radius: 24%;
	}

	.wordmark {
		display: inline-flex;
		align-items: baseline;
	}

	.brand.on-dark {
		color: var(--paper);
	}

	.aqua {
		color: var(--aqua);
	}

	.on-dark .aqua {
		color: var(--aqua-bright);
	}
</style>
