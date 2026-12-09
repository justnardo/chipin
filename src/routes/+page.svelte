<script lang="ts">
	/**
	 * The home page.
	 *
	 * Built around one idea, said six ways: your money goes straight from your
	 * bank to the host's, and ChipIn keeps the page. No stock photographs of
	 * strangers; the drawings and the moving sea are ChipIn's own, and the only
	 * photos are the covers hosts chose for their campaigns.
	 *
	 *   1. Hero: the promise, on the night sea, beside an example campaign.
	 *   2. A moving strip of the facts that matter.
	 *   3. "What moves you?": causes by type, not by island.
	 *   4. Open campaigns.
	 *   5. Where the money goes: the path that never passes through ChipIn.
	 *   6. Every Bahamian bank.
	 *   7. For hosts: WhatsApp kit, co-hosts, team pages, the app.
	 *   8. Why a ChipIn page is worth trusting, and what it cannot promise.
	 *   9. Questions.
	 *  10. Start.
	 */
	import { browser } from '$app/environment';
	import { asset, resolve } from '$app/paths';
	import BankMark from '$lib/components/BankMark.svelte';
	import Button from '$lib/components/Button.svelte';
	import CampaignCard from '$lib/components/CampaignCard.svelte';
	import CauseArt from '$lib/components/CauseArt.svelte';
	import FaqAccordion from '$lib/components/FaqAccordion.svelte';
	import MoneyPath from '$lib/components/MoneyPath.svelte';
	import SiteFooter from '$lib/components/SiteFooter.svelte';
	import SiteHeader from '$lib/components/SiteHeader.svelte';
	import TideScene from '$lib/components/TideScene.svelte';
	import { BANK_CHANNELS } from '$lib/prototype/banks';
	import { catalogueCards } from '$lib/prototype/campaigns';
	import { PROTOTYPE_PHOTO_DISCLOSURE } from '$lib/prototype/photos';
	import { dataMode, loadListedCampaigns, type CardCampaign } from '$lib/data';

	const live = dataMode === 'live';

	let cards = $state<CardCampaign[]>(live ? [] : catalogueCards());
	let cardsLoaded = $state(!live);

	$effect(() => {
		if (!browser || !live) return;
		loadListedCampaigns()
			.then((list) => (cards = list))
			.catch(() => (cards = []))
			.finally(() => (cardsLoaded = true));
	});

	const shown = $derived(cards.slice(0, 6));

	/** Only Rainbow has a page in the prototype; the rest are preview cards. */
	function hrefFor(entry: CardCampaign): string | undefined {
		if (live) return resolve('/c/[slug]', { slug: entry.slug });
		return entry.hasPage ? resolve('/c/rainbow') : undefined;
	}

	/* ---- Hero example: counts up once, then a gift pops in. ---------------- */
	const EXAMPLE_GOAL = 6000;
	const EXAMPLE_RAISED = 3840;
	let raised = $state(0);
	let gifted = $state(false);

	$effect(() => {
		if (!browser) return;
		const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
		if (still) {
			raised = EXAMPLE_RAISED;
			gifted = true;
			return;
		}
		const start = performance.now() + 500;
		const length = 1600;
		let frame = 0;
		const tick = (now: number) => {
			const t = Math.min(1, Math.max(0, (now - start) / length));
			raised = Math.round(EXAMPLE_RAISED * (1 - Math.pow(1 - t, 3)));
			if (t < 1) frame = requestAnimationFrame(tick);
			else setTimeout(() => (gifted = true), 350);
		};
		frame = requestAnimationFrame(tick);
		return () => cancelAnimationFrame(frame);
	});

	const shownRaised = $derived(gifted ? EXAMPLE_RAISED + 50 : raised);
	const pct = $derived(Math.round((shownRaised / EXAMPLE_GOAL) * 100));

	const ticker = [
		'No platform fees',
		'Straight to the host’s bank',
		'Every campaign checked by a person',
		'Works with every Bahamian bank',
		'Share it on WhatsApp',
		'From Grand Bahama to Inagua'
	];

	const causes = [
		{ id: 'Medical', label: 'Medical', line: 'Surgery, treatment abroad' },
		{ id: 'Community', label: 'Community & church', line: 'Roofs, parks, clubs' },
		{ id: 'Education', label: 'School & youth', line: 'Fees, teams, trips' },
		{ id: 'Funeral', label: 'Funerals', line: 'A dignified goodbye' },
		{ id: 'Emergency', label: 'Storm & emergency', line: 'Rebuild after the worst' },
		{ id: 'Other', label: 'Something else', line: 'Dreams and good ideas' }
	] as const;

	function causeHref(id: string): string {
		return `${resolve('/discover')}?cause=${encodeURIComponent(id)}`;
	}

	const banks = BANK_CHANNELS.filter((b) => b.id !== 'other');

	const promises = [
		{
			n: '01',
			title: 'A person checks every campaign',
			body: 'Before a page goes live, someone at ChipIn reviews the story and the bank details it asks you to send to.'
		},
		{
			n: '02',
			title: 'Hosts can verify who they are',
			body: 'A verified badge means ChipIn checked the host’s ID. You can see it right beside their name.'
		},
		{
			n: '03',
			title: 'Only confirmed money counts',
			body: 'The total moves when the host confirms a gift arrived, and the page says so. No made-up numbers.'
		},
		{
			n: '04',
			title: 'ChipIn never holds the money',
			body: 'There is no ChipIn balance and nothing to withdraw, so there is nothing for anyone to run off with.'
		}
	];

	const faqs = [
		{
			id: 'holds',
			question: 'Does ChipIn hold my money?',
			answer:
				'No. You send money straight from your own bank or wallet to the host’s account, the same way you would without ChipIn. ChipIn keeps the page, the progress and the thank-you, and never touches the money.'
		},
		{
			id: 'cost',
			question: 'What does it cost?',
			answer:
				'Nothing to start a personal campaign, and nothing is taken out of a gift. Your bank may charge its usual transfer fee.'
		},
		{
			id: 'where',
			question: 'Where does ChipIn work?',
			answer:
				'All of The Bahamas, from Grand Bahama to Inagua, with every local bank and wallet. Family abroad can give too, by international transfer. The Caribbean is next.'
		},
		{
			id: 'real',
			question: live ? 'How do I know a campaign is genuine?' : 'Is any of this real?',
			answer: live
				? 'ChipIn reviews every campaign and its bank details before it appears, and pauses a campaign if those details change. That lowers the risk; it does not remove it. Give to people and causes you can check, and never send money to an account someone gives you outside the campaign page.'
				: 'Not yet. Every campaign, host and figure in this prototype is a fictional example, and no money can be sent to any of it.'
		},
		{
			id: 'confirmed',
			question: 'What does “confirmed by the host” mean?',
			answer:
				'The host checked their account and marked your gift as arrived. It is their record, shown honestly as theirs. ChipIn cannot see inside the banks, so it never calls a transfer “verified”.'
		}
	];
</script>

<svelte:head>
	<title>ChipIn | Everybody puts something in</title>
	<meta
		name="description"
		content="Raise money with your people, straight to your own bank. Free Bahamian fundraising pages for medical bills, funerals, churches, schools and storm relief."
	/>
</svelte:head>

<SiteHeader
	overHero
	links={[
		{ label: 'Causes', href: '#causes' },
		{ label: 'How it works', href: '#how' },
		{ label: 'For hosts', href: '#hosts' }
	]}
/>

<main>
	<!-- 1. Hero ------------------------------------------------------------ -->
	<section class="hero on-dark" aria-labelledby="hero-heading">
		<div class="stars" aria-hidden="true"></div>
		<div class="shell hero-grid">
			<div class="hero-copy">
				<p class="kicker"><span class="pulse" aria-hidden="true"></span>Made for The Bahamas</p>
				<h1 id="hero-heading">
					Everybody puts something <span class="in"
						>ı<span class="dot" aria-hidden="true"></span>n</span
					>.
				</h1>
				<p class="lead">
					Raise money for a surgery, a church roof, a funeral or a team trip. Your people send it
					straight from their own bank to yours. <strong>No fees. No US account.</strong> ChipIn never
					touches the money.
				</p>
				<div class="hero-actions">
					<a class="btn-gold" href={resolve('/discover')}>Find a cause</a>
					<a class="btn-line" href={resolve('/start')}>Start a campaign</a>
				</div>
				<ul class="ticks">
					<li>Free to start</li>
					<li>Checked by a person</li>
					<li>Every Bahamian bank</li>
				</ul>
			</div>

			<div class="stage" aria-hidden="true">
				<div class="phone">
					<div class="phone-art"><CauseArt cause="Community" /></div>
					<div class="phone-body">
						<span class="example">Example</span>
						<strong class="phone-title">A new roof for the Bain Town centre</strong>
						<span class="phone-host">
							<span class="mini-face">BT</span> Bain Town Reading Circle
							<span class="tick">✓</span>
						</span>
						<span class="phone-money"
							>${shownRaised.toLocaleString('en-US')}<small>
								of ${EXAMPLE_GOAL.toLocaleString('en-US')}</small
							></span
						>
						<span class="phone-bar"><span style:width="{pct}%"></span></span>
						<span class="phone-meta"><span>{pct}% there</span><span>9 days left</span></span>
						<span class="phone-cta">Chip in</span>
					</div>
				</div>
				<div class="toast" class:show={gifted}>
					<span class="coin-ico"></span>
					<span><strong>Keisha</strong> chipped in $50</span>
				</div>
				<div class="note-bubble">
					<span>“Proud of y’all. Let’s finish this!”</span>
				</div>
			</div>
		</div>
		<div class="hero-sea" aria-hidden="true"><TideScene sky={false} height={150} /></div>
	</section>

	<!-- 2. Ticker ---------------------------------------------------------- -->
	<div class="ticker" aria-label="What ChipIn promises">
		<ul class="ticker-track">
			{#each [...ticker, ...ticker] as item, i (i)}
				<li aria-hidden={i >= ticker.length ? 'true' : undefined}>{item}</li>
			{/each}
		</ul>
	</div>

	<!-- 3. Causes ---------------------------------------------------------- -->
	<section class="section shell" id="causes" aria-labelledby="causes-heading">
		<div class="head">
			<p class="eyebrow">What moves you?</p>
			<h2 id="causes-heading">There is always somebody you can help.</h2>
		</div>
		<ul class="cause-row">
			{#each causes as cause (cause.id)}
				<li>
					<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- resolved in causeHref -->
					<a class="cause" href={causeHref(cause.id)}>
						<span class="cause-art"><CauseArt cause={cause.id} /></span>
						<strong>{cause.label}</strong>
						<span>{cause.line}</span>
					</a>
				</li>
			{/each}
		</ul>
	</section>

	<!-- 4. Campaigns ------------------------------------------------------- -->
	<section class="section shell campaigns" id="campaigns" aria-labelledby="campaigns-heading">
		<div class="head row">
			<div>
				<p class="eyebrow">{live ? 'Open right now' : 'Example campaigns'}</p>
				<h2 id="campaigns-heading">Neighbours, already chipping in.</h2>
			</div>
			<a class="see-all" href={resolve('/discover')}>See every campaign →</a>
		</div>

		{#if !cardsLoaded}
			<p class="empty" role="status">Loading campaigns…</p>
		{:else if shown.length === 0}
			<div class="empty-card">
				<span class="empty-art"><CauseArt cause="Other" /></span>
				<div>
					<strong>The first campaigns are on their way.</strong>
					<p>Be one of the first. It takes about five minutes to set up.</p>
					<Button href={resolve('/start')}>Start a campaign</Button>
				</div>
			</div>
		{:else}
			<div class="card-grid">
				{#each shown as campaign (campaign.slug)}
					<CampaignCard
						title={campaign.title}
						category={campaign.category}
						location={campaign.location}
						image={campaign.coverImage}
						imageAlt={campaign.coverAlt}
						received={campaign.received}
						goal={campaign.goal}
						href={hrefFor(campaign)}
						hostName={campaign.hostName}
						hostAvatar={campaign.hostAvatar}
						hostKind={campaign.hostKind}
						hostVerified={campaign.hostVerified}
						endsAt={campaign.endsAt}
					/>
				{/each}
			</div>
			<p class="disclosure">
				{live
					? 'Cover photos may be illustrative. A total is what the host has confirmed arrived, not a bank statement.'
					: PROTOTYPE_PHOTO_DISCLOSURE}
			</p>
		{/if}
	</section>

	<!-- 5. Where the money goes ------------------------------------------- -->
	<section class="how" id="how" aria-labelledby="how-heading">
		<div class="shell how-inner">
			<div class="head center">
				<p class="eyebrow">How it works</p>
				<h2 id="how-heading">Your money never stops at ChipIn.</h2>
				<p class="sub">
					It goes from your bank to theirs, the way you already send money. ChipIn makes the page
					people trust and keeps count, so nobody has to chase screenshots in a group chat.
				</p>
			</div>
			<MoneyPath />
		</div>
	</section>

	<!-- 6. Banks ---------------------------------------------------------- -->
	<section class="banks shell" aria-labelledby="banks-heading">
		<h2 id="banks-heading" class="banks-title">Works with every bank and wallet you already use</h2>
		<ul>
			{#each banks as bank (bank.id)}
				<li title={bank.name}>
					<BankMark {bank} size="md" />
					<span>{bank.shortName}</span>
				</li>
			{/each}
		</ul>
	</section>

	<!-- 7. For hosts ------------------------------------------------------ -->
	<section class="hosts on-dark" id="hosts" aria-labelledby="hosts-heading">
		<div class="shell">
			<div class="head">
				<p class="eyebrow on-ink">For hosts</p>
				<h2 id="hosts-heading">Everything you need to raise it. None of the fees.</h2>
			</div>
			<div class="bento">
				<article class="tile wa">
					<div class="tile-visual">
						<div class="chat">
							<div class="bubble">
								<strong>*Choir trip to Kingston*</strong>
								We're halfway there! Thank you all!<br />
								We've raised $3,000 of $6,000.<br /><br />
								Chip in here: chipin242.com/c/choir
								<span class="time">9:41 ✓✓</span>
							</div>
							<div class="bubble in-msg">
								<span class="who">Auntie Pat</span>
								Just sent $40 from my RBC. Go choir! 🎶
								<span class="time">9:43</span>
							</div>
						</div>
					</div>
					<h3>A WhatsApp kit</h3>
					<p>
						A ready message with your bank details for every group, and a Status picture that
						updates with your total.
					</p>
				</article>

				<article class="tile team">
					<div class="tile-visual faces">
						<span class="f a">NG</span><span class="f b">AR</span><span class="f c">SF</span>
						<span class="plus">+</span>
					</div>
					<h3>Co-hosts</h3>
					<p>
						Invite up to five people to confirm gifts and post updates. Only you can change the bank
						details.
					</p>
				</article>

				<article class="tile pages">
					<div class="tile-visual mini-list">
						<span><b>Keisha’s 40th</b><i style:--w="64%"></i></span>
						<span><b>St Agnes youth walk</b><i style:--w="42%"></i></span>
						<span><b>Uncle Ray’s 5K</b><i style:--w="23%"></i></span>
					</div>
					<h3>Team pages</h3>
					<p>
						Supporters start their own page for your cause. Every dollar still goes straight to you.
					</p>
				</article>

				<article class="tile app">
					<div class="tile-visual app-visual">
						<img src={asset('/icons/icon-192.png')} alt="" width="72" height="72" />
						<span>ChipIn</span>
					</div>
					<h3>On your home screen</h3>
					<p>
						Install ChipIn like an app, free, with no app store, and check new gifts in one tap.
					</p>
				</article>
			</div>
			<div class="hosts-cta">
				<a class="btn-gold" href={resolve('/start')}>Start a campaign, free</a>
				<span>About five minutes. A person reviews it before it goes live.</span>
			</div>
		</div>
	</section>

	<!-- 8. Trust ---------------------------------------------------------- -->
	<section class="section shell trust" id="trust" aria-labelledby="trust-heading">
		<div class="head">
			<p class="eyebrow">Trust</p>
			<h2 id="trust-heading">Why people feel safe giving on ChipIn.</h2>
		</div>
		<ol class="promises">
			{#each promises as promise (promise.n)}
				<li>
					<span class="n">{promise.n}</span>
					<h3>{promise.title}</h3>
					<p>{promise.body}</p>
				</li>
			{/each}
		</ol>
		<p class="honest">
			<strong>The honest part:</strong> this lowers the risk; it does not remove it. Give to people and
			causes you can check, and only ever send money to the account shown on the campaign page.
		</p>
	</section>

	<!-- 9. Questions ------------------------------------------------------ -->
	<section class="section shell faq" id="faq" aria-labelledby="faq-heading">
		<div class="head">
			<p class="eyebrow">Questions</p>
			<h2 id="faq-heading">Straight answers.</h2>
		</div>
		<FaqAccordion items={faqs} label="Frequently asked questions" />
	</section>

	<!-- 10. Start --------------------------------------------------------- -->
	<section class="finale on-dark" aria-labelledby="finale-heading">
		<div class="finale-scene" aria-hidden="true"><TideScene height={260} /></div>
		<div class="shell finale-inner">
			<h2 id="finale-heading">Somebody always knows somebody who can help.</h2>
			<p>Put your cause where your people already are.</p>
			<div class="hero-actions">
				<a class="btn-gold" href={resolve('/start')}>Start a campaign</a>
				<a class="btn-line" href={resolve('/discover')}>Find a cause</a>
			</div>
		</div>
	</section>
</main>

<SiteFooter />

<style>
	/* ---- Shared ------------------------------------------------------------ */
	.section {
		padding-block: clamp(56px, 9vw, 104px);
	}

	.head {
		max-width: 720px;
		margin-bottom: var(--space-6);
	}

	.head.row {
		display: flex;
		max-width: none;
		flex-wrap: wrap;
		align-items: end;
		justify-content: space-between;
		gap: var(--space-3);
	}

	.head.center {
		margin-inline: auto;
		text-align: center;
	}

	.head h2 {
		margin: 0;
		font-size: clamp(2rem, 4.6vw, 3.25rem);
		line-height: 1.04;
		letter-spacing: -0.025em;
	}

	.sub {
		margin: var(--space-4) auto 0;
		max-width: 56ch;
		color: var(--ink-60);
		font-size: var(--text-lg);
	}

	.eyebrow.on-ink {
		color: var(--aqua-bright);
	}

	.btn-gold,
	.btn-line {
		display: inline-grid;
		min-height: 56px;
		place-items: center;
		padding: 0 26px;
		border-radius: var(--radius-full);
		font-size: var(--text-base);
		font-weight: 800;
		text-decoration: none;
		transition:
			background-color var(--dur-fast) var(--ease),
			border-color var(--dur-fast) var(--ease),
			color var(--dur-fast) var(--ease),
			transform var(--dur-fast) var(--ease);
	}

	.btn-gold {
		color: var(--ink);
		background: var(--gold);
		box-shadow: 0 10px 30px rgb(242 176 30 / 30%);
	}

	.btn-gold:hover {
		background: var(--gold-deep);
		transform: translateY(-1px);
	}

	.btn-line {
		border: 2px solid rgb(251 247 238 / 45%);
		color: var(--paper);
	}

	.btn-line:hover {
		border-color: var(--aqua);
		color: var(--paper);
		background: rgb(5 163 155 / 18%);
	}

	/* ---- 1. Hero ----------------------------------------------------------- */
	.hero {
		position: relative;
		overflow: hidden;
		padding: calc(72px + clamp(28px, 6vw, 72px)) 0 0;
		color: var(--paper);
		background:
			radial-gradient(1200px 600px at 85% 10%, rgb(5 163 155 / 22%), transparent 60%),
			radial-gradient(700px 400px at 10% 80%, rgb(242 176 30 / 10%), transparent 60%),
			linear-gradient(#0c1b1a, #0f2c29 70%, #14423d);
		isolation: isolate;
	}

	.stars {
		position: absolute;
		inset: 0;
		z-index: -1;
		background-image:
			radial-gradient(1.5px 1.5px at 12% 18%, rgb(251 247 238 / 70%), transparent),
			radial-gradient(1.5px 1.5px at 32% 8%, rgb(251 247 238 / 50%), transparent),
			radial-gradient(1px 1px at 52% 22%, rgb(251 247 238 / 60%), transparent),
			radial-gradient(1.5px 1.5px at 72% 12%, rgb(251 247 238 / 40%), transparent),
			radial-gradient(1px 1px at 88% 30%, rgb(251 247 238 / 60%), transparent),
			radial-gradient(1px 1px at 22% 40%, rgb(251 247 238 / 40%), transparent),
			radial-gradient(1.5px 1.5px at 64% 44%, rgb(251 247 238 / 35%), transparent);
		animation: twinkle 6s ease-in-out infinite alternate;
	}

	@keyframes twinkle {
		to {
			opacity: 0.5;
		}
	}

	.hero-grid {
		display: grid;
		gap: clamp(36px, 6vw, 64px);
		align-items: center;
		padding-bottom: 56px;
	}

	.kicker {
		display: inline-flex;
		align-items: center;
		gap: 10px;
		margin: 0 0 var(--space-4);
		padding: 6px 14px 6px 10px;
		border: 1px solid rgb(251 247 238 / 18%);
		border-radius: var(--radius-full);
		background: rgb(251 247 238 / 6%);
		color: var(--on-ink-soft);
		font-size: var(--text-sm);
		font-weight: 700;
	}

	.pulse {
		position: relative;
		width: 10px;
		height: 10px;
		border-radius: 50%;
		background: var(--gold);
	}

	.pulse::after {
		position: absolute;
		inset: 0;
		border-radius: 50%;
		background: var(--gold);
		animation: ping 2s ease-out infinite;
		content: '';
	}

	@keyframes ping {
		to {
			opacity: 0;
			transform: scale(2.6);
		}
	}

	.hero h1 {
		max-width: 11ch;
		margin: 0;
		color: var(--paper);
		font-size: clamp(3rem, 9.5vw, 6.2rem);
		line-height: 0.95;
		letter-spacing: -0.045em;
	}

	/* "in", with the i's dot as a gold coin that drops into place. */
	.in {
		position: relative;
		display: inline-block;
		color: var(--gold);
	}

	.in .dot {
		position: absolute;
		top: 0.02em;
		left: 0.035em;
		width: 0.2em;
		height: 0.2em;
		border-radius: 50%;
		background: var(--paper);
		box-shadow: inset 0 -0.03em 0 rgb(12 27 26 / 15%);
		animation: drop 1.1s cubic-bezier(0.3, 1.6, 0.5, 1) 0.6s both;
	}

	@keyframes drop {
		from {
			opacity: 0;
			transform: translateY(-1.4em);
		}
	}

	.lead {
		max-width: 34em;
		margin: var(--space-5) 0 0;
		color: var(--on-ink-soft);
		font-size: clamp(1.05rem, 1.6vw, 1.25rem);
		line-height: 1.55;
	}

	.lead strong {
		color: var(--paper);
	}

	.hero-actions {
		display: flex;
		flex-wrap: wrap;
		gap: 12px;
		margin-top: var(--space-6);
	}

	.ticks {
		display: flex;
		flex-wrap: wrap;
		gap: 8px 20px;
		margin: var(--space-5) 0 0;
		padding: 0;
		color: var(--on-ink-soft);
		font-size: var(--text-sm);
		list-style: none;
	}

	.ticks li {
		display: inline-flex;
		align-items: center;
		gap: 8px;
	}

	.ticks li::before {
		display: grid;
		width: 18px;
		height: 18px;
		place-items: center;
		border-radius: 50%;
		color: var(--ink);
		background: var(--aqua);
		font-size: 11px;
		font-weight: 900;
		content: '✓';
	}

	/* The example phone. */
	.stage {
		position: relative;
		width: min(100%, 360px);
		margin-inline: auto;
		padding: 20px 0 40px;
	}

	.phone {
		position: relative;
		overflow: hidden;
		border: 8px solid #1d3532;
		border-radius: 36px;
		background: var(--paper);
		box-shadow:
			0 40px 80px rgb(0 0 0 / 45%),
			0 0 0 1px rgb(255 255 255 / 6%);
		transform: rotate(-3deg);
		animation: float 7s ease-in-out infinite;
	}

	@keyframes float {
		50% {
			transform: rotate(-3deg) translateY(-10px);
		}
	}

	.phone-art {
		height: 170px;
	}

	.phone-body {
		display: grid;
		gap: 8px;
		padding: 16px 18px 20px;
		color: var(--ink);
	}

	.example {
		justify-self: start;
		padding: 2px 8px;
		border-radius: var(--radius-full);
		background: var(--paper-2);
		color: var(--ink-60);
		font-size: 11px;
		font-weight: 800;
		letter-spacing: 0.06em;
		text-transform: uppercase;
	}

	.phone-title {
		font-family: var(--font-display);
		font-size: 1.2rem;
		line-height: 1.15;
	}

	.phone-host {
		display: flex;
		align-items: center;
		gap: 6px;
		color: var(--ink-60);
		font-size: 13px;
	}

	.mini-face {
		display: grid;
		width: 22px;
		height: 22px;
		place-items: center;
		border-radius: 50%;
		color: var(--aqua-deep);
		background: var(--aqua-tint);
		font-size: 9px;
		font-weight: 800;
	}

	.tick {
		display: grid;
		width: 16px;
		height: 16px;
		place-items: center;
		border-radius: 50%;
		background: var(--gold);
		color: var(--ink);
		font-size: 9px;
		font-weight: 900;
	}

	.phone-money {
		margin-top: 4px;
		font-family: var(--font-display);
		font-size: 1.9rem;
		font-weight: 700;
		font-variant-numeric: tabular-nums;
	}

	.phone-money small {
		color: var(--ink-60);
		font-family: var(--font-body);
		font-size: 0.9rem;
		font-weight: 600;
	}

	.phone-bar {
		height: 10px;
		overflow: hidden;
		border-radius: var(--radius-full);
		background: var(--paper-2);
	}

	.phone-bar span {
		display: block;
		height: 100%;
		border-radius: inherit;
		background: linear-gradient(90deg, var(--aqua-deep), var(--aqua) 80%, var(--gold));
		transition: width 400ms var(--ease);
	}

	.phone-meta {
		display: flex;
		justify-content: space-between;
		color: var(--ink-60);
		font-size: 12px;
		font-weight: 700;
	}

	.phone-cta {
		display: grid;
		min-height: 44px;
		margin-top: 6px;
		place-items: center;
		border-radius: 12px;
		color: var(--paper);
		background: var(--aqua-deep);
		font-weight: 800;
	}

	.toast {
		position: absolute;
		top: 18%;
		left: 6px;
		display: flex;
		align-items: center;
		gap: 10px;
		padding: 10px 16px 10px 10px;
		border-radius: var(--radius-full);
		background: var(--surface);
		color: var(--ink);
		box-shadow: 0 16px 40px rgb(0 0 0 / 35%);
		font-size: 14px;
		opacity: 0;
		transform: translateY(14px) scale(0.92);
		transition:
			opacity 420ms var(--ease),
			transform 520ms cubic-bezier(0.3, 1.5, 0.5, 1);
	}

	.toast.show {
		opacity: 1;
		transform: none;
	}

	.coin-ico {
		width: 26px;
		height: 26px;
		border: 3px solid var(--gold-deep);
		border-radius: 50%;
		background: var(--gold);
	}

	.note-bubble {
		position: absolute;
		right: -4%;
		bottom: 8px;
		max-width: 220px;
		padding: 12px 14px;
		border-radius: 18px 18px 4px 18px;
		background: #dcf8c6;
		color: #0c1b1a;
		box-shadow: 0 16px 40px rgb(0 0 0 / 30%);
		font-size: 13px;
		font-weight: 600;
		transform: rotate(2deg);
	}

	.hero-sea {
		position: relative;
		margin-top: -20px;
		line-height: 0;
	}

	@media (min-width: 960px) {
		.hero-grid {
			grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr);
			padding-bottom: 20px;
		}

		.stage {
			width: 380px;
		}

		.toast {
			left: -36px;
		}
	}

	/* ---- 2. Ticker --------------------------------------------------------- */
	.ticker {
		overflow: hidden;
		border-block: 1px solid rgb(12 27 26 / 10%);
		background: var(--gold);
	}

	.ticker-track {
		display: flex;
		width: max-content;
		margin: 0;
		padding: 0;
		list-style: none;
		animation: marquee 38s linear infinite;
	}

	.ticker li {
		display: inline-flex;
		align-items: center;
		gap: 22px;
		padding: 16px 0 16px 22px;
		color: var(--ink);
		font-family: var(--font-display);
		font-size: 1.05rem;
		font-weight: 700;
		white-space: nowrap;
	}

	.ticker li::after {
		width: 12px;
		height: 12px;
		border: 2px solid var(--ink);
		border-radius: 50%;
		content: '';
	}

	@keyframes marquee {
		to {
			transform: translateX(-50%);
		}
	}

	/* ---- 3. Causes --------------------------------------------------------- */
	.cause-row {
		display: grid;
		grid-auto-columns: minmax(200px, 1fr);
		grid-auto-flow: column;
		gap: var(--space-3);
		margin: 0 calc(var(--space-4) * -1);
		padding: 4px var(--space-4) 12px;
		overflow-x: auto;
		list-style: none;
		scroll-snap-type: x mandatory;
		scrollbar-width: none;
	}

	.cause-row li {
		scroll-snap-align: start;
	}

	.cause {
		display: grid;
		gap: 4px;
		height: 100%;
		padding: 10px 10px 16px;
		border: 1.5px solid var(--line);
		border-radius: 22px;
		color: var(--ink);
		background: var(--surface);
		text-decoration: none;
		transition:
			border-color var(--dur-fast) var(--ease),
			transform var(--dur-fast) var(--ease),
			box-shadow var(--dur-fast) var(--ease);
	}

	.cause:hover {
		border-color: var(--aqua-deep);
		box-shadow: 0 14px 30px rgb(12 27 26 / 10%);
		transform: translateY(-3px);
	}

	.cause-art {
		display: block;
		aspect-ratio: 160 / 112;
		margin-bottom: 8px;
		overflow: hidden;
		border-radius: 14px;
	}

	.cause strong {
		padding: 0 6px;
		font-family: var(--font-display);
		font-size: var(--text-lg);
	}

	.cause span:last-child {
		padding: 0 6px;
		color: var(--ink-60);
		font-size: var(--text-sm);
	}

	@media (min-width: 1100px) {
		.cause-row {
			grid-auto-flow: row;
			grid-template-columns: repeat(6, minmax(0, 1fr));
			margin: 0;
			padding: 4px 0 12px;
			overflow: visible;
		}
	}

	/* ---- 4. Campaigns ------------------------------------------------------ */
	.campaigns {
		padding-top: 0;
	}

	.see-all {
		color: var(--aqua-deep);
		font-weight: 700;
		text-decoration: none;
	}

	.see-all:hover {
		color: var(--ink);
		text-decoration: underline;
		text-decoration-color: var(--gold);
		text-decoration-thickness: 2px;
	}

	.empty-card {
		display: grid;
		gap: var(--space-5);
		align-items: center;
		padding: var(--space-4);
		border: 1.5px dashed var(--line);
		border-radius: 24px;
		background: var(--surface);
	}

	.empty-art {
		display: block;
		height: 160px;
		overflow: hidden;
		border-radius: 16px;
	}

	.empty-card strong {
		font-family: var(--font-display);
		font-size: var(--text-xl);
	}

	.empty-card p {
		margin: 6px 0 var(--space-4);
		color: var(--ink-60);
	}

	@media (min-width: 720px) {
		.empty-card {
			grid-template-columns: 260px minmax(0, 1fr);
		}
	}

	@media (max-width: 719px) {
		.campaigns .card-grid {
			display: grid;
			grid-auto-columns: 82%;
			grid-auto-flow: column;
			grid-template-columns: none;
			gap: var(--space-3);
			margin: 0 calc(var(--space-4) * -1);
			padding: 0 var(--space-4) 8px;
			overflow-x: auto;
			scroll-snap-type: x mandatory;
			scrollbar-width: none;
		}

		.campaigns .card-grid > :global(*) {
			scroll-snap-align: start;
		}
	}

	.campaigns .disclosure {
		margin-top: var(--space-4);
	}

	/* ---- 5. How ------------------------------------------------------------ */
	.how {
		padding-block: clamp(56px, 9vw, 104px);
		background:
			radial-gradient(800px 300px at 50% 0%, rgb(5 163 155 / 10%), transparent 70%), var(--paper-2);
	}

	.how-inner {
		display: grid;
		gap: var(--space-6);
	}

	/* ---- 6. Banks ---------------------------------------------------------- */
	.banks {
		padding-block: var(--space-7);
		text-align: center;
	}

	.banks-title {
		margin: 0 0 var(--space-5);
		color: var(--ink-60);
		font-family: var(--font-body);
		font-size: var(--text-base);
		font-weight: 700;
	}

	.banks ul {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: 10px;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.banks li {
		display: inline-flex;
		align-items: center;
		gap: 10px;
		padding: 6px 14px 6px 6px;
		border: 1px solid var(--line);
		border-radius: var(--radius-full);
		background: var(--surface);
		font-size: var(--text-sm);
		font-weight: 700;
	}

	/* ---- 7. Hosts ---------------------------------------------------------- */
	.hosts {
		padding-block: clamp(56px, 9vw, 104px);
		color: var(--paper);
		background:
			radial-gradient(900px 500px at 0% 0%, rgb(5 163 155 / 20%), transparent 60%), var(--ink);
	}

	.hosts h2 {
		color: var(--paper);
	}

	.bento {
		display: grid;
		gap: var(--space-3);
	}

	.tile {
		display: grid;
		align-content: start;
		gap: 8px;
		padding: var(--space-4);
		border: 1px solid rgb(251 247 238 / 10%);
		border-radius: 24px;
		background: rgb(251 247 238 / 5%);
		transition:
			border-color var(--dur-fast) var(--ease),
			background-color var(--dur-fast) var(--ease);
	}

	.tile:hover {
		border-color: rgb(5 163 155 / 60%);
		background: rgb(5 163 155 / 8%);
	}

	.tile h3 {
		margin: 8px 0 0;
		color: var(--paper);
		font-size: var(--text-xl);
	}

	.tile p {
		margin: 0;
		color: var(--on-ink-soft);
		font-size: var(--text-sm);
		line-height: 1.5;
	}

	.tile-visual {
		display: grid;
		min-height: 150px;
		place-items: center;
		padding: var(--space-4);
		border-radius: 18px;
		background: rgb(0 0 0 / 22%);
	}

	.wa .tile-visual {
		background:
			radial-gradient(circle at 20% 20%, rgb(255 255 255 / 4%) 2px, transparent 3px) 0 0 / 18px 18px,
			#0b2420;
	}

	.chat {
		display: grid;
		width: 100%;
		max-width: 340px;
		gap: 10px;
	}

	.bubble {
		position: relative;
		max-width: 300px;
		padding: 10px 12px 18px;
		border-radius: 12px 12px 12px 2px;
		background: #005c4b;
		color: #e9edef;
		font-size: 13px;
		line-height: 1.45;
		justify-self: start;
	}

	.bubble strong {
		display: block;
	}

	.bubble.in-msg {
		justify-self: end;
		border-radius: 12px 12px 2px 12px;
		background: #202c33;
	}

	.who {
		display: block;
		color: #f2b01e;
		font-size: 12px;
		font-weight: 700;
	}

	.bubble .time {
		position: absolute;
		right: 8px;
		bottom: 4px;
		color: #8fd3c4;
		font-size: 10px;
	}

	.faces {
		display: flex;
		justify-content: center;
	}

	.f,
	.plus {
		display: grid;
		width: 60px;
		height: 60px;
		margin-left: -14px;
		place-items: center;
		border: 3px solid var(--ink);
		border-radius: 50%;
		font-weight: 800;
	}

	.f.a {
		margin-left: 0;
		color: var(--ink);
		background: var(--gold);
	}

	.f.b {
		color: var(--paper);
		background: var(--aqua-deep);
	}

	.f.c {
		color: var(--ink);
		background: var(--aqua-tint);
	}

	.plus {
		border-style: dashed;
		border-color: rgb(251 247 238 / 40%);
		color: var(--paper);
		background: transparent;
		font-size: 24px;
	}

	.mini-list {
		align-content: center;
		gap: 12px;
		place-items: stretch;
	}

	.mini-list span {
		display: grid;
		gap: 6px;
		font-size: 13px;
	}

	.mini-list b {
		color: var(--paper);
	}

	.mini-list i {
		position: relative;
		display: block;
		height: 8px;
		border-radius: var(--radius-full);
		background: rgb(251 247 238 / 12%);
	}

	.mini-list i::after {
		position: absolute;
		inset: 0 auto 0 0;
		width: var(--w);
		border-radius: inherit;
		background: linear-gradient(90deg, var(--aqua), var(--gold));
		content: '';
	}

	.app-visual {
		align-content: center;
		gap: 8px;
		background: linear-gradient(160deg, #1c3a36, #0c1b1a);
	}

	.app-visual img {
		border-radius: 18px;
		box-shadow: 0 12px 30px rgb(0 0 0 / 40%);
	}

	.app-visual span {
		color: var(--paper);
		font-size: 13px;
		font-weight: 600;
	}

	.hosts-cta {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-4);
		margin-top: var(--space-6);
		color: var(--on-ink-soft);
		font-size: var(--text-sm);
	}

	@media (min-width: 720px) {
		.bento {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}

	@media (min-width: 1100px) {
		.bento {
			grid-template-columns: 1.4fr 1fr 1fr;
		}

		.wa {
			grid-row: span 2;
		}

		.wa .tile-visual {
			min-height: 340px;
		}

		.app {
			grid-column: 2 / span 2;
		}
	}

	/* ---- 8. Trust ---------------------------------------------------------- */
	.promises {
		display: grid;
		gap: var(--space-3);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.promises li {
		padding: var(--space-5);
		border: 1px solid var(--line);
		border-radius: 22px;
		background: var(--surface);
	}

	.promises .n {
		color: var(--aqua-deep);
		font-family: var(--font-display);
		font-size: 2.2rem;
		font-weight: 700;
		line-height: 1;
	}

	.promises h3 {
		margin: var(--space-3) 0 6px;
		font-size: var(--text-lg);
	}

	.promises p {
		margin: 0;
		color: var(--ink-60);
		font-size: var(--text-sm);
		line-height: 1.55;
	}

	.honest {
		max-width: 70ch;
		margin: var(--space-5) 0 0;
		padding: var(--space-4) var(--space-5);
		border-left: 4px solid var(--gold);
		border-radius: 0 14px 14px 0;
		background: var(--gold-tint);
		font-size: var(--text-sm);
	}

	@media (min-width: 720px) {
		.promises {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}

	@media (min-width: 1100px) {
		.promises {
			grid-template-columns: repeat(4, minmax(0, 1fr));
		}
	}

	/* ---- 9. FAQ ------------------------------------------------------------ */
	.faq {
		padding-top: 0;
		max-width: 880px;
	}

	/* ---- 10. Finale -------------------------------------------------------- */
	.finale {
		position: relative;
		overflow: hidden;
		padding-top: clamp(64px, 10vw, 120px);
		color: var(--paper);
		background: var(--ink);
		text-align: center;
		isolation: isolate;
	}

	.finale-scene {
		position: absolute;
		inset: auto 0 0;
		z-index: -1;
		line-height: 0;
	}

	.finale-inner {
		padding-bottom: 290px;
	}

	.finale h2 {
		max-width: 16ch;
		margin: 0 auto;
		color: var(--paper);
		font-size: clamp(2.2rem, 5.5vw, 4rem);
		line-height: 1.02;
		letter-spacing: -0.03em;
	}

	.finale p {
		margin: var(--space-4) 0 0;
		color: var(--on-ink-soft);
		font-size: var(--text-lg);
	}

	.finale .hero-actions {
		justify-content: center;
	}

	@media (prefers-reduced-motion: reduce) {
		.stars,
		.pulse::after,
		.in .dot,
		.phone,
		.ticker-track {
			animation: none;
		}

		.toast {
			transition: none;
		}
	}
</style>
