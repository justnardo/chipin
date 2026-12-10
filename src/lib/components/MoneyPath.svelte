<script lang="ts">
	/**
	 * The architectural diagram that explains ChipIn in two seconds:
	 *
	 *   Top rail (solid, live):   You  ──▶  Your bank  ──▶  Host's bank
	 *   Sidecar (dashed, off-rail):          ChipIn (page & ledger only)
	 *
	 * A glowing gold coin travels strictly along the direct bank-to-bank rail
	 * and triggers a subtle confirmation halo at the host's bank — never passing
	 * through ChipIn. Horizontal on desktop, vertical on phones; respects
	 * `prefers-reduced-motion`.
	 */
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
			<!-- Animated rail track behind/between station icons -->
			<div class="rail-track" aria-hidden="true">
				<span class="rail-base"></span>
				<span class="rail-beam"></span>
				<span class="rail-coin">
					<span class="coin-glyph">$</span>
				</span>
			</div>

			<ol class="stations">
				<li class="station">
					<div class="station-top">
						<span class="badge-disc step-1" aria-hidden="true">
							<svg viewBox="0 0 24 24">
								<rect x="6.5" y="2.5" width="11" height="19" rx="2.5" />
								<path d="M10.5 18.5h3" />
							</svg>
						</span>
						<span class="step-tag">01 · Start</span>
					</div>
					<h4>You</h4>
					<p>Open a cause and pick the host’s account at your own bank.</p>
				</li>

				<li class="station">
					<div class="station-top">
						<span class="badge-disc step-2" aria-hidden="true">
							<svg viewBox="0 0 24 24">
								<path d="M3 9.5 12 4l9 5.5" />
								<path d="M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 20h18" />
							</svg>
						</span>
						<span class="step-tag">02 · Transfer</span>
					</div>
					<h4>Your bank or wallet</h4>
					<p>Send any amount straight from your usual banking app or SandDollar.</p>
				</li>

				<li class="station dest">
					<div class="station-top">
						<span class="badge-disc step-3" aria-hidden="true">
							<span class="arrival-ring"></span>
							<svg viewBox="0 0 24 24">
								<path
									d="M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.4 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10Z"
								/>
							</svg>
						</span>
						<span class="step-tag dest-tag">03 · Arrives directly</span>
					</div>
					<h4>The host’s bank</h4>
					<p>Funds land directly in their account. They confirm, and you get a thank-you.</p>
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
				<span class="tile-coin"></span>
				<span class="tile-stem"></span>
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
		padding: clamp(20px, 3.5vw, 32px);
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
		margin-bottom: var(--space-6);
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

	.station {
		position: relative;
		display: grid;
		gap: 6px;
		padding: var(--space-4) var(--space-4) var(--space-4) 76px;
		border: 1px solid var(--line);
		border-radius: var(--radius-md);
		background: var(--paper);
	}

	.station.dest {
		border-color: #e4c678;
		background: var(--gold-tint);
	}

	.station-top {
		display: flex;
		align-items: center;
		gap: var(--space-3);
	}

	.badge-disc {
		position: absolute;
		z-index: 4;
		top: 18px;
		left: 14px;
		display: grid;
		width: 48px;
		height: 48px;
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

	.arrival-ring {
		position: absolute;
		inset: -6px;
		border: 2.5px solid var(--gold);
		border-radius: 50%;
		opacity: 0;
		animation: arrival-pulse 3.8s ease-out infinite;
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

	.station h4 {
		margin: 0;
		color: var(--ink);
		font-family: var(--font-display);
		font-size: var(--text-lg);
		line-height: 1.2;
	}

	.station p {
		margin: 0;
		color: var(--ink-60);
		font-size: var(--text-sm);
		line-height: 1.45;
	}

	.station.dest p {
		color: #3d3522;
	}

	/* ---- Vertical Mobile Track --------------------------------------------- */
	.rail-track {
		position: absolute;
		z-index: 3;
		pointer-events: none;
		top: 42px;
		bottom: 42px;
		left: 36px;
		width: 6px;
	}

	.rail-base {
		position: absolute;
		inset: 0;
		border-radius: 999px;
		background: linear-gradient(180deg, var(--aqua), var(--gold));
		opacity: 0.35;
	}

	.rail-beam {
		position: absolute;
		top: 0;
		left: 0;
		width: 100%;
		height: 36%;
		border-radius: 999px;
		background: linear-gradient(180deg, transparent, var(--aqua), var(--gold));
		animation: beam-down 3.8s cubic-bezier(0.45, 0, 0.35, 1) infinite;
	}

	.rail-coin {
		position: absolute;
		top: 0;
		left: 50%;
		display: grid;
		width: 26px;
		height: 26px;
		margin-left: -13px;
		place-items: center;
		border: 2.5px solid var(--gold-deep);
		border-radius: 50%;
		background: var(--gold);
		color: var(--ink);
		box-shadow:
			0 2px 8px rgb(217 151 26 / 45%),
			0 0 0 5px rgb(242 176 30 / 24%);
		animation: coin-down 3.8s cubic-bezier(0.45, 0, 0.35, 1) infinite;
	}

	.coin-glyph {
		font-family: var(--font-display);
		font-size: 13px;
		font-weight: 800;
		line-height: 1;
	}

	@keyframes coin-down {
		0% {
			top: 0;
			opacity: 0;
			transform: scale(0.75);
		}
		10% {
			opacity: 1;
			transform: scale(1);
		}
		76% {
			top: calc(100% - 26px);
			opacity: 1;
			transform: scale(1);
		}
		88% {
			top: calc(100% - 26px);
			opacity: 0;
			transform: scale(1.18);
		}
		100% {
			top: calc(100% - 26px);
			opacity: 0;
		}
	}

	@keyframes beam-down {
		0% {
			top: -10%;
			opacity: 0;
		}
		15% {
			opacity: 0.9;
		}
		76% {
			top: 72%;
			opacity: 0.85;
		}
		90%,
		100% {
			top: 76%;
			opacity: 0;
		}
	}

	@keyframes arrival-pulse {
		0%,
		70% {
			opacity: 0;
			transform: scale(0.92);
		}
		78% {
			opacity: 0.9;
			transform: scale(1.06);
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
		display: flex;
		width: 46px;
		height: 46px;
		flex: none;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 4px;
		border-radius: 13px;
		background: linear-gradient(145deg, #08b3aa, #036d67);
	}

	.tile-coin {
		width: 11px;
		height: 11px;
		border-radius: 50%;
		background: var(--gold);
	}

	.tile-stem {
		width: 9px;
		height: 15px;
		border-radius: 5px;
		background: var(--paper);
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

	/* ---- Desktop Horizontal Flow ------------------------------------------- */
	@media (min-width: 860px) {
		.stations {
			grid-template-columns: repeat(3, minmax(0, 1fr));
			gap: var(--space-6);
		}

		.station {
			display: flex;
			flex-direction: column;
			align-items: center;
			padding: var(--space-5);
			text-align: center;
		}

		.station-top {
			flex-direction: column;
			gap: 10px;
			margin-bottom: 4px;
		}

		.badge-disc {
			position: relative;
			z-index: 4;
			top: auto;
			left: auto;
			width: 64px;
			height: 64px;
		}

		.badge-disc svg {
			width: 26px;
			height: 26px;
		}

		.rail-track {
			z-index: 3;
			pointer-events: none;
			top: 52px;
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
				opacity: 1;
				transform: scale(1);
			}
			76% {
				left: calc(100% - 26px);
				opacity: 1;
				transform: scale(1);
			}
			88% {
				left: calc(100% - 26px);
				opacity: 0;
				transform: scale(1.18);
			}
			100% {
				left: calc(100% - 26px);
				opacity: 0;
			}
		}

		@keyframes beam-across {
			0% {
				left: -8%;
				opacity: 0;
			}
			15% {
				opacity: 0.9;
			}
			76% {
				left: 72%;
				opacity: 0.85;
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
		.arrival-ring {
			animation: none;
		}

		.rail-beam,
		.arrival-ring {
			display: none;
		}

		.rail-coin {
			top: 50%;
			left: 50%;
			margin-top: -13px;
			margin-left: -13px;
			opacity: 1;
		}
	}
</style>
