<script lang="ts">
	import { browser } from '$app/env';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import Field from '#lib/components/Field.svelte';
	import SiteFooter from '#lib/components/SiteFooter.svelte';
	import SiteHeader from '#lib/components/SiteHeader.svelte';
	import {
		buildContactBody,
		buildContactMailto,
		buildContactSubject,
		CONTACT_EMAIL,
		CONTACT_TOPICS,
		getContactTopic,
		isContactTopicId,
		validateContactForm,
		type ContactTopicId
	} from '#lib/contact.ts';
	import { CAMPAIGN_ISLANDS } from '#lib/prototype/campaigns.ts';

	let topic = $state<ContactTopicId>('starting');
	let name = $state('');
	let email = $state('');
	let whatsapp = $state('');
	let island = $state('');
	let campaignRef = $state('');
	let message = $state('');
	let error = $state('');
	let prepared = $state(false);
	let copiedKey = $state<string | null>(null);

	$effect(() => {
		const requested = page.url.searchParams.get('topic');
		if (isContactTopicId(requested)) {
			topic = requested;
		}
	});

	const activeTopic = $derived(getContactTopic(topic));
	const submission = $derived({
		topic,
		name,
		email,
		whatsapp,
		island,
		campaignRef,
		message
	});
	const mailtoHref = $derived(buildContactMailto(submission));
	const plainSummary = $derived(
		`To: ${CONTACT_EMAIL}\nSubject: ${buildContactSubject(submission)}\n\n${buildContactBody(submission)}`
	);
	const messageLen = $derived(message.trim().length);

	async function copyText(key: string, text: string) {
		if (!browser || !navigator.clipboard) return;
		try {
			await navigator.clipboard.writeText(text);
			copiedKey = key;
			window.setTimeout(() => {
				if (copiedKey === key) copiedKey = null;
			}, 2200);
		} catch {
			// Clipboard permissions can fail in restricted contexts.
		}
	}

	function handleSubmit(event: SubmitEvent) {
		event.preventDefault();
		const issue = validateContactForm(submission);
		if (issue) {
			error = issue;
			return;
		}
		error = '';
		prepared = true;
		if (browser) {
			window.location.href = mailtoHref;
		}
	}

	function resetForm() {
		prepared = false;
		message = '';
		campaignRef = '';
		error = '';
	}
</script>

<svelte:head>
	<title>Contact us | ChipIn</title>
	<meta
		name="description"
		content="Reach the ChipIn team at hello@chipin242.com — or leave your WhatsApp number so we can reply on WhatsApp — for help starting a fundraiser, transfer questions, or trust & safety."
	/>
	<link rel="canonical" href="https://www.chipin242.com/contact" />
</svelte:head>

<SiteHeader />

<main class="contact-page">
	<section class="contact-hero">
		<div class="shell hero-inner">
			<span class="hero-pill">Contact ChipIn</span>
			<h1>We’re here to help your fundraiser succeed.</h1>
			<p class="hero-lede">
				Questions about launching a ChipIn, reporting a bank transfer, church or school campaigns,
				or trust &amp; safety? Send us a note and leave your WhatsApp if you’d like us to reply
				there too.
			</p>
			<div class="hero-highlights" aria-label="Contact highlights">
				<span class="hl-chip">
					<span class="dot" aria-hidden="true"></span>
					{CONTACT_EMAIL}
				</span>
				<span class="hl-chip">
					<span class="dot gold" aria-hidden="true"></span>
					Email &amp; WhatsApp replies
				</span>
			</div>
		</div>
	</section>

	<section class="shell contact-grid">
		<!-- Left: Interactive Contact Form -->
		<div class="form-card">
			{#if prepared}
				<div class="sent-state" role="status" aria-live="polite">
					<span class="sent-badge" aria-hidden="true">
						<svg viewBox="0 0 24 24"><path d="m5.5 12.5 4.2 4.2L18.8 7.5"></path></svg>
					</span>
					<p class="sent-eyebrow">Ready to send</p>
					<h2>Your message is ready for {CONTACT_EMAIL}</h2>
					<p class="sent-sub">
						Your email app should open with your message prefilled. Using webmail or didn’t see a
						window pop up? Open it below or copy the message in one tap.
					</p>

					<div class="sent-actions">
						<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- mailto: link -->
						<a class="primary-btn" href={mailtoHref}>Open in email app</a>
						<button
							type="button"
							class="secondary-btn"
							onclick={() => copyText('summary', plainSummary)}
						>
							{copiedKey === 'summary' ? '✓ Message copied' : 'Copy full message'}
						</button>
						<button
							type="button"
							class="secondary-btn"
							onclick={() => copyText('target-email', CONTACT_EMAIL)}
						>
							{copiedKey === 'target-email' ? '✓ Email copied' : `Copy ${CONTACT_EMAIL}`}
						</button>
					</div>

					<details class="preview-details">
						<summary>View your prepared message</summary>
						<pre>{plainSummary}</pre>
					</details>

					<button type="button" class="text-btn" onclick={resetForm}>
						← Write another message
					</button>
				</div>
			{:else}
				<form class="contact-form" novalidate onsubmit={handleSubmit}>
					<div class="card-head">
						<p class="card-eyebrow">Send a message</p>
						<h2>Tell us how we can help</h2>
						<p>Choose a topic below and add your WhatsApp number if you prefer a WhatsApp reply.</p>
					</div>

					<fieldset class="topic-fieldset">
						<legend>What can we help with?</legend>
						<div class="topic-pills" role="group" aria-label="Contact topic">
							{#each CONTACT_TOPICS as item (item.id)}
								<button
									type="button"
									class="topic-pill"
									class:active={topic === item.id}
									aria-pressed={topic === item.id}
									onclick={() => (topic = item.id)}>{item.label}</button
								>
							{/each}
						</div>
						<p class="topic-hint">{activeTopic.hint}</p>
					</fieldset>

					<div class="field-pair">
						<Field label="Your name">
							<input
								type="text"
								autocomplete="name"
								placeholder="Devon Rolle"
								bind:value={name}
								required
							/>
						</Field>
						<Field label="Your email">
							<input
								type="email"
								autocomplete="email"
								placeholder="you@example.com"
								bind:value={email}
								required
							/>
						</Field>
					</div>

					<div class="field-pair">
						<Field
							label="WhatsApp number (optional)"
							hint="Include your WhatsApp if you’d like us to reply via WhatsApp."
						>
							<input
								type="tel"
								autocomplete="tel"
								inputmode="tel"
								placeholder="e.g. (242) 555-1234"
								bind:value={whatsapp}
							/>
						</Field>
						<Field label="Island (optional)">
							<select bind:value={island}>
								<option value="">Choose an island…</option>
								{#each Object.values(CAMPAIGN_ISLANDS) as islandName (islandName)}
									<option value={islandName}>{islandName}</option>
								{/each}
								<option value="Outside The Bahamas">Outside The Bahamas</option>
							</select>
						</Field>
					</div>

					<Field label="Campaign name or link (optional)">
						<input
							type="text"
							placeholder="e.g. Rainbow Community Centre or chipin242.com/c/..."
							bind:value={campaignRef}
						/>
					</Field>

					<Field label="How can we help?">
						<textarea
							rows="5"
							placeholder="Share as much detail as you can so we can help you right away."
							bind:value={message}
							required></textarea>
						<small class="msg-meter" class:ready={messageLen >= 15}>
							{#if messageLen >= 15}
								✓ Ready to send ({messageLen} characters)
							{:else}
								{messageLen} / 15 characters minimum
							{/if}
						</small>
					</Field>

					{#if error}
						<p class="error-box" role="alert">{error}</p>
					{/if}

					<div class="submit-row">
						<button type="submit" class="primary-btn">Send message →</button>
						<p class="route-note">
							Sends directly to <strong>{CONTACT_EMAIL}</strong>
						</p>
					</div>
				</form>
			{/if}
		</div>

		<!-- Right: Single Direct Email, WhatsApp Reply Card & Safety Notice -->
		<aside class="channels-col" aria-label="Direct contact options">
			<section class="channel-card">
				<p class="card-eyebrow">Direct email</p>
				<h2>One inbox for everything</h2>
				<p class="channel-intro">
					Whether you’re launching a fundraiser, asking about a transfer, verifying an organisation,
					or flagging a concern — reach us at our one email address:
				</p>

				<div class="single-inbox">
					<a class="channel-email" href={`mailto:${CONTACT_EMAIL}`}>
						{CONTACT_EMAIL}
					</a>
					<div class="channel-btns">
						<a class="mini-btn primary" href={`mailto:${CONTACT_EMAIL}`}>Open email</a>
						<button
							type="button"
							class="mini-btn"
							onclick={() => copyText('general', CONTACT_EMAIL)}
						>
							{copiedKey === 'general' ? '✓ Copied' : 'Copy address'}
						</button>
					</div>
				</div>
			</section>

			<section class="whatsapp-card on-dark">
				<span class="wa-badge">WhatsApp replies</span>
				<h3>Prefer to chat on WhatsApp?</h3>
				<p>
					Leave your WhatsApp number in the form and our team can follow up with you directly on
					WhatsApp as well as by email.
				</p>
				<p class="wa-note">
					We only use your number to reply to your request — never for marketing or spam.
				</p>
			</section>

			<section class="safety-note" aria-label="Bank transfer safety notice">
				<h3>Already sent a bank transfer?</h3>
				<p>
					ChipIn never accesses, connects to, or holds your bank funds — every transfer goes
					straight from your own banking app to the host. If you believe a campaign misled you after
					sending money, contact your bank right away as well as
					<a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
				</p>
				<div class="quick-links">
					<a href={resolve('#faq')}>Read FAQ →</a>
					<a href={resolve('trust')}>Trust &amp; verification →</a>
				</div>
			</section>
		</aside>
	</section>
</main>

<SiteFooter />

<style>
	.contact-page {
		padding-bottom: var(--space-8);
		background: var(--paper);
	}

	/* ---- Centered Hero ---- */
	.contact-hero {
		padding: clamp(40px, 6vw, 72px) 0 clamp(32px, 5vw, 52px);
		border-bottom: 1px solid var(--line);
		background:
			radial-gradient(55% 70% at 50% 0%, rgb(5 163 155 / 13%), transparent 65%),
			radial-gradient(45% 60% at 85% 20%, rgb(242 176 30 / 10%), transparent 60%), var(--paper);
	}

	.hero-inner {
		display: grid;
		justify-items: center;
		gap: var(--space-3);
		max-width: 720px;
		margin-inline: auto;
		text-align: center;
	}

	.hero-pill {
		display: inline-flex;
		align-items: center;
		padding: 5px 14px;
		border: 1px solid rgb(5 163 155 / 30%);
		border-radius: var(--radius-full);
		background: var(--aqua-tint);
		color: var(--aqua-deep);
		font-size: var(--text-xs);
		font-weight: 800;
		letter-spacing: 0.08em;
		text-transform: uppercase;
	}

	.contact-hero h1 {
		margin: 0;
		font-size: clamp(2rem, 4.4vw, 3rem);
		line-height: 1.08;
		letter-spacing: -0.025em;
		color: var(--ink);
	}

	.hero-lede {
		margin: 0;
		max-width: 58ch;
		color: var(--ink-60);
		font-size: clamp(1rem, 1.5vw, 1.1rem);
		line-height: 1.6;
	}

	.hero-highlights {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: 10px;
		margin-top: var(--space-2);
	}

	.hl-chip {
		display: inline-flex;
		align-items: center;
		gap: 8px;
		padding: 7px 14px;
		border: 1px solid var(--line);
		border-radius: var(--radius-full);
		background: var(--surface);
		color: var(--ink);
		font-size: var(--text-xs);
		font-weight: 700;
		box-shadow: var(--shadow-sm);
	}

	.dot {
		width: 8px;
		height: 8px;
		border-radius: 50%;
		background: var(--aqua);
	}

	.dot.gold {
		background: var(--gold);
	}

	/* ---- Two-column Grid ---- */
	.contact-grid {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-5);
		margin-top: clamp(24px, 4vw, 40px);
		align-items: start;
	}

	@media (min-width: 920px) {
		.contact-grid {
			grid-template-columns: minmax(0, 1.32fr) minmax(0, 0.88fr);
			gap: var(--space-6);
		}
	}

	/* ---- Form Card ---- */
	.form-card {
		padding: clamp(22px, 3.5vw, 34px);
		border: 1px solid var(--line);
		border-radius: var(--radius-lg);
		background: var(--surface);
		box-shadow: var(--shadow-md);
	}

	.contact-form {
		display: grid;
		gap: var(--space-4);
	}

	.card-eyebrow {
		margin: 0 0 4px;
		color: var(--aqua-deep);
		font-size: var(--text-xs);
		font-weight: 800;
		letter-spacing: 0.08em;
		text-transform: uppercase;
	}

	.card-head h2 {
		margin: 0 0 4px;
		font-size: clamp(1.35rem, 2.2vw, 1.65rem);
		letter-spacing: -0.02em;
	}

	.card-head p:last-child {
		margin: 0;
		color: var(--ink-60);
		font-size: var(--text-sm);
	}

	.topic-fieldset {
		display: grid;
		gap: 10px;
		margin: 0;
		padding: 0;
		border: 0;
	}

	.topic-fieldset legend {
		margin-bottom: 6px;
		padding: 0;
		color: var(--ink);
		font-size: var(--text-sm);
		font-weight: 700;
	}

	.topic-pills {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}

	.topic-pill {
		min-height: 38px;
		padding: 0 14px;
		border: 1px solid var(--border-strong);
		border-radius: var(--radius-full);
		background: var(--paper);
		color: var(--ink);
		font: inherit;
		font-size: var(--text-xs);
		font-weight: 700;
		cursor: pointer;
		transition:
			background-color var(--dur-fast) var(--ease),
			border-color var(--dur-fast) var(--ease),
			color var(--dur-fast) var(--ease);
	}

	.topic-pill:hover {
		border-color: var(--aqua);
		background: var(--aqua-tint);
		color: var(--aqua-deep);
	}

	.topic-pill.active {
		border-color: var(--ink);
		background: var(--ink);
		color: var(--paper);
	}

	.topic-hint {
		margin: 0;
		color: var(--ink-60);
		font-size: var(--text-xs);
	}

	.field-pair {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		align-items: start;
		gap: var(--space-4);
	}

	@media (min-width: 600px) {
		.field-pair {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}

	.msg-meter {
		display: block;
		margin-top: 6px;
		color: var(--ink-60);
		font-size: var(--text-xs);
		font-weight: 600;
	}

	.msg-meter.ready {
		color: var(--aqua-deep);
	}

	.error-box {
		margin: 0;
		padding: 12px 14px;
		border: 1px solid rgb(184 55 43 / 35%);
		border-radius: var(--radius-md);
		background: #fef3f2;
		color: var(--status-dispute);
		font-size: var(--text-sm);
		font-weight: 600;
	}

	.submit-row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 12px 18px;
		padding-top: 4px;
	}

	.primary-btn {
		display: inline-flex;
		min-height: var(--control-lg);
		align-items: center;
		justify-content: center;
		padding: 0 24px;
		border: 0;
		border-radius: var(--radius-full);
		background: var(--ink);
		color: var(--paper);
		font: inherit;
		font-size: var(--text-sm);
		font-weight: 800;
		text-decoration: none;
		cursor: pointer;
		transition:
			background-color var(--dur-fast) var(--ease),
			transform var(--dur-fast) var(--ease);
	}

	.primary-btn:hover {
		background: var(--aqua-deep);
		transform: translateY(-1px);
	}

	.secondary-btn {
		display: inline-flex;
		min-height: 42px;
		align-items: center;
		justify-content: center;
		padding: 0 16px;
		border: 1px solid var(--border-strong);
		border-radius: var(--radius-full);
		background: var(--surface);
		color: var(--ink);
		font: inherit;
		font-size: var(--text-xs);
		font-weight: 700;
		cursor: pointer;
	}

	.secondary-btn:hover {
		border-color: var(--aqua);
		background: var(--aqua-tint);
		color: var(--aqua-deep);
	}

	.route-note {
		margin: 0;
		color: var(--ink-60);
		font-size: var(--text-xs);
	}

	.route-note strong {
		color: var(--ink);
	}

	/* ---- Sent State ---- */
	.sent-state {
		display: grid;
		gap: var(--space-3);
		justify-items: start;
	}

	.sent-badge {
		display: inline-grid;
		width: 48px;
		height: 48px;
		place-items: center;
		border-radius: 50%;
		background: var(--aqua-tint);
		color: var(--aqua-deep);
	}

	.sent-badge svg {
		width: 24px;
		height: 24px;
		fill: none;
		stroke: currentColor;
		stroke-width: 2.5;
		stroke-linecap: round;
		stroke-linejoin: round;
	}

	.sent-eyebrow {
		margin: 0;
		color: var(--aqua-deep);
		font-size: var(--text-xs);
		font-weight: 800;
		letter-spacing: 0.08em;
		text-transform: uppercase;
	}

	.sent-state h2 {
		margin: 0;
		font-size: clamp(1.3rem, 2.4vw, 1.6rem);
	}

	.sent-sub {
		margin: 0;
		color: var(--ink-60);
		font-size: var(--text-sm);
		line-height: 1.55;
	}

	.sent-actions {
		display: flex;
		flex-wrap: wrap;
		gap: 10px;
		margin-top: 4px;
	}

	.preview-details {
		width: 100%;
		margin-top: 6px;
		padding: 12px 14px;
		border: 1px solid var(--line);
		border-radius: var(--radius-md);
		background: var(--paper);
	}

	.preview-details summary {
		color: var(--ink);
		font-size: var(--text-xs);
		font-weight: 700;
		cursor: pointer;
	}

	.preview-details pre {
		margin: 10px 0 0;
		color: var(--ink-60);
		font-size: var(--text-xs);
		white-space: pre-wrap;
		overflow-wrap: anywhere;
	}

	.text-btn {
		padding: 0;
		border: 0;
		background: none;
		color: var(--aqua-deep);
		font: inherit;
		font-size: var(--text-sm);
		font-weight: 700;
		cursor: pointer;
	}

	.text-btn:hover {
		text-decoration: underline;
	}

	/* ---- Right Column ---- */
	.channels-col {
		display: grid;
		gap: var(--space-4);
	}

	.channel-card,
	.safety-note {
		display: grid;
		gap: 10px;
		padding: clamp(20px, 3vw, 26px);
		border: 1px solid var(--line);
		border-radius: var(--radius-lg);
		background: var(--surface);
		box-shadow: var(--shadow-sm);
	}

	.channel-card h2,
	.safety-note h3 {
		margin: 0;
		font-size: var(--text-lg);
	}

	.channel-intro {
		margin: 0;
		color: var(--ink-60);
		font-size: var(--text-sm);
		line-height: 1.55;
	}

	.single-inbox {
		display: grid;
		gap: 12px;
		margin-top: 4px;
		padding: 16px;
		border: 1px solid var(--line);
		border-radius: var(--radius-md);
		background: var(--paper);
	}

	.channel-email {
		color: var(--ink);
		font-family: var(--font-display);
		font-size: 1.15rem;
		font-weight: 800;
		text-decoration: none;
		overflow-wrap: anywhere;
	}

	.channel-email:hover {
		color: var(--aqua-deep);
		text-decoration: underline;
	}

	.channel-btns {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}

	.mini-btn {
		display: inline-flex;
		min-height: 36px;
		align-items: center;
		justify-content: center;
		padding: 0 14px;
		border: 1px solid var(--border-strong);
		border-radius: var(--radius-full);
		background: var(--surface);
		color: var(--ink);
		font: inherit;
		font-size: var(--text-xs);
		font-weight: 700;
		text-decoration: none;
		cursor: pointer;
	}

	.mini-btn.primary {
		border-color: var(--ink);
		background: var(--ink);
		color: var(--paper);
	}

	.mini-btn.primary:hover {
		border-color: var(--aqua-deep);
		background: var(--aqua-deep);
	}

	.mini-btn:not(.primary):hover {
		border-color: var(--aqua);
		color: var(--aqua-deep);
	}

	/* Dark WhatsApp Reply Card */
	.whatsapp-card {
		display: grid;
		gap: 10px;
		padding: clamp(20px, 3vw, 26px);
		border: 1px solid rgb(20 190 178 / 28%);
		border-radius: var(--radius-lg);
		background:
			radial-gradient(65% 60% at 90% 0%, rgb(5 163 155 / 22%), transparent 65%), var(--ink);
		color: var(--paper);
	}

	.wa-badge {
		justify-self: start;
		padding: 4px 11px;
		border-radius: var(--radius-full);
		background: rgb(242 176 30 / 18%);
		color: var(--gold);
		font-size: 0.7rem;
		font-weight: 800;
		letter-spacing: 0.06em;
		text-transform: uppercase;
	}

	.whatsapp-card h3 {
		margin: 0;
		color: var(--paper);
		font-size: var(--text-lg);
	}

	.whatsapp-card p {
		margin: 0;
		color: var(--on-ink-soft);
		font-size: var(--text-sm);
		line-height: 1.55;
	}

	.whatsapp-card .wa-note {
		padding-top: 8px;
		border-top: 1px solid rgb(251 247 238 / 12%);
		font-size: var(--text-xs);
	}

	.safety-note p {
		margin: 0;
		color: var(--ink-60);
		font-size: var(--text-sm);
		line-height: 1.55;
	}

	.safety-note a {
		color: var(--aqua-deep);
		font-weight: 700;
		text-decoration: none;
	}

	.safety-note a:hover {
		text-decoration: underline;
	}

	.quick-links {
		display: flex;
		flex-wrap: wrap;
		gap: 14px;
		padding-top: 6px;
		border-top: 1px solid var(--line);
		font-size: var(--text-xs);
	}
</style>
