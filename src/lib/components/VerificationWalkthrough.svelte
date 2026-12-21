<script lang="ts">
	/**
	 * Interactive 4-step visual walkthrough helping hosts verify reported bank
	 * transfers against their own Bahamian bank statement before marking a gift
	 * received.
	 */
	let {
		label = 'Help me understand how to verify',
		compact = false
	}: {
		label?: string;
		compact?: boolean;
	} = $props();

	const uid = $props.id();
	let open = $state(false);
	let step = $state<0 | 1 | 2 | 3>(0);
	let dialog = $state<HTMLDialogElement | null>(null);

	const STEPS = [
		{
			num: 1,
			short: 'Check bank',
			title: 'Open your own Bahamian banking app',
			body: 'ChipIn never accesses, connects to, or touches your bank account. Always open your own banking app (RBC, CIBC, Scotiabank, Fidelity, Bank of The Bahamas, or Commonwealth Bank) and check your real deposit history first.'
		},
		{
			num: 2,
			short: 'Match details',
			title: 'Match the amount, date, and reference',
			body: 'Compare the deposit on your bank statement against the donor’s report and uploaded screenshot. Same-bank transfers often arrive the same day; cross-bank ACH transfers typically take 2 to 5 business days.'
		},
		{
			num: 3,
			short: 'Take action',
			title: 'Choose the button that matches your bank',
			body: 'Each reported transfer gives you three clear options. Only mark a transfer received once the money has actually landed in your bank account — that is what updates your public campaign total.'
		},
		{
			num: 4,
			short: 'Stay safe',
			title: 'Unsure? Never guess from a screenshot',
			body: 'A screenshot helps you find the transfer faster, but it is never proof by itself. If a cross-bank transfer is still clearing, wait 2–5 business days or use Ask donor. If anything looks suspicious, email hello@chipin242.com.'
		}
	] as const;

	const current = $derived(STEPS[step]);

	$effect(() => {
		const el = dialog;
		if (!el) return;
		if (open) {
			if (!el.open) el.showModal();
		} else if (el.open) {
			el.close();
		}
	});

	function showWalkthrough() {
		step = 0;
		open = true;
	}

	function closeWalkthrough() {
		open = false;
	}

	function nextStep() {
		if (step < 3) step = (step + 1) as 0 | 1 | 2 | 3;
		else closeWalkthrough();
	}

	function prevStep() {
		if (step > 0) step = (step - 1) as 0 | 1 | 2 | 3;
	}
</script>

<button type="button" class="help-trigger" class:compact onclick={showWalkthrough}>
	<svg viewBox="0 0 20 20" aria-hidden="true">
		<circle cx="10" cy="10" r="8"></circle>
		<path d="M7.8 7.6a2.3 2.3 0 0 1 4.4.8c0 1.4-2.2 1.8-2.2 3.1M10 14.3h.01"></path>
	</svg>
	<span>{label}</span>
</button>

<dialog
	bind:this={dialog}
	class="guide-dialog"
	aria-labelledby={`${uid}-title`}
	onclick={(e) => {
		if (e.target === dialog) closeWalkthrough();
	}}
	oncancel={() => (open = false)}
>
	<div class="guide-sheet">
		<header class="guide-head">
			<div>
				<p class="eyebrow">Host verification walkthrough · Step {current.num} of 4</p>
				<h2 id={`${uid}-title`}>{current.title}</h2>
			</div>
			<button
				type="button"
				class="icon-close"
				aria-label="Close walkthrough"
				onclick={closeWalkthrough}
			>
				<svg viewBox="0 0 24 24" aria-hidden="true">
					<path d="M6 6l12 12M18 6 6 18"></path>
				</svg>
			</button>
		</header>

		<nav class="step-pills" aria-label="Walkthrough steps">
			{#each STEPS as s, idx (s.num)}
				<button
					type="button"
					class="step-pill"
					class:active={step === idx}
					class:done={step > idx}
					onclick={() => (step = idx as 0 | 1 | 2 | 3)}
				>
					<span class="pill-n">{step > idx ? '✓' : s.num}</span>
					<span>{s.short}</span>
				</button>
			{/each}
		</nav>

		<div class="guide-body">
			<div class="visual-stage" aria-hidden="true">
				{#if step === 0}
					<!-- Visual 1: Bank statement check -->
					<div class="vis-bank">
						<div class="bank-phone">
							<div class="bank-bar">
								<span class="dot"></span>
								<strong>Your Bahamian Bank</strong>
								<span class="tag">Direct</span>
							</div>
							<div class="bank-row highlight">
								<div>
									<strong>Incoming transfer</strong>
									<span>Ref #4821 · Today</span>
								</div>
								<strong class="amt">+BSD $150.00</strong>
							</div>
							<div class="bank-row">
								<div>
									<strong>Previous deposit</strong>
									<span>Yesterday</span>
								</div>
								<span>+BSD $50.00</span>
							</div>
						</div>
						<div class="bank-note">
							<span>No bank logins shared</span>
							<span>ChipIn never holds funds</span>
						</div>
					</div>
				{:else if step === 1}
					<!-- Visual 2: Side-by-side receipt vs bank match -->
					<div class="vis-match">
						<div class="match-card">
							<span class="m-eyebrow">Donor report &amp; receipt</span>
							<div class="m-line"><span>Amount</span><strong>BSD $150.00</strong></div>
							<div class="m-line"><span>Bank</span><strong>RBC → RBC</strong></div>
							<div class="m-line"><span>Ref</span><strong>#4821</strong></div>
						</div>
						<div class="match-mid">
							<span class="match-eq">✓</span>
							<span>Compare</span>
						</div>
						<div class="match-card bank">
							<span class="m-eyebrow">Your bank statement</span>
							<div class="m-line"><span>Deposit</span><strong>+BSD $150.00</strong></div>
							<div class="m-line"><span>Status</span><strong>Cleared</strong></div>
							<div class="m-line"><span>Ref</span><strong>#4821</strong></div>
						</div>
					</div>
				{:else if step === 2}
					<!-- Visual 3: The 3 verification buttons explained -->
					<div class="vis-actions">
						<div class="act-tile confirm">
							<span class="act-badge">✓ Confirm received</span>
							<p>Deposit is in your bank. Updates public total &amp; thanks donor.</p>
						</div>
						<div class="act-tile ask">
							<span class="act-badge">? Ask donor</span>
							<p>Missing reference or blurry receipt. Sends them a quick question.</p>
						</div>
						<div class="act-tile missing">
							<span class="act-badge">✕ Not found</span>
							<p>Nothing landed after 2–5 business days. Keeps total accurate.</p>
						</div>
					</div>
				{:else}
					<!-- Visual 4: Clearing times & safety checklist -->
					<div class="vis-safety">
						<div class="safe-row">
							<span class="safe-ico">⚡</span>
							<div>
								<strong>Same-bank transfer</strong>
								<span>Often arrives the same day</span>
							</div>
						</div>
						<div class="safe-row">
							<span class="safe-ico">🏦</span>
							<div>
								<strong>Cross-bank ACH transfer</strong>
								<span>Allow 2–5 business days before marking Not found</span>
							</div>
						</div>
						<div class="safe-row">
							<span class="safe-ico">🛡️</span>
							<div>
								<strong>Need a second pair of eyes?</strong>
								<span>Email hello@chipin242.com anytime</span>
							</div>
						</div>
					</div>
				{/if}
			</div>

			<p class="guide-copy">{current.body}</p>
		</div>

		<footer class="guide-foot">
			<button type="button" class="btn-outline" onclick={prevStep} disabled={step === 0}>
				← Back
			</button>
			<button type="button" class="btn-primary" onclick={nextStep}>
				{step < 3 ? 'Next step →' : 'Got it, ready to verify'}
			</button>
		</footer>
	</div>
</dialog>

<style>
	.help-trigger {
		display: inline-flex;
		min-height: 36px;
		align-items: center;
		gap: 7px;
		padding: 0 14px;
		border: 1.5px solid rgb(4 118 110 / 26%);
		border-radius: var(--radius-full);
		background: var(--aqua-tint);
		color: var(--aqua-deep);
		font: inherit;
		font-size: var(--text-xs);
		font-weight: 700;
		cursor: pointer;
		transition:
			background-color var(--dur-fast) var(--ease),
			border-color var(--dur-fast) var(--ease),
			color var(--dur-fast) var(--ease);
	}

	.help-trigger.compact {
		min-height: 34px;
		padding: 0 12px;
	}

	.help-trigger:hover {
		border-color: var(--aqua-deep);
		background: var(--aqua-deep);
		color: #fff;
	}

	.help-trigger svg {
		width: 16px;
		height: 16px;
		flex: none;
		fill: none;
		stroke: currentColor;
		stroke-width: 1.8;
		stroke-linecap: round;
		stroke-linejoin: round;
	}

	.guide-dialog {
		width: min(600px, calc(100vw - 24px));
		max-width: none;
		max-height: min(90dvh, 720px);
		margin: auto;
		padding: 0;
		border: 0;
		color: var(--ink);
		background: transparent;
	}

	.guide-dialog::backdrop {
		background: rgb(12 27 26 / 58%);
		backdrop-filter: blur(4px);
	}

	.guide-sheet {
		display: flex;
		flex-direction: column;
		max-height: min(90dvh, 720px);
		border: 1px solid var(--line);
		border-radius: 24px;
		background: var(--paper);
		box-shadow: 0 24px 70px rgb(12 27 26 / 34%);
		overflow: hidden;
	}

	.guide-head {
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		gap: 12px;
		padding: 20px 22px 14px;
		background: var(--surface);
		border-bottom: 1px solid var(--line);
	}

	.eyebrow {
		margin: 0 0 3px;
		color: var(--aqua-deep);
		font-size: 11px;
		font-weight: 800;
		letter-spacing: 0.08em;
		text-transform: uppercase;
	}

	.guide-head h2 {
		margin: 0;
		font-size: clamp(1.15rem, 2.5vw, 1.38rem);
		line-height: 1.2;
		letter-spacing: -0.02em;
	}

	.icon-close {
		display: grid;
		width: 36px;
		height: 36px;
		flex: none;
		place-items: center;
		padding: 0;
		border: 1px solid var(--line);
		border-radius: 50%;
		background: var(--paper);
		color: var(--ink);
		cursor: pointer;
	}

	.icon-close:hover {
		background: var(--paper-2);
	}

	.icon-close svg {
		width: 18px;
		height: 18px;
		fill: none;
		stroke: currentColor;
		stroke-width: 2;
		stroke-linecap: round;
	}

	.step-pills {
		display: grid;
		grid-template-columns: repeat(4, minmax(0, 1fr));
		gap: 6px;
		padding: 12px 22px;
		background: var(--surface);
		border-bottom: 1px solid var(--line);
	}

	.step-pill {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 6px;
		padding: 7px 8px;
		border: 1px solid var(--line);
		border-radius: 10px;
		background: var(--paper);
		color: var(--ink-60);
		font: inherit;
		font-size: 11.5px;
		font-weight: 700;
		cursor: pointer;
		transition:
			background-color var(--dur-fast) var(--ease),
			border-color var(--dur-fast) var(--ease),
			color var(--dur-fast) var(--ease);
	}

	.step-pill.active {
		border-color: var(--aqua-deep);
		background: var(--aqua-tint);
		color: var(--aqua-deep);
	}

	.step-pill.done {
		border-color: rgb(4 118 110 / 24%);
		color: var(--ink);
	}

	.pill-n {
		display: grid;
		width: 18px;
		height: 18px;
		flex: none;
		place-items: center;
		border-radius: 50%;
		background: var(--surface);
		font-size: 10px;
		font-weight: 800;
	}

	.step-pill.active .pill-n,
	.step-pill.done .pill-n {
		background: var(--aqua-deep);
		color: #fff;
	}

	@media (max-width: 520px) {
		.step-pill span:last-child {
			display: none;
		}
	}

	.guide-body {
		display: grid;
		gap: 16px;
		padding: 18px 22px;
		overflow-y: auto;
	}

	.visual-stage {
		padding: 18px;
		border: 1px solid var(--line);
		border-radius: 18px;
		background: linear-gradient(155deg, var(--surface) 0%, var(--paper-2) 100%);
	}

	.guide-copy {
		margin: 0;
		color: var(--ink-60);
		font-size: var(--text-sm);
		line-height: 1.6;
	}

	/* Visual 1: Bank statement */
	.vis-bank {
		display: grid;
		gap: 12px;
	}

	.bank-phone {
		display: grid;
		gap: 8px;
		padding: 14px;
		border: 1px solid var(--line);
		border-radius: 14px;
		background: #fff;
		box-shadow: 0 8px 22px -12px rgb(12 27 26 / 20%);
	}

	.bank-bar {
		display: flex;
		align-items: center;
		gap: 8px;
		font-size: 12px;
	}

	.bank-bar .dot {
		width: 9px;
		height: 9px;
		border-radius: 50%;
		background: var(--aqua-deep);
	}

	.bank-bar .tag {
		margin-left: auto;
		padding: 2px 8px;
		border-radius: var(--radius-full);
		background: var(--aqua-tint);
		color: var(--aqua-deep);
		font-size: 10px;
		font-weight: 800;
	}

	.bank-row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 10px;
		padding: 10px 12px;
		border-radius: 10px;
		background: var(--paper);
		font-size: 12px;
	}

	.bank-row.highlight {
		border: 1.5px solid var(--aqua-deep);
		background: var(--aqua-tint);
	}

	.bank-row div {
		display: grid;
		gap: 1px;
	}

	.bank-row span {
		color: var(--ink-60);
		font-size: 11px;
	}

	.bank-row .amt {
		color: var(--aqua-deep);
	}

	.bank-note {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: 8px;
	}

	.bank-note span {
		padding: 4px 10px;
		border: 1px solid var(--line);
		border-radius: var(--radius-full);
		background: var(--surface);
		color: var(--ink-60);
		font-size: 11px;
		font-weight: 700;
	}

	/* Visual 2: Match */
	.vis-match {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
		align-items: center;
		gap: 10px;
	}

	@media (max-width: 520px) {
		.vis-match {
			grid-template-columns: 1fr;
		}
	}

	.match-card {
		display: grid;
		gap: 6px;
		padding: 12px;
		border: 1px solid var(--line);
		border-radius: 12px;
		background: #fff;
		font-size: 11.5px;
	}

	.match-card.bank {
		border-color: rgb(4 118 110 / 32%);
	}

	.m-eyebrow {
		color: var(--aqua-deep);
		font-size: 10px;
		font-weight: 800;
		text-transform: uppercase;
		letter-spacing: 0.05em;
	}

	.m-line {
		display: flex;
		justify-content: space-between;
		gap: 8px;
		padding-top: 4px;
		border-top: 1px dashed var(--line);
	}

	.m-line span {
		color: var(--ink-60);
	}

	.match-mid {
		display: grid;
		justify-items: center;
		gap: 3px;
		font-size: 10px;
		font-weight: 700;
		color: var(--aqua-deep);
	}

	.match-eq {
		display: grid;
		width: 28px;
		height: 28px;
		place-items: center;
		border-radius: 50%;
		background: var(--gold);
		color: var(--ink);
		font-size: 13px;
		font-weight: 900;
	}

	/* Visual 3: Actions */
	.vis-actions {
		display: grid;
		gap: 10px;
	}

	.act-tile {
		display: grid;
		gap: 4px;
		padding: 11px 13px;
		border: 1px solid var(--line);
		border-radius: 12px;
		background: #fff;
	}

	.act-tile p {
		margin: 0;
		color: var(--ink-60);
		font-size: 12px;
		line-height: 1.4;
	}

	.act-badge {
		display: inline-flex;
		width: fit-content;
		padding: 3px 10px;
		border-radius: var(--radius-full);
		font-size: 11.5px;
		font-weight: 800;
	}

	.act-tile.confirm .act-badge {
		background: var(--aqua-tint);
		color: var(--aqua-deep);
	}

	.act-tile.ask .act-badge {
		background: #fef3c7;
		color: #92400e;
	}

	.act-tile.missing .act-badge {
		background: #fdecec;
		color: #9e2a2b;
	}

	/* Visual 4: Safety */
	.vis-safety {
		display: grid;
		gap: 10px;
	}

	.safe-row {
		display: flex;
		align-items: center;
		gap: 12px;
		padding: 10px 12px;
		border: 1px solid var(--line);
		border-radius: 12px;
		background: #fff;
	}

	.safe-ico {
		display: grid;
		width: 34px;
		height: 34px;
		flex: none;
		place-items: center;
		border-radius: 10px;
		background: var(--paper);
		font-size: 16px;
	}

	.safe-row div {
		display: grid;
		gap: 1px;
		font-size: 12px;
	}

	.safe-row span {
		color: var(--ink-60);
		font-size: 11.5px;
	}

	.guide-foot {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 10px;
		padding: 14px 22px;
		border-top: 1px solid var(--line);
		background: var(--surface);
	}

	.btn-primary,
	.btn-outline {
		display: inline-flex;
		min-height: 42px;
		align-items: center;
		justify-content: center;
		padding: 0 18px;
		border-radius: var(--radius-full);
		font: inherit;
		font-size: var(--text-sm);
		font-weight: 700;
		cursor: pointer;
	}

	.btn-primary {
		border: 0;
		background: var(--aqua-deep);
		color: #fff;
	}

	.btn-primary:hover {
		background: var(--aqua-press);
	}

	.btn-outline {
		border: 1.5px solid var(--border-strong);
		background: var(--surface);
		color: var(--ink);
	}

	.btn-outline:hover:not(:disabled) {
		background: var(--paper-2);
	}

	.btn-outline:disabled {
		opacity: 0.45;
		cursor: not-allowed;
	}
</style>
