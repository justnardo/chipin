<script lang="ts">
	import { browser } from '$app/environment';
	import { resolve } from '$app/paths';
	import Field from '$lib/components/Field.svelte';
	import SiteFooter from '$lib/components/SiteFooter.svelte';
	import SiteHeader from '$lib/components/SiteHeader.svelte';
	import {
		buildContactBody,
		buildContactMailto,
		buildContactSubject,
		CONTACT_EMAILS,
		CONTACT_TOPICS,
		getContactTopic,
		validateContactForm,
		type ContactTopicId
	} from '$lib/contact';
	import { CAMPAIGN_ISLANDS } from '$lib/prototype/campaigns';

	let topic = $state<ContactTopicId>('starting');
	let name = $state('');
	let email = $state('');
	let island = $state('New Providence');
	let campaignRef = $state('');
	let message = $state('');
	let error = $state('');
	let prepared = $state(false);
	let copiedKey = $state<string | null>(null);

	const activeTopic = $derived(getContactTopic(topic));
	const submission = $derived({
		topic,
		name,
		email,
		island,
		campaignRef,
		message
	});
	const mailtoHref = $derived(buildContactMailto(submission));
	const plainSummary = $derived(
		`To: ${activeTopic.email}\nSubject: ${buildContactSubject(submission)}\n\n${buildContactBody(submission)}`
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
	<title>Contact us | ChipIn Bahamas</title>
	<meta
		name="description"
		content="Reach the ChipIn team in The Bahamas by email for help starting a fundraiser, donor transfer questions, church or school campaigns, or trust & safety."
	/>
</svelte:head>

<SiteHeader />

<main class="contact-page">
	<section class="contact-hero">
		<div class="shell hero-inner">
			<p class="eyebrow">Contact ChipIn · Nassau, The Bahamas</p>
			<h1>We’re here to help your fundraiser succeed</h1>
			<p class="hero-lede">
				Questions about launching a ChipIn, reporting a bank transfer, church or school campaigns,
				or trust &amp; safety? Send a message straight to our team in The Bahamas.
			</p>
			<ul class="hero-pills" aria-label="Support highlights">
				<li><span class="dot" aria-hidden="true"></span> Replies within 1 business day</li>
				<li><span class="dot gold" aria-hidden="true"></span> Direct email support</li>
				<li><span class="dot" aria-hidden="true"></span> Mon – Sat · Nassau time</li>
			</ul>
		</div>
	</section>

	<section class="shell contact-grid">
		<!-- Left: Interactive Contact Form -->
		<div class="form-card">
			{#if prepared}
				<div class="sent-state" role="status" aria-live="polite">
					<span class="sent-badge" aria-hidden="true">
						<svg viewBox="0 0 24 24"><path d="m5.5 12.5 4.2 4.2L18.8 7.5" /></svg>
					</span>
					<p class="sent-eyebrow">Ready to send</p>
					<h2>Your message is ready for {activeTopic.email}</h2>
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
							onclick={() => copyText('target-email', activeTopic.email)}
						>
							{copiedKey === 'target-email' ? '✓ Email copied' : `Copy ${activeTopic.email}`}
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
						<h2>Send us a message</h2>
						<p>Choose a topic so your note goes straight to the right inbox.</p>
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
									onclick={() => (topic = item.id)}
								>
									{item.label}
								</button>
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
						<Field label="Island (optional)">
							<select bind:value={island}>
								{#each Object.values(CAMPAIGN_ISLANDS) as islandName (islandName)}
									<option value={islandName}>{islandName}</option>
								{/each}
								<option value="Outside The Bahamas">Outside The Bahamas</option>
							</select>
						</Field>
						<Field label="Campaign name or link (optional)">
							<input
								type="text"
								placeholder="e.g. Rainbow Community Centre"
								bind:value={campaignRef}
							/>
						</Field>
					</div>

					<Field label="How can we help?">
						<textarea
							rows="5"
							placeholder="Tell us what you need help with — the more detail, the faster we can assist."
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
						<button type="submit" class="primary-btn">Send via email →</button>
						<p class="route-note">
							Routes directly to <strong>{activeTopic.email}</strong>
						</p>
					</div>
				</form>
			{/if}
		</div>

		<!-- Right: Direct Contact Channels & Info -->
		<aside class="channels-col" aria-label="Direct contact channels">
			<section class="channel-card">
				<p class="card-eyebrow">Direct email</p>
				<h2>Reach our team directly</h2>

				<div class="channel-list">
					<div class="channel-item">
						<div class="channel-copy">
							<span class="channel-tag">General &amp; Hosts</span>
							<a class="channel-email" href={`mailto:${CONTACT_EMAILS.general}`}>
								{CONTACT_EMAILS.general}
							</a>
							<p>Starting a fundraiser, church &amp; school groups, banks, and media.</p>
						</div>
						<div class="channel-btns">
							<a class="mini-btn primary" href={`mailto:${CONTACT_EMAILS.general}`}>Email</a>
							<button
								type="button"
								class="mini-btn"
								onclick={() => copyText('general', CONTACT_EMAILS.general)}
							>
								{copiedKey === 'general' ? 'Copied' : 'Copy'}
							</button>
						</div>
					</div>

					<div class="channel-item">
						<div class="channel-copy">
							<span class="channel-tag support">Support &amp; Trust</span>
							<a class="channel-email" href={`mailto:${CONTACT_EMAILS.support}`}>
								{CONTACT_EMAILS.support}
							</a>
							<p>Donor transfer questions, campaign verification, and safety reports.</p>
						</div>
						<div class="channel-btns">
							<a class="mini-btn primary" href={`mailto:${CONTACT_EMAILS.support}`}>Email</a>
							<button
								type="button"
								class="mini-btn"
								onclick={() => copyText('support', CONTACT_EMAILS.support)}
							>
								{copiedKey === 'support' ? 'Copied' : 'Copy'}
							</button>
						</div>
					</div>
				</div>
			</section>

			<section class="hours-card on-dark">
				<p class="hours-eyebrow">Based in The Bahamas</p>
				<h3>Nassau support hours</h3>
				<dl class="hours-list">
					<div>
						<dt>Monday – Saturday</dt>
						<dd>9:00 AM – 6:00 PM (Nassau time)</dd>
					</div>
					<div>
						<dt>Typical reply</dt>
						<dd>Within 1 business day</dd>
					</div>
					<div>
						<dt>Coverage</dt>
						<dd>All islands · Grand Bahama to Inagua</dd>
					</div>
				</dl>
			</section>

			<section class="safety-note" aria-label="Bank transfer safety notice">
				<h3>Already sent a bank transfer?</h3>
				<p>
					ChipIn never holds or touches funds — every gift travels straight between Bahamian banks.
					If you think a campaign misled you after sending money, contact your bank right away as
					well as
					<a href={`mailto:${CONTACT_EMAILS.support}`}>{CONTACT_EMAILS.support}</a>.
				</p>
				<div class="quick-links">
					<a href={resolve('/#faq')}>Read FAQ →</a>
					<a href={resolve('/discover')}>Browse fundraisers →</a>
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

	/* ---- Hero ---- */
	.contact-hero {
		padding: clamp(32px, 5vw, 56px) 0 clamp(28px, 4vw, 44px);
		border-bottom: 1px solid var(--line);
		background:
			radial-gradient(60% 70% at 82% 0%, rgb(0 171 201 / 12%), transparent 60%),
			radial-gradient(45% 60% at 12% 10%, rgb(245 183 0 / 10%), transparent 55%), var(--paper);
	}

	.hero-inner {
		display: grid;
		gap: var(--space-3);
		max-width: 780px;
		margin-inline: 0;
	}

	.eyebrow {
		margin: 0;
		color: var(--aqua-deep);
		font-size: var(--text-xs);
		font-weight: 800;
		letter-spacing: 0.08em;
		text-transform: uppercase;
	}

	.contact-hero h1 {
		margin: 0;
		font-size: clamp(1.9rem, 4.2vw, 2.8rem);
		line-height: 1.08;
		letter-spacing: -0.02em;
	}

	.hero-lede {
		margin: 0;
		max-width: 58ch;
		color: var(--ink-60);
		font-size: var(--text-base);
		line-height: 1.6;
	}

	.hero-pills {
		display: flex;
		flex-wrap: wrap;
		gap: 10px 18px;
		margin: var(--space-2) 0 0;
		padding: 0;
		list-style: none;
		color: var(--ink);
		font-size: var(--text-xs);
		font-weight: 700;
	}

	.hero-pills li {
		display: inline-flex;
		align-items: center;
		gap: 8px;
	}

	.dot {
		width: 8px;
		height: 8px;
		border-radius: 50%;
		background: var(--aqua-deep);
	}

	.dot.gold {
		background: var(--gold);
	}

	/* ---- Main 2-Column Layout ---- */
	.contact-grid {
		display: grid;
		gap: var(--space-6);
		padding-top: var(--space-7);
		align-items: start;
	}

	@media (min-width: 960px) {
		.contact-grid {
			grid-template-columns: minmax(0, 1.35fr) minmax(320px, 0.85fr);
			gap: var(--space-7);
		}
	}

	/* ---- Form Card ---- */
	.form-card {
		min-width: 0;
		padding: clamp(22px, 4vw, 36px);
		border: 1px solid var(--line);
		border-radius: var(--radius-lg);
		background: var(--surface);
		box-shadow: var(--shadow-md);
	}

	.contact-form {
		display: grid;
		gap: var(--space-5);
	}

	.card-head h2 {
		margin: 0 0 6px;
		font-size: clamp(1.3rem, 2.5vw, 1.65rem);
	}

	.card-head p {
		margin: 0;
		color: var(--ink-60);
		font-size: var(--text-sm);
	}

	.topic-fieldset {
		display: grid;
		gap: var(--space-3);
		margin: 0;
		padding: 0;
		border: 0;
	}

	.topic-fieldset legend {
		padding: 0;
		font-size: var(--text-sm);
		font-weight: 600;
		color: var(--ink);
	}

	.topic-pills {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}

	.topic-pill {
		min-height: 38px;
		padding: 0 14px;
		border: 1px solid var(--border);
		border-radius: var(--radius-full);
		background: var(--paper);
		color: var(--ink);
		font-size: var(--text-xs);
		font-weight: 700;
		cursor: pointer;
		transition:
			background-color var(--dur-fast) var(--ease),
			border-color var(--dur-fast) var(--ease),
			color var(--dur-fast) var(--ease);
	}

	.topic-pill:hover {
		border-color: var(--aqua-deep);
		background: var(--aqua-tint);
		color: var(--aqua-deep);
	}

	.topic-pill.active {
		border-color: var(--aqua-deep);
		background: var(--aqua-deep);
		color: white;
	}

	.topic-hint {
		margin: 0;
		color: var(--ink-60);
		font-size: var(--text-xs);
	}

	.field-pair {
		display: grid;
		gap: var(--space-4);
		align-items: start;
	}

	@media (min-width: 600px) {
		.field-pair {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}

	.contact-form textarea {
		min-height: 132px;
		resize: vertical;
	}

	.msg-meter {
		color: var(--ink-60);
		font-size: var(--text-xs);
		font-weight: 600;
	}

	.msg-meter.ready {
		color: var(--status-received);
	}

	.error-box {
		margin: 0;
		padding: var(--space-3) var(--space-4);
		border-radius: var(--radius-md);
		background: var(--dispute-tint);
		color: var(--status-dispute);
		font-size: var(--text-sm);
		font-weight: 600;
	}

	.submit-row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-3) var(--space-4);
	}

	.route-note {
		margin: 0;
		color: var(--ink-60);
		font-size: var(--text-xs);
	}

	.route-note strong {
		color: var(--ink);
	}

	.primary-btn,
	.secondary-btn {
		display: inline-flex;
		min-height: 48px;
		align-items: center;
		justify-content: center;
		padding: 0 22px;
		border-radius: var(--radius-full);
		font-size: var(--text-sm);
		font-weight: 800;
		text-decoration: none;
		cursor: pointer;
		transition:
			background-color var(--dur-fast) var(--ease),
			border-color var(--dur-fast) var(--ease);
	}

	.primary-btn {
		border: 0;
		background: var(--aqua-deep);
		color: white;
	}

	.primary-btn:hover {
		background: var(--aqua-press);
	}

	.secondary-btn {
		border: 1px solid var(--border-strong);
		background: var(--paper);
		color: var(--ink);
	}

	.secondary-btn:hover {
		border-color: var(--aqua-deep);
		background: var(--aqua-tint);
		color: var(--aqua-deep);
	}

	/* ---- Prepared / Sent State ---- */
	.sent-state {
		display: grid;
		justify-items: center;
		gap: var(--space-4);
		text-align: center;
		padding: var(--space-3) 0;
	}

	.sent-badge {
		display: grid;
		width: 68px;
		height: 68px;
		place-items: center;
		border: 4px solid var(--gold-tint);
		border-radius: 50%;
		background: var(--aqua-deep);
		color: white;
	}

	.sent-badge svg {
		width: 30px;
		height: 30px;
		fill: none;
		stroke: currentColor;
		stroke-linecap: round;
		stroke-linejoin: round;
		stroke-width: 2.6;
	}

	.sent-eyebrow {
		margin: 0;
		padding: 4px 12px;
		border-radius: var(--radius-full);
		background: var(--aqua-tint);
		color: var(--aqua-deep);
		font-size: var(--text-xs);
		font-weight: 800;
		letter-spacing: 0.06em;
		text-transform: uppercase;
	}

	.sent-state h2 {
		margin: 0;
		font-size: clamp(1.3rem, 2.5vw, 1.65rem);
	}

	.sent-sub {
		margin: 0;
		max-width: 46ch;
		color: var(--ink-60);
		font-size: var(--text-sm);
		line-height: 1.55;
	}

	.sent-actions {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: 10px;
	}

	.preview-details {
		width: 100%;
		padding: var(--space-3) var(--space-4);
		border: 1px solid var(--line);
		border-radius: var(--radius-md);
		background: var(--paper);
		text-align: left;
		font-size: var(--text-xs);
	}

	.preview-details summary {
		font-weight: 700;
		cursor: pointer;
	}

	.preview-details pre {
		margin: var(--space-3) 0 0;
		white-space: pre-wrap;
		word-break: break-word;
		font-family: var(--font-mono);
		color: var(--ink-60);
		line-height: 1.5;
	}

	.text-btn {
		padding: 6px 12px;
		border: 0;
		background: transparent;
		color: var(--aqua-deep);
		font-size: var(--text-sm);
		font-weight: 700;
		cursor: pointer;
	}

	.text-btn:hover {
		text-decoration: underline;
	}

	/* ---- Right Column: Channels & Hours ---- */
	.channels-col {
		display: grid;
		gap: var(--space-4);
		min-width: 0;
	}

	.channel-card {
		display: grid;
		gap: var(--space-4);
		padding: var(--space-5);
		border: 1px solid var(--line);
		border-radius: var(--radius-lg);
		background: var(--surface);
		box-shadow: var(--shadow-sm);
	}

	.card-eyebrow {
		margin: 0;
		color: var(--aqua-deep);
		font-size: var(--text-xs);
		font-weight: 800;
		letter-spacing: 0.08em;
		text-transform: uppercase;
	}

	.channel-card h2 {
		margin: calc(-1 * var(--space-2)) 0 0;
		font-size: var(--text-xl);
	}

	.channel-list {
		display: grid;
		gap: var(--space-3);
	}

	.channel-item {
		display: grid;
		gap: var(--space-3);
		padding: var(--space-4);
		border: 1px solid var(--line);
		border-radius: var(--radius-md);
		background: var(--paper);
	}

	.channel-copy {
		display: grid;
		gap: 4px;
	}

	.channel-tag {
		justify-self: start;
		padding: 2px 9px;
		border-radius: var(--radius-full);
		background: var(--aqua-tint);
		color: var(--aqua-deep);
		font-size: 11px;
		font-weight: 800;
		text-transform: uppercase;
		letter-spacing: 0.04em;
	}

	.channel-tag.support {
		background: var(--gold-tint);
		color: #6b4700;
	}

	.channel-email {
		color: var(--ink);
		font-family: var(--font-display);
		font-size: var(--text-base);
		font-weight: 800;
		text-decoration: none;
		word-break: break-all;
	}

	.channel-email:hover {
		color: var(--aqua-deep);
		text-decoration: underline;
	}

	.channel-copy p {
		margin: 0;
		color: var(--ink-60);
		font-size: var(--text-xs);
		line-height: 1.5;
	}

	.channel-btns {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}

	.mini-btn {
		display: inline-flex;
		min-height: 34px;
		align-items: center;
		justify-content: center;
		padding: 0 14px;
		border: 1px solid var(--border-strong);
		border-radius: var(--radius-full);
		background: var(--surface);
		color: var(--ink);
		font-size: var(--text-xs);
		font-weight: 700;
		text-decoration: none;
		cursor: pointer;
		transition: background-color var(--dur-fast) var(--ease);
	}

	.mini-btn:hover {
		background: var(--paper-2);
	}

	.mini-btn.primary {
		border-color: var(--aqua-deep);
		background: var(--aqua-deep);
		color: white;
	}

	.mini-btn.primary:hover {
		background: var(--aqua-press);
	}

	.hours-card {
		display: grid;
		gap: var(--space-3);
		padding: var(--space-5);
		border-radius: var(--radius-lg);
		background:
			radial-gradient(70% 70% at 95% 0%, rgb(0 171 201 / 20%), transparent 60%), var(--ink);
		color: var(--paper);
	}

	.hours-eyebrow {
		margin: 0;
		color: var(--gold);
		font-size: 11px;
		font-weight: 800;
		letter-spacing: 0.08em;
		text-transform: uppercase;
	}

	.hours-card h3 {
		margin: 0;
		font-size: var(--text-lg);
		color: var(--paper);
	}

	.hours-list {
		display: grid;
		gap: 10px;
		margin: 0;
	}

	.hours-list div {
		display: grid;
		gap: 2px;
		padding-top: 10px;
		border-top: 1px solid rgb(251 247 238 / 12%);
	}

	.hours-list dt {
		color: var(--on-ink-soft);
		font-size: 11px;
		font-weight: 700;
		text-transform: uppercase;
		letter-spacing: 0.05em;
	}

	.hours-list dd {
		margin: 0;
		color: var(--paper);
		font-size: var(--text-sm);
		font-weight: 600;
	}

	.safety-note {
		display: grid;
		gap: var(--space-2);
		padding: var(--space-4) var(--space-5);
		border: 1px solid rgb(245 183 0 / 45%);
		border-radius: var(--radius-lg);
		background: var(--gold-tint);
	}

	.safety-note h3 {
		margin: 0;
		font-size: var(--text-sm);
		color: var(--ink);
	}

	.safety-note p {
		margin: 0;
		color: #3d3522;
		font-size: var(--text-xs);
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
		padding-top: 4px;
		font-size: var(--text-xs);
	}
</style>
