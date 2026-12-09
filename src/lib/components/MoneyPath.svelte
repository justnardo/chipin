<script lang="ts">
	/**
	 * The one picture that explains ChipIn: money goes from your bank straight
	 * to the host's bank, and ChipIn sits off to the side keeping the page and
	 * the record. A gold coin travels the path and never passes through ChipIn.
	 *
	 * Horizontal on wide screens, vertical on phones. The text alternative is
	 * the list of steps itself, so the drawing is decorative.
	 */
</script>

<div class="path">
	<div class="record">
		<span class="record-mark"><span class="i">i</span></span>
		<div>
			<strong>ChipIn</strong>
			<span>Keeps the page, the record and the thank-you. Never the money.</span>
		</div>
	</div>

	<div class="nodes-wrap">
		<ol class="nodes">
			<li class="node">
				<span class="disc">
					<svg viewBox="0 0 24 24" aria-hidden="true"
						><rect x="6.5" y="2.5" width="11" height="19" rx="2.5" /><path d="M10.5 18.5h3" /></svg
					>
				</span>
				<strong>You</strong>
				<span>Pick a cause and see the host's bank details.</span>
			</li>
			<li class="node">
				<span class="disc">
					<svg viewBox="0 0 24 24" aria-hidden="true"
						><path d="M3 9.5 12 4l9 5.5" /><path
							d="M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 20h18"
						/></svg
					>
				</span>
				<strong>Your bank</strong>
				<span>Send any amount, the way you always do.</span>
			</li>
			<li class="node gold">
				<span class="disc">
					<svg viewBox="0 0 24 24" aria-hidden="true"
						><path
							d="M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.4 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10Z"
						/></svg
					>
				</span>
				<strong>The host's bank</strong>
				<span>It lands with them. They confirm it, and you get a thank-you.</span>
			</li>
		</ol>

		<div class="track" aria-hidden="true">
			<span class="line"></span>
			<span class="coin"></span>
		</div>
	</div>
</div>

<style>
	.path {
		position: relative;
		display: grid;
		gap: var(--space-5);
	}

	/* ChipIn, off to the side, joined by a dotted line it never crosses. */
	.record {
		display: flex;
		align-items: center;
		gap: 14px;
		max-width: 420px;
		padding: 14px 18px;
		border: 2px dashed rgb(5 163 155 / 55%);
		border-radius: 20px;
		background: var(--surface);
	}

	.record strong {
		display: block;
		font-family: var(--font-display);
		font-size: var(--text-lg);
	}

	.record span {
		color: var(--ink-60);
		font-size: var(--text-sm);
	}

	.record-mark {
		position: relative;
		display: grid;
		width: 48px;
		height: 48px;
		flex: none;
		place-items: center;
		border-radius: 14px;
		background: var(--ink);
	}

	.record-mark .i {
		color: var(--paper);
		font-family: var(--font-display);
		font-size: 30px;
		font-weight: 800;
		line-height: 1;
	}

	.record-mark::after {
		position: absolute;
		top: 7px;
		left: 50%;
		width: 10px;
		height: 10px;
		margin-left: -4px;
		border-radius: 50%;
		background: var(--gold);
		content: '';
	}

	.nodes-wrap {
		position: relative;
	}

	.nodes {
		position: relative;
		z-index: 1;
		display: grid;
		gap: var(--space-6);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.node {
		display: grid;
		grid-template-columns: 64px minmax(0, 1fr);
		column-gap: var(--space-4);
		align-items: center;
	}

	.disc {
		display: grid;
		width: 64px;
		height: 64px;
		grid-row: span 2;
		place-items: center;
		border: 3px solid var(--aqua);
		border-radius: 50%;
		background: var(--surface);
	}

	.node.gold .disc {
		border-color: var(--gold);
		background: var(--gold-tint);
	}

	.disc svg {
		width: 28px;
		height: 28px;
		fill: none;
		stroke: var(--ink);
		stroke-linecap: round;
		stroke-linejoin: round;
		stroke-width: 1.8;
	}

	.node strong {
		align-self: end;
		font-family: var(--font-display);
		font-size: var(--text-lg);
	}

	.node span:last-child {
		align-self: start;
		color: var(--ink-60);
		font-size: var(--text-sm);
	}

	/* Phone: the track runs down behind the discs. */
	.track {
		position: absolute;
		top: 32px;
		bottom: 32px;
		left: 31px;
		width: 4px;
	}

	.line {
		position: absolute;
		inset: 0;
		border-radius: 2px;
		background: linear-gradient(var(--aqua), var(--gold));
	}

	.coin {
		position: absolute;
		left: 50%;
		width: 22px;
		height: 22px;
		margin-left: -11px;
		border: 3px solid var(--gold-deep);
		border-radius: 50%;
		background: var(--gold);
		box-shadow: 0 0 0 6px rgb(242 176 30 / 25%);
		animation: down 4.2s cubic-bezier(0.6, 0, 0.4, 1) infinite;
	}

	@keyframes down {
		0% {
			top: 0;
			opacity: 0;
		}
		10% {
			opacity: 1;
		}
		85% {
			opacity: 1;
		}
		100% {
			top: calc(100% - 22px);
			opacity: 0;
		}
	}

	@media (min-width: 860px) {
		.record {
			margin-inline: auto;
		}

		.nodes {
			grid-template-columns: repeat(3, minmax(0, 1fr));
			gap: var(--space-5);
		}

		.node {
			grid-template-columns: 1fr;
			justify-items: center;
			row-gap: 6px;
			text-align: center;
		}

		.disc {
			width: 76px;
			height: 76px;
			grid-row: auto;
			margin-bottom: 6px;
		}

		.track {
			top: 36px;
			right: calc(100% / 6);
			bottom: auto;
			left: calc(100% / 6);
			width: auto;
			height: 4px;
		}

		.line {
			background: linear-gradient(90deg, var(--aqua), var(--gold));
		}

		.coin {
			top: 50%;
			left: 0;
			margin-top: -11px;
			margin-left: 0;
			animation-name: across;
		}

		@keyframes across {
			0% {
				left: 0;
				opacity: 0;
			}
			10% {
				opacity: 1;
			}
			85% {
				opacity: 1;
			}
			100% {
				left: calc(100% - 22px);
				opacity: 0;
			}
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.coin {
			display: none;
		}
	}
</style>
