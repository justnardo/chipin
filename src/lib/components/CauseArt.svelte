<script lang="ts">
	/**
	 * A small flat illustration for each kind of cause, in ChipIn's colours.
	 *
	 * Drawn, not photographed: a picture of real people over a cause they have
	 * nothing to do with needs a disclosure, and a drawing does not. Decorative
	 * (aria-hidden); the label beside it says what it is.
	 */
	type Cause = 'Community' | 'Medical' | 'Education' | 'Funeral' | 'Emergency' | 'Other';
	let { cause }: { cause: Cause } = $props();
</script>

<svg
	class="art"
	viewBox="0 0 160 112"
	preserveAspectRatio="xMidYMid slice"
	aria-hidden="true"
	focusable="false"
>
	{#if cause === 'Medical'}
		<rect width="160" height="112" fill="#FBEECD" />
		<circle cx="128" cy="24" r="30" fill="#F2B01E" opacity="0.35" />
		<path
			class="pulse"
			d="M0 78h40l8-14 10 28 12-40 10 26h80"
			fill="none"
			stroke="#05A39B"
			stroke-width="4"
			stroke-linecap="round"
			stroke-linejoin="round"
		/>
		<path
			d="M80 86S50 68 50 47a15 15 0 0 1 30-5 15 15 0 0 1 30 5c0 21-30 39-30 39Z"
			fill="#0C1B1A"
		/>
		<path d="M80 46v18M71 55h18" stroke="#F2B01E" stroke-width="5" stroke-linecap="round" />
	{:else if cause === 'Community'}
		<rect width="160" height="112" fill="#E3F4F2" />
		<circle class="sun" cx="126" cy="26" r="14" fill="#F2B01E" />
		<path d="M14 98V62l22-18 22 18v36Z" fill="#05A39B" />
		<path d="M58 98V54l26-22 26 22v44Z" fill="#0C1B1A" />
		<path d="M110 98V64l20-16 20 16v34Z" fill="#036D67" />
		<rect x="77" y="74" width="14" height="24" rx="7" fill="#F2B01E" />
		<rect x="28" y="70" width="12" height="12" rx="2" fill="#FBF7EE" />
		<rect x="124" y="72" width="12" height="12" rx="2" fill="#FBF7EE" />
		<path d="M84 22v-8" stroke="#0C1B1A" stroke-width="3" stroke-linecap="round" />
		<path d="M80 16h8" stroke="#0C1B1A" stroke-width="3" stroke-linecap="round" />
		<rect y="98" width="160" height="14" fill="#036D67" opacity="0.25" />
	{:else if cause === 'Education'}
		<rect width="160" height="112" fill="#FBEECD" />
		<circle class="sun" cx="30" cy="26" r="10" fill="#05A39B" opacity="0.5" />
		<path
			d="M30 92c18-8 32-8 50 0V44c-18-8-32-8-50 0Z"
			fill="#FBF7EE"
			stroke="#0C1B1A"
			stroke-width="3"
		/>
		<path
			d="M130 92c-18-8-32-8-50 0V44c18-8 32-8 50 0Z"
			fill="#FBF7EE"
			stroke="#0C1B1A"
			stroke-width="3"
		/>
		<path
			d="M40 56h28M40 66h28M92 56h28M92 66h20"
			stroke="#05A39B"
			stroke-width="3"
			stroke-linecap="round"
		/>
		<path d="m80 14 30 12-30 12-30-12Z" fill="#0C1B1A" />
		<path d="M104 28v14" stroke="#F2B01E" stroke-width="3" stroke-linecap="round" />
		<circle cx="104" cy="44" r="4" fill="#F2B01E" />
	{:else if cause === 'Funeral'}
		<rect width="160" height="112" fill="#E3F4F2" />
		<circle cx="80" cy="50" r="34" fill="#FBF7EE" />
		<path d="M80 100V58" stroke="#036D67" stroke-width="4" stroke-linecap="round" />
		<path
			d="M80 80c-10-10-22-10-30-6 6 10 18 12 30 6ZM80 86c10-10 22-10 30-6-6 10-18 12-30 6Z"
			fill="#05A39B"
		/>
		<path
			d="M80 58c-14 0-20-12-20-26 10 0 17 5 20 12 3-7 10-12 20-12 0 14-6 26-20 26Z"
			fill="#FBF7EE"
			stroke="#0C1B1A"
			stroke-width="3"
			stroke-linejoin="round"
		/>
		<circle cx="80" cy="44" r="4" fill="#F2B01E" />
		<rect y="100" width="160" height="12" fill="#036D67" opacity="0.25" />
	{:else if cause === 'Emergency'}
		<rect width="160" height="112" fill="#0C1B1A" />
		<g class="spin">
			<path
				d="M80 22a34 34 0 0 1 30 18M80 90a34 34 0 0 1-30-18"
				fill="none"
				stroke="#05A39B"
				stroke-width="6"
				stroke-linecap="round"
			/>
			<path
				d="M98 30a24 24 0 0 0-30 4M62 82a24 24 0 0 0 30-4"
				fill="none"
				stroke="#FBF7EE"
				stroke-width="4"
				stroke-linecap="round"
				opacity="0.7"
			/>
			<circle cx="80" cy="56" r="10" fill="#F2B01E" />
		</g>
		<path d="M0 96q20-8 40 0t40 0 40 0 40 0v16H0Z" fill="#05A39B" />
	{:else}
		<rect width="160" height="112" fill="#FBEECD" />
		<path d="M36 96c10-18 30-24 44-24s34 6 44 24Z" fill="#05A39B" />
		<circle
			class="coin c1"
			cx="58"
			cy="40"
			r="12"
			fill="#F2B01E"
			stroke="#0C1B1A"
			stroke-width="3"
		/>
		<circle
			class="coin c2"
			cx="84"
			cy="28"
			r="14"
			fill="#F2B01E"
			stroke="#0C1B1A"
			stroke-width="3"
		/>
		<circle
			class="coin c3"
			cx="108"
			cy="44"
			r="11"
			fill="#F2B01E"
			stroke="#0C1B1A"
			stroke-width="3"
		/>
	{/if}
</svg>

<style>
	.art {
		display: block;
		width: 100%;
		height: 100%;
	}

	.sun,
	.coin {
		animation: bob 5s ease-in-out infinite;
	}

	.c2 {
		animation-delay: -1.6s;
	}

	.c3 {
		animation-delay: -3.2s;
	}

	.spin {
		transform-origin: 80px 56px;
		animation: spin 9s linear infinite;
	}

	.pulse {
		stroke-dasharray: 260;
		animation: trace 3.5s ease-in-out infinite;
	}

	@keyframes bob {
		50% {
			transform: translateY(-4px);
		}
	}

	@keyframes spin {
		to {
			transform: rotate(-360deg);
		}
	}

	@keyframes trace {
		0% {
			stroke-dashoffset: 260;
		}
		60%,
		100% {
			stroke-dashoffset: 0;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.sun,
		.coin,
		.spin,
		.pulse {
			animation: none;
		}
	}
</style>
