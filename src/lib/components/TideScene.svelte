<script lang="ts">
	/**
	 * A small moving picture of what ChipIn does: coins dropping into the sea
	 * under a gold sun, with the ripples spreading out. Pure SVG and CSS, so it
	 * costs no image request, carries no photo disclosure, and stays sharp at any
	 * size.
	 *
	 * Decorative only (aria-hidden). With reduced motion on, it is a still
	 * picture: the waves, sun and coins sit where they are.
	 */
	let {
		height = 120,
		sky = true
	}: {
		height?: number;
		/** false: waves and falling coins only, over whatever is behind. */
		sky?: boolean;
	} = $props();

	/** One period of each wave is 320 wide; the path draws two so it can slide. */
	function wave(base: number, amp: number): string {
		let d = `M0 ${base}`;
		for (let x = 0; x < 640; x += 80) {
			d += ` Q${x + 20} ${base - amp} ${x + 40} ${base} T${x + 80} ${base}`;
		}
		return `${d} V120 H0 Z`;
	}

	const drops = [
		{ x: 70, delay: 0 },
		{ x: 150, delay: 1.6 },
		{ x: 110, delay: 3.1 },
		{ x: 196, delay: 4.4 }
	];

	const stars = [
		{ x: 24, y: 30, d: 0 },
		{ x: 96, y: 22, d: 1.2 },
		{ x: 178, y: 36, d: 2.3 },
		{ x: 300, y: 20, d: 0.7 },
		{ x: 226, y: 14, d: 1.8 }
	];
</script>

<svg
	class="tide"
	viewBox={sky ? '0 0 320 120' : '0 50 320 70'}
	preserveAspectRatio={sky ? 'xMidYMax slice' : 'none'}
	style:height="{height}px"
	aria-hidden="true"
	focusable="false"
>
	<defs>
		<linearGradient id="tide-sky" x1="0" y1="0" x2="0" y2="1">
			<stop offset="0" stop-color="#0c1b1a" stop-opacity="0" />
			<stop offset="0.35" stop-color="#0c1b1a" />
			<stop offset="1" stop-color="#14423d" />
		</linearGradient>
		<radialGradient id="tide-sun" cx="0.38" cy="0.32" r="0.75">
			<stop offset="0" stop-color="#ffe08a" />
			<stop offset="0.55" stop-color="#f2b01e" />
			<stop offset="1" stop-color="#d9971a" />
		</radialGradient>
		<radialGradient id="tide-glow" cx="0.5" cy="0.5" r="0.5">
			<stop offset="0" stop-color="#f2b01e" stop-opacity="0.35" />
			<stop offset="1" stop-color="#f2b01e" stop-opacity="0" />
		</radialGradient>
	</defs>

	{#if sky}
		<rect width="320" height="120" fill="url(#tide-sky)" />

		{#each stars as star, i (i)}
			<circle class="star" cx={star.x} cy={star.y} r="1.3" style:animation-delay="{star.d}s" />
		{/each}

		<g class="sun">
			<circle cx="262" cy="60" r="56" fill="url(#tide-glow)" />
			<circle cx="262" cy="60" r="28" fill="url(#tide-sun)" />
			<circle
				cx="262"
				cy="60"
				r="20"
				fill="none"
				stroke="#0c1b1a"
				stroke-opacity="0.12"
				stroke-width="3"
			/>
		</g>
	{/if}

	{#if sky}
		{#each drops as drop, i (i)}
			<g>
				<circle class="drop" cx={drop.x} cy="22" r="5" style:animation-delay="{drop.delay}s" />
				<ellipse
					class="ripple"
					cx={drop.x}
					cy="64"
					rx="14"
					ry="3.2"
					style:animation-delay="{drop.delay}s"
				/>
			</g>
		{/each}
	{/if}

	<path class="wave w1" d={wave(62, 6)} fill="#036d67" />
	<path class="wave w2" d={wave(76, 5)} fill="#05a39b" fill-opacity="0.9" />
	<path class="wave w3" d={wave(92, 4)} fill="#0a7f78" />
	<path class="wave w4" d={wave(106, 3)} fill="#0c1b1a" fill-opacity="0.35" />
</svg>

<style>
	.tide {
		display: block;
		width: 100%;
	}

	.star {
		fill: #fbf7ee;
		opacity: 0.25;
		animation: twinkle 3.6s ease-in-out infinite;
	}

	.sun {
		animation: bob 7s ease-in-out infinite;
		transform-box: fill-box;
	}

	.wave {
		animation: drift linear infinite;
	}

	.w1 {
		animation-duration: 16s;
	}

	.w2 {
		animation-duration: 11s;
		animation-direction: reverse;
	}

	.w3 {
		animation-duration: 8s;
	}

	.w4 {
		animation-duration: 13s;
		animation-direction: reverse;
	}

	.drop {
		fill: #f2b01e;
		stroke: #ffe08a;
		stroke-width: 1.2;
		opacity: 0;
		animation: fall 6s cubic-bezier(0.5, 0, 0.9, 0.6) infinite;
	}

	.ripple {
		fill: none;
		stroke: #fbf7ee;
		stroke-width: 1.2;
		opacity: 0;
		transform-box: fill-box;
		transform-origin: center;
		animation: ripple 6s ease-out infinite;
	}

	@keyframes twinkle {
		50% {
			opacity: 0.9;
		}
	}

	@keyframes bob {
		50% {
			transform: translateY(-6px);
		}
	}

	@keyframes drift {
		to {
			transform: translateX(-320px);
		}
	}

	@keyframes fall {
		0% {
			opacity: 0;
			transform: translateY(0);
		}
		8% {
			opacity: 1;
		}
		30% {
			opacity: 1;
			transform: translateY(40px);
		}
		34%,
		100% {
			opacity: 0;
			transform: translateY(44px);
		}
	}

	@keyframes ripple {
		0%,
		29% {
			opacity: 0;
			transform: scale(0.2);
		}
		32% {
			opacity: 0.8;
		}
		55%,
		100% {
			opacity: 0;
			transform: scale(2.4);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.star,
		.sun,
		.wave,
		.drop,
		.ripple {
			animation: none;
		}

		.drop {
			opacity: 0;
		}
	}
</style>
