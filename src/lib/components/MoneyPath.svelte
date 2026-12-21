<script lang="ts">
	/**
	 * Direct bank-to-bank transfer diagram:
	 *
	 *   Top rail (solid, live):   You  ──▶  Your bank  ──▶  Host's bank
	 *   Sidecar (dashed, off-rail):          ChipIn (page & ledger only)
	 *
	 * Desktop: horizontal 3-column flow with animated coin & synchronized node halos.
	 * Mobile: dedicated left timeline gutter so the vertical glowing coin & trail
	 *         never collides with card borders or text.
	 * Honors `prefers-reduced-motion`.
	 */
	const uid = $props.id();
</script>

<div class="money-flow">
	<!-- Primary Direct Transfer Stage -->
	<div class="rail-stage">
		<div class="rail-header">
			<span class="rail-kicker">
				<span class="live-dot" aria-hidden="true"></span>
				Direct bank-to-bank rail
			</span>
			<span class="rail-note">0% platform fee · No ChipIn middleman</span>
		</div>

		<div class="stations-wrap">
			<!-- Animated rail track: dedicated left gutter on mobile, horizontal bar on desktop -->
			<div class="rail-track" aria-hidden="true">
				<span class="rail-base"></span>
				<span class="rail-beam"></span>
				<span class="rail-coin">
					<span class="coin-glyph">$</span>
				</span>
			</div>

			<ol class="stations">
				<li class="station-row">
					<span class="badge-disc step-1" aria-hidden="true">
						<span class="node-ring ring-1"></span>
						<svg viewBox="0 0 24 24">
							<rect x="6.5" y="2.5" width="11" height="19" rx="2.5" />
							<path d="M10.5 18.5h3" />
						</svg>
					</span>
					<div class="station-card">
						<span class="step-tag">01 · Start</span>
						<h4>You</h4>
						<p>Open a cause and pick the host’s account at your own bank.</p>
					</div>
				</li>

				<li class="station-row">
					<span class="badge-disc step-2" aria-hidden="true">
						<span class="node-ring ring-2"></span>
						<svg viewBox="0 0 24 24">
							<path d="M3 9.5 12 4l9 5.5" />
							<path d="M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 20h18" />
						</svg>
					</span>
					<div class="station-card">
						<span class="step-tag">02 · Transfer</span>
						<h4>Your bank</h4>
						<p>Send any amount straight from your usual online or mobile banking app.</p>
					</div>
				</li>

				<li class="station-row dest">
					<span class="badge-disc step-3" aria-hidden="true">
						<span class="node-ring ring-3"></span>
						<svg viewBox="0 0 24 24">
							<path
								d="M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.4 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10Z"
							/>
						</svg>
					</span>
					<div class="station-card dest-card">
						<span class="step-tag dest-tag">03 · Arrives directly</span>
						<h4>The host’s bank</h4>
						<p>Funds land directly in their account. They confirm, and you get a thank-you.</p>
					</div>
				</li>
			</ol>
		</div>
	</div>

	<!-- Dashed read-only telemetry bridge separating ChipIn from the money path -->
	<div class="bridge" aria-hidden="true">
		<span class="bridge-leg">
			<span class="dashed-v"></span>
			<span class="bridge-pill">Shows bank details</span>
		</span>
		<span class="bridge-leg">
			<span class="dashed-v"></span>
			<span class="bridge-pill">Host confirms receipt</span>
		</span>
	</div>

	<!-- Sidecar: ChipIn strictly off the money path -->
	<div class="sidecar on-dark">
		<div class="sidecar-left">
			<span class="chipin-tile" aria-hidden="true">
				<svg viewBox="0 0 512 512" width="46" height="46">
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
						stroke-opacity="0.18"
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
			</span>
			<div>
				<strong>ChipIn stays off the money path</strong>
				<p>
					Keeps the campaign page, host-confirmed progress bar, and thank-you wall — never holds,
					pools, or withdraws a single dollar.
				</p>
			</div>
		</div>
		<span class="custody-pill">Zero custody</span>
	</div>
</div>

<style>
	.money-flow {
		display: grid;
		gap: 0;
	}

	/* ---- Main Direct Rail Stage -------------------------------------------- */
	.rail-stage {
		padding: clamp(18px, 3.5vw, 32px);
		border: 1px solid var(--line);
		border-radius: var(--radius-lg);
		background: var(--surface);
		box-shadow: var(--shadow-md);
	}

	.rail-header {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2) var(--space-4);
		margin-bottom: var(--space-5);
		padding-bottom: var(--space-4);
		border-bottom: 1px solid var(--line);
	}

	.rail-kicker {
		display: inline-flex;
		align-items: center;
		gap: 8px;
		color: var(--ink);
		font-family: var(--font-display);
		font-size: var(--text-sm);
		font-weight: 700;
	}

	.live-dot {
		width: 9px;
		height: 9px;
		border-radius: 50%;
		background: var(--aqua);
		box-shadow: 0 0 0 3px var(--aqua-tint);
	}

	.rail-note {
		color: var(--aqua-deep);
		font-size: var(--text-xs);
		font-weight: 700;
		letter-spacing: 0.04em;
		text-transform: uppercase;
	}

	/* ---- Mobile Dedicated Timeline Gutter Layout --------------------------- */
	.stations-wrap {
		position: relative;
	}

	.stations {
		position: relative;
		display: grid;
		gap: var(--space-4);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.station-row {
		display: grid;
		grid-template-columns: 52px minmax(0, 1fr);
		gap: 14px;
		align-items: center;
	}

	.badge-disc {
		position: relative;
		z-index: 4;
		display: grid;
		width: 52px;
		height: 52px;
		place-items: center;
		border: 2.5px solid var(--aqua);
		border-radius: 50%;
		background: var(--surface);
		box-shadow: var(--shadow-sm);
	}

	.badge-disc.step-2 {
		border-color: var(--aqua-deep);
		background: var(--aqua-tint);
	}

	.badge-disc.step-3 {
		border-color: var(--gold-deep);
		background: var(--gold);
	}

	.badge-disc svg {
		width: 22px;
		height: 22px;
		fill: none;
		stroke: var(--ink);
		stroke-linecap: round;
		stroke-linejoin: round;
		stroke-width: 2;
	}

	.node-ring {
		position: absolute;
		inset: -6px;
		border: 2.5px solid var(--aqua);
		border-radius: 50%;
		opacity: 0;
		pointer-events: none;
	}

	.ring-1 {
		animation: pulse-1 4s ease-out infinite;
	}

	.ring-2 {
		border-color: var(--aqua-deep);
		animation: pulse-2 4s ease-out infinite;
	}

	.ring-3 {
		border-color: var(--gold);
		animation: pulse-3 4s ease-out infinite;
	}

	.station-card {
		display: grid;
		gap: 4px;
		padding: 14px 16px;
		border: 1px solid var(--line);
		border-radius: var(--radius-md);
		background: var(--paper);
	}

	.station-card.dest-card {
		border-color: #e4c678;
		background: var(--gold-tint);
	}

	.step-tag {
		color: var(--aqua-deep);
		font-size: 11px;
		font-weight: 700;
		letter-spacing: 0.08em;
		text-transform: uppercase;
	}

	.dest-tag {
		color: #7c5200;
	}

	.station-card h4 {
		margin: 0;
		color: var(--ink);
		font-family: var(--font-display);
		font-size: var(--text-md);
		line-height: 1.2;
	}

	.station-card p {
		margin: 0;
		color: var(--ink-60);
		font-size: var(--text-sm);
		line-height: 1.45;
	}

	.station-card.dest-card p {
		color: #3d3522;
	}

	/* Mobile vertical animated rail: starts at Node 1 center, ends at Node 3 center */
	.rail-track {
		position: absolute;
		z-index: 3;
		pointer-events: none;
		top: 58px;
		bottom: 66px;
		left: 23px;
		width: 6px;
	}

	.rail-base {
		position: absolute;
		inset: 0;
		overflow: hidden;
		border-radius: 999px;
		background: linear-gradient(180deg, var(--aqua), var(--gold));
		opacity: 0.28;
	}

	.rail-beam {
		position: absolute;
		top: 0;
		left: 0;
		width: 100%;
		height: 30%;
		border-radius: 999px;
		background: linear-gradient(180deg, transparent, var(--aqua), var(--gold));
		animation: beam-down 4s cubic-bezier(0.42, 0, 0.32, 1) infinite;
	}

	.rail-coin {
		position: absolute;
		top: 0;
		left: 50%;
		display: grid;
		width: 24px;
		height: 24px;
		margin-left: -12px;
		place-items: center;
		border: 2px solid var(--gold-deep);
		border-radius: 50%;
		background: var(--gold);
		color: var(--ink);
		box-shadow:
			0 2px 8px rgb(217 151 26 / 45%),
			0 0 0 5px rgb(242 176 30 / 26%);
		animation: coin-down 4s cubic-bezier(0.42, 0, 0.32, 1) infinite;
	}

	.coin-glyph {
		font-family: var(--font-display);
		font-size: 12px;
		font-weight: 800;
		line-height: 1;
	}

	@keyframes coin-down {
		0% {
			top: 0;
			opacity: 0;
			transform: scale(0.7);
		}
		10% {
			top: 0;
			opacity: 1;
			transform: scale(1);
		}
		42% {
			top: calc(50% - 12px);
			opacity: 1;
			transform: scale(1.04);
		}
		76% {
			top: calc(100% - 24px);
			opacity: 1;
			transform: scale(1);
		}
		88%,
		100% {
			top: calc(100% - 24px);
			opacity: 0;
			transform: scale(1.2);
		}
	}

	@keyframes beam-down {
		0% {
			top: -8%;
			opacity: 0;
		}
		14% {
			opacity: 0.9;
		}
		76% {
			top: 72%;
			opacity: 0.9;
		}
		90%,
		100% {
			top: 76%;
			opacity: 0;
		}
	}

	@keyframes pulse-1 {
		0%,
		4% {
			opacity: 0;
			transform: scale(0.92);
		}
		12% {
			opacity: 0.7;
			transform: scale(1.06);
		}
		26%,
		100% {
			opacity: 0;
			transform: scale(1.3);
		}
	}

	@keyframes pulse-2 {
		0%,
		36% {
			opacity: 0;
			transform: scale(0.92);
		}
		44% {
			opacity: 0.75;
			transform: scale(1.06);
		}
		58%,
		100% {
			opacity: 0;
			transform: scale(1.32);
		}
	}

	@keyframes pulse-3 {
		0%,
		70% {
			opacity: 0;
			transform: scale(0.92);
		}
		78% {
			opacity: 0.92;
			transform: scale(1.08);
		}
		100% {
			opacity: 0;
			transform: scale(1.38);
		}
	}

	/* ---- Dashed Bridge & ChipIn Sidecar ------------------------------------ */
	.bridge {
		display: flex;
		justify-content: space-around;
		gap: var(--space-3);
		padding: 0 var(--space-4);
	}

	.bridge-leg {
		position: relative;
		display: flex;
		height: 44px;
		align-items: center;
		justify-content: center;
	}

	.dashed-v {
		position: absolute;
		top: 0;
		bottom: 0;
		left: 50%;
		width: 0;
		border-left: 2px dashed rgb(5 163 155 / 55%);
	}

	.bridge-pill {
		position: relative;
		z-index: 1;
		padding: 3px 10px;
		border: 1px solid var(--line);
		border-radius: var(--radius-full);
		background: var(--paper);
		color: var(--ink-60);
		font-size: 11px;
		font-weight: 700;
		white-space: nowrap;
	}

	.sidecar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-4);
		padding: 18px 22px;
		border: 1px solid rgb(251 247 238 / 12%);
		border-radius: var(--radius-lg);
		background: var(--ink);
		color: var(--paper);
		box-shadow: var(--shadow-sm);
	}

	.sidecar-left {
		display: flex;
		align-items: center;
		gap: 14px;
		max-width: 64ch;
	}

	.chipin-tile {
		display: grid;
		width: 46px;
		height: 46px;
		flex: none;
		place-items: center;
		border-radius: 12px;
		box-shadow:
			0 0 0 1px rgb(255 255 255 / 12%),
			0 8px 20px -6px rgb(13 148 136 / 55%);
	}

	.chipin-tile svg {
		display: block;
		width: 46px;
		height: 46px;
	}

	.sidecar strong {
		display: block;
		margin-bottom: 2px;
		color: var(--paper);
		font-family: var(--font-display);
		font-size: var(--text-base);
	}

	.sidecar p {
		margin: 0;
		color: var(--on-ink-soft);
		font-size: var(--text-sm);
		line-height: 1.45;
	}

	.custody-pill {
		padding: 6px 14px;
		border: 1px solid rgb(20 190 178 / 38%);
		border-radius: var(--radius-full);
		background: rgb(20 190 178 / 14%);
		color: var(--aqua-bright);
		font-size: var(--text-xs);
		font-weight: 700;
		letter-spacing: 0.04em;
		text-transform: uppercase;
		white-space: nowrap;
	}

	/* ---- Desktop Horizontal Flow: Dedicated Top Rail Above Cards ----------- */
	@media (min-width: 860px) {
		.stations {
			grid-template-columns: repeat(3, minmax(0, 1fr));
			gap: var(--space-5);
		}

		.station-row {
			display: flex;
			flex-direction: column;
			align-items: center;
			gap: var(--space-4);
		}

		.badge-disc {
			width: 64px;
			height: 64px;
		}

		.badge-disc svg {
			width: 26px;
			height: 26px;
		}

		.station-card {
			width: 100%;
			flex: 1;
			justify-items: center;
			padding: var(--space-5);
			text-align: center;
		}

		.station-card h4 {
			font-size: var(--text-lg);
		}

		/* Horizontal track runs cleanly along the center of the 64px top discs (y = 32px) */
		.rail-track {
			top: 29px;
			right: calc(100% / 6);
			bottom: auto;
			left: calc(100% / 6);
			width: auto;
			height: 6px;
		}

		.rail-base {
			background: linear-gradient(90deg, var(--aqua), var(--gold));
		}

		.rail-beam {
			top: 0;
			left: 0;
			width: 28%;
			height: 100%;
			background: linear-gradient(90deg, transparent, var(--aqua), var(--gold));
			animation-name: beam-across;
		}

		.rail-coin {
			top: 50%;
			left: 0;
			width: 26px;
			height: 26px;
			margin-top: -13px;
			margin-left: 0;
			animation-name: coin-across;
		}

		@keyframes coin-across {
			0% {
				left: 0;
				opacity: 0;
				transform: scale(0.75);
			}
			10% {
				left: 0;
				opacity: 1;
				transform: scale(1);
			}
			42% {
				left: calc(50% - 13px);
				opacity: 1;
				transform: scale(1.04);
			}
			76% {
				left: calc(100% - 26px);
				opacity: 1;
				transform: scale(1);
			}
			88%,
			100% {
				left: calc(100% - 26px);
				opacity: 0;
				transform: scale(1.2);
			}
		}

		@keyframes beam-across {
			0% {
				left: -8%;
				opacity: 0;
			}
			14% {
				opacity: 0.9;
			}
			76% {
				left: 72%;
				opacity: 0.9;
			}
			90%,
			100% {
				left: 76%;
				opacity: 0;
			}
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.rail-beam,
		.rail-coin,
		.node-ring {
			animation: none;
		}

		.rail-beam,
		.node-ring {
			display: none;
		}

		.rail-coin {
			top: 50%;
			left: 50%;
			margin-top: -12px;
			margin-left: -12px;
			opacity: 1;
		}
	}
</style>
