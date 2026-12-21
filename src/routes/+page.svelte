<script lang="ts">
	/**
	 * The home page — GoFundMe-inspired photography-first community showcase,
	 * built in ChipIn's Warm Paper, Ink, Aquamarine & Gold identity.
	 *
	 *   1. Orbit Hero: warm paper stage with 6 circular real-photo cause medallions
	 *      and side-by-side primary CTAs on every viewport including mobile.
	 *   2. Direct-Giving Pillars: sculptural 4-pillar trust & fee bar.
	 *   3. Discover fundraisers: category tabs + asymmetric 5-card spotlight grid.
	 *   4. How ChipIn works: interactive 3-step real-photo walkthrough,
	 *      upgraded animated MoneyPath transfer diagram, and actual Bahamian
	 *      bank & payment network logos.
	 *   5. Causes: 6 real-photo editorial category cards.
	 *   6. Built for Trust (Deep Ink Sanctuary): shield-coin crest, 2x2 trust
	 *      pillars, real Bahamian photo strip, and honest promise callout.
	 *   7. For Hosts (Warm Paper): WhatsApp kit, co-hosts & team pages, installable app.
	 *   8. Straight answers: two-column FAQ.
	 *   9. Closing real-photo CTA banner.
	 */
	import { browser } from '$app/env';
	import { resolve } from '$app/paths';
	import Avatar from '#lib/components/Avatar.svelte';
	import Button from '#lib/components/Button.svelte';
	import CampaignCard from '#lib/components/CampaignCard.svelte';
	import DirectBankTransfers from '#lib/components/DirectBankTransfers.svelte';
	import FaqAccordion from '#lib/components/FaqAccordion.svelte';
	import MoneyPath from '#lib/components/MoneyPath.svelte';
	import ProgressCoinBar from '#lib/components/ProgressCoinBar.svelte';
	import SiteFooter from '#lib/components/SiteFooter.svelte';
	import SiteHeader from '#lib/components/SiteHeader.svelte';
	import StatusChip from '#lib/components/StatusChip.svelte';
	import { deadlineLabel } from '#lib/deadline.ts';
	import { CATEGORY_IDS, categoryLabel } from '#lib/categories.ts';
	import { catalogueCards } from '#lib/prototype/campaigns.ts';
	import { photoAlt, photoSrc, type PrototypePhotoId } from '#lib/prototype/photos.ts';
	import { dataMode, loadListedCampaigns, type CardCampaign } from '#lib/data/index.ts';
	import { SITE_URL, jsonLdScript } from '#lib/seo.ts';

	const appIconId = $props.id();
	const live = dataMode === 'live';

	let cards = $state<CardCampaign[]>(live ? [] : catalogueCards());
	let cardsLoaded = $state(!live);
	let activeCategory = $state<string>('All');
	let activeStep = $state<0 | 1 | 2>(0);

	$effect(() => {
		if (!browser || !live) return;

		loadListedCampaigns()
			.then((list) => (cards = list))
			.catch(() => (cards = []))
			.finally(() => (cardsLoaded = true));
	});

	const filterCategories = $derived.by(() => {
		const present = new Set(cards.map((c) => c.category));
		const ordered = CATEGORY_IDS.filter((cat) => present.has(cat as CardCampaign['category']));
		return ['All', ...ordered];
	});

	const filteredCards = $derived(
		activeCategory === 'All' ? cards : cards.filter((c) => c.category === activeCategory)
	);

	const useSpotlight = $derived(activeCategory === 'All' && filteredCards.length >= 5);
	const featured = $derived(useSpotlight ? filteredCards[0] : null);
	const gridCards = $derived(useSpotlight ? filteredCards.slice(1, 5) : filteredCards.slice(0, 6));

	function hrefFor(entry: CardCampaign): string | undefined {
		if (live) return resolve('/c/[slug]', { slug: entry.slug });
		return entry.hasPage ? resolve('c/rainbow') : undefined;
	}

	function causeHref(id: string): string {
		return `${resolve('discover')}?cause=${encodeURIComponent(id)}`;
	}

	const money = new Intl.NumberFormat('en-BS', {
		style: 'currency',
		currency: 'BSD',
		maximumFractionDigits: 0
	});

	/* ---- Hero real-photo cause medallions (GoFundMe-inspired orbit) -------- */
	type Medallion = {
		id: PrototypePhotoId;
		label: string;
		cause: string;
		pct: number;
		pos: string;
		side: 'left' | 'right';
		size: 'sm' | 'md' | 'lg';
		ringColor: 'aqua' | 'gold';
	};

	const heroMedallions: readonly Medallion[] = [
		{
			id: 'care',
			label: 'Medical',
			cause: 'Medical',
			pct: 74,
			pos: 'center 35%',
			side: 'left',
			size: 'md',
			ringColor: 'aqua'
		},
		{
			id: 'friends',
			label: 'Community',
			cause: 'Community',
			pct: 66,
			pos: 'center 58%',
			side: 'left',
			size: 'lg',
			ringColor: 'gold'
		},
		{
			id: 'reading',
			label: 'Education',
			cause: 'Education',
			pct: 53,
			pos: 'center 48%',
			side: 'left',
			size: 'sm',
			ringColor: 'aqua'
		},
		{
			id: 'food',
			label: 'Emergency',
			cause: 'Emergency',
			pct: 73,
			pos: 'center 38%',
			side: 'right',
			size: 'md',
			ringColor: 'gold'
		},
		{
			id: 'gathering',
			label: 'Youth sports',
			cause: 'Education',
			pct: 42,
			pos: 'center 42%',
			side: 'right',
			size: 'lg',
			ringColor: 'aqua'
		},
		{
			id: 'memorial',
			label: 'Memorials',
			cause: 'Funeral',
			pct: 81,
			pos: 'center 55%',
			side: 'right',
			size: 'sm',
			ringColor: 'gold'
		}
	];

	const leftMedallions = heroMedallions.filter((m) => m.side === 'left');
	const rightMedallions = heroMedallions.filter((m) => m.side === 'right');

	/* ---- Interactive 3-step "How it works" walkthrough --------------------- */
	const steps = [
		{
			n: '01',
			title: 'Start your page in five minutes',
			body: 'Share your story, pick a cover photo, and list the Bahamian bank accounts you already use. A real person at ChipIn reviews every page before it goes live.',
			photo: 'kitchen' as PrototypePhotoId,
			photoPos: 'center 55%',
			badge: 'Step 1 · Host setup',
			captionTitle: 'Fit out the Fox Hill community kitchen',
			captionMeta: 'Bank of The Bahamas + RBC linked · BSD $3,500 goal'
		},
		{
			n: '02',
			title: 'Share straight to WhatsApp',
			body: 'Send a ready-made message and a live Status image to family chats, church groups, and neighbours. Supporters open your page, pick their own bank, and transfer directly.',
			photo: 'gathering' as PrototypePhotoId,
			photoPos: 'center 42%',
			badge: 'Step 2 · One-tap WhatsApp kit',
			captionTitle: 'Netball kits for Marsh Harbour',
			captionMeta: '“Just sent $40 from my RBC — go team!” · Shared to 3 WhatsApp groups'
		},
		{
			n: '03',
			title: 'Confirm gifts straight from your bank',
			body: 'Money never passes through ChipIn. When a transfer lands in your account, tap confirm and your public coin-bar moves honestly — no chasing screenshots in group chats.',
			photo: 'friends' as PrototypePhotoId,
			photoPos: 'center 58%',
			badge: 'Step 3 · Host-confirmed ledger',
			captionTitle: 'Reopen the Rainbow Community Centre',
			captionMeta: 'BSD $5,240 marked received by the host of BSD $8,000 goal'
		}
	] as const;

	/* ---- Real-photo cause categories --------------------------------------- */
	const causeCards: ReadonlyArray<{
		id: string;
		label: string;
		line: string;
		photo: PrototypePhotoId;
		pos: string;
	}> = [
		{
			id: 'Medical',
			label: 'Medical & family care',
			line: 'Surgery, specialist care abroad, recovery at home',
			photo: 'care',
			pos: 'center 35%'
		},
		{
			id: 'Community',
			label: 'Community & church',
			line: 'Parish roofs, community halls, neighbourhood tables',
			photo: 'table',
			pos: 'center 62%'
		},
		{
			id: 'Education',
			label: 'School & youth',
			line: 'Reading rooms, tuition fees, uniforms and team trips',
			photo: 'reading',
			pos: 'center 50%'
		},
		{
			id: 'Funeral',
			label: 'Funerals & memorials',
			line: 'A dignified goodbye without chasing pledges in chats',
			photo: 'memorial',
			pos: 'center 58%'
		},
		{
			id: 'Emergency',
			label: 'Storm & emergency',
			line: 'Food cupboards, roof repairs and rebuilding after storms',
			photo: 'food',
			pos: 'center 42%'
		},
		{
			id: 'Other',
			label: 'Markets, cookouts & dreams',
			line: 'Community kitchens, local growers and bright ideas',
			photo: 'produce',
			pos: 'center 60%'
		}
	];

	const trustPillars = [
		{
			num: '01',
			tag: 'Human review',
			title: 'A person checks every campaign',
			body: 'Before any link goes live, someone at ChipIn reviews the story and every receiving bank account listed on the page.',
			icon: 'review'
		},
		{
			num: '02',
			tag: 'ID & bank match',
			title: 'Verified Host & Org badges',
			body: 'Hosts and organisations can verify government ID, org proof, and bank-name match for a visible badge on every page.',
			icon: 'badge'
		},
		{
			num: '03',
			tag: 'Host-confirmed',
			title: 'Only confirmed deposits count',
			body: 'Donors upload proof of transfer; the progress bar moves only after the host checks their own bank statement and confirms.',
			icon: 'ledger'
		},
		{
			num: '04',
			tag: 'Zero custody',
			title: 'ChipIn never touches your bank',
			body: 'No bank logins, no pooled balances, and no payout holds — money goes straight from your banking app to the host.',
			icon: 'direct'
		}
	] as const;

	const faqs = [
		{
			id: 'holds',
			category: 'Giving',
			question: 'Does ChipIn access my bank account or hold my money?',
			answer:
				'No. ChipIn never accesses, connects to, or touches your bank account, and never holds donations. You transfer money straight from your own Bahamian banking app to the host’s account, then upload your proof of transfer on ChipIn so the host can confirm it.'
		},
		{
			id: 'how-updates',
			category: 'Giving',
			question: 'How does a bank transfer update the campaign total?',
			answer:
				'After sending your transfer in your own banking app (RBC, CIBC, Scotiabank, Fidelity, Bank of The Bahamas, or Commonwealth Bank), upload your receipt or transfer screenshot on ChipIn. The host checks their own bank statement and confirms the deposit arrived — only then does the public campaign progress update.'
		},
		{
			id: 'timing',
			category: 'Giving',
			question: 'How long does my transfer take to show up?',
			answer:
				'Same-bank transfers often arrive the same day. Cross-bank transfers between two different Bahamian banks use local ACH clearing and typically take 2 to 5 business days. Your private status link updates as soon as the host confirms your deposit landed.'
		},
		{
			id: 'cost',
			category: 'Giving',
			question: 'What does it cost to chip in or start a campaign?',
			answer:
				'0% platform fee. Starting a campaign is free and ChipIn takes nothing out of any gift — 100% of what you send goes straight to the host. Your bank may still apply its normal transfer fee.'
		},
		{
			id: 'who-can-start',
			category: 'Hosting',
			question: 'Who can start a ChipIn fundraiser?',
			answer:
				'Individuals, families, churches, schools, clubs, and registered organisations across The Bahamas — from Grand Bahama to Inagua. Hosts can list every Bahamian bank account they receive on so supporters can send from the same bank whenever possible.'
		},
		{
			id: 'host-manage',
			category: 'Hosting',
			question: 'How do I confirm transfers and manage my fundraiser?',
			answer:
				'Sign in to your Host Dashboard anytime using a one-time 6-digit email code (no password to remember). You can review reported transfers and receipts, confirm gifts once they appear on your bank statement, post progress updates, download printable QR flyers, and invite co-hosts to help.'
		},
		{
			id: 'genuine',
			category: 'Trust & Safety',
			question: 'How do I know a campaign is genuine?',
			answer:
				'A real person at ChipIn reviews every campaign and its receiving bank accounts before it goes live, and pauses a campaign automatically if bank details change. Hosts can also earn a Verified Host or Verified Organisation badge through an ID and bank-name check. Always give to people and causes you can verify, and never send money to an account shared outside the campaign page.'
		},
		{
			id: 'confirmed',
			category: 'Trust & Safety',
			question: 'What does “Confirmed by host” mean?',
			answer:
				'It means the host checked their own bank statement and confirmed that your transfer arrived. Because ChipIn never logs into anyone’s bank account, the progress bar honestly reflects the host’s confirmed record.'
		},
		{
			id: 'abroad',
			category: 'Giving',
			question: 'Can family and friends abroad chip in too?',
			answer:
				'Yes. Supporters in the diaspora with a Bahamian bank account can transfer directly, or arrange an international transfer using the host’s details and report it on the campaign page. Digital wallets like SandDollar and Kanoo and local credit unions are coming soon.'
		}
	];

	const RING_C = 2 * Math.PI * 58;

	const structuredData = {
		'@context': 'https://schema.org',
		'@graph': [
			{
				'@type': 'Organization',
				'@id': `${SITE_URL}/#organization`,
				name: 'ChipIn',
				url: `${SITE_URL}/`,
				logo: `${SITE_URL}/icons/icon-512.png`,
				email: 'hello@chipin242.com',
				areaServed: {
					'@type': 'Country',
					name: 'The Bahamas'
				},
				description:
					'Non-custodial community fundraising platform for The Bahamas with a 0% platform fee. Supporters transfer directly from their Bahamian bank to the host’s bank account.'
			},
			{
				'@type': 'WebSite',
				'@id': `${SITE_URL}/#website`,
				url: `${SITE_URL}/`,
				name: 'ChipIn',
				description: 'Direct community fundraising for The Bahamas — 0% platform fee.',
				publisher: { '@id': `${SITE_URL}/#organization` }
			},
			{
				'@type': 'WebApplication',
				name: 'ChipIn',
				url: `${SITE_URL}/`,
				applicationCategory: 'FinanceApplication',
				operatingSystem: 'Web, iOS, Android',
				offers: {
					'@type': 'Offer',
					price: '0',
					priceCurrency: 'BSD'
				},
				description:
					'Start a free community fundraiser in The Bahamas. Supporters send straight from RBC, CIBC, Scotiabank, Fidelity, Bank of The Bahamas, or Commonwealth Bank to the host’s account with 0% platform fee.'
			},
			{
				'@type': 'FAQPage',
				mainEntity: faqs.map((item) => ({
					'@type': 'Question',
					name: item.question,
					acceptedAnswer: {
						'@type': 'Answer',
						text: item.answer
					}
				}))
			}
		]
	};
</script>

<svelte:head>
	<title>ChipIn | Everybody puts something in</title>
	<meta
		name="description"
		content="Raise money with your people, straight to your own Bahamian bank. Free fundraising pages for medical bills, funerals, churches, schools and storm relief."
	/>
	<link rel="canonical" href={`${SITE_URL}/`} />
	<!-- eslint-disable-next-line svelte/no-at-html-tags -->
	{@html jsonLdScript(structuredData)}
</svelte:head>

<SiteHeader
	links={[
		{ label: 'How it works', href: '#how' },
		{ label: 'Causes', href: '#causes' },
		{ label: 'Trust', href: '#trust' }
	]}
/>

<main>
	<!-- 1. GoFundMe-inspired Orbit Hero with real Bahamian photography ------- -->
	<section class="hero" aria-labelledby="hero-heading">
		<div class="shell hero-stage">
			<div class="orbit orbit-left" aria-label="Popular causes">
				{#each leftMedallions as item, idx (item.id)}
					<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- resolved in causeHref -->
					<a class="medallion sz-{item.size} pos-l-{idx}" href={causeHref(item.cause)}>
						<span class="ring-frame">
							<svg class="ring-svg" viewBox="0 0 124 124" aria-hidden="true">
								<circle class="ring-track" cx="62" cy="62" r="58"></circle>

								<circle
									class="ring-fill {item.ringColor}"
									cx="62"
									cy="62"
									r="58"
									stroke-dasharray={RING_C}
									stroke-dashoffset={RING_C * (1 - item.pct / 100)}
								></circle>
							</svg>
							<img
								src={photoSrc(item.id, 'square')}
								alt={photoAlt(item.id)}
								width="832"
								height="832"
								style:object-position={item.pos}
								fetchpriority="high"
							/>
						</span>
						<span class="medallion-tag">{item.label}</span>
					</a>
				{/each}
			</div>

			<div class="hero-center">
				<p class="eyebrow">The Bahamas · Direct community fundraising</p>
				<h1 id="hero-heading">
					Everybody puts something <span class="in"
						>ı<span class="coin" aria-hidden="true"></span>n</span
					>.
				</h1>
				<p class="hero-lead">
					Start a free fundraiser for medical care, a church roof, a funeral, or a school team.
					Supporters send straight from their bank to yours with <strong>0% platform fees</strong>.
				</p>
				<div class="hero-actions">
					<a class="cta-primary" href={resolve('start')}>Start a ChipIn</a>
					<a class="cta-secondary" href={resolve('discover')}>Explore fundraisers</a>
				</div>
				<ul class="hero-checks">
					<li>
						<svg viewBox="0 0 16 16" aria-hidden="true"><path d="m3.5 8.5 3 3 6-6.5"></path></svg>
						Free to start
					</li>
					<li>
						<svg viewBox="0 0 16 16" aria-hidden="true"><path d="m3.5 8.5 3 3 6-6.5"></path></svg>
						Checked by a person
					</li>
					<li>
						<svg viewBox="0 0 16 16" aria-hidden="true"><path d="m3.5 8.5 3 3 6-6.5"></path></svg>
						Every Bahamian bank
					</li>
				</ul>
			</div>

			<div class="orbit orbit-right" aria-label="More causes">
				{#each rightMedallions as item, idx (item.id)}
					<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- resolved in causeHref -->
					<a class="medallion sz-{item.size} pos-r-{idx}" href={causeHref(item.cause)}>
						<span class="ring-frame">
							<svg class="ring-svg" viewBox="0 0 124 124" aria-hidden="true">
								<circle class="ring-track" cx="62" cy="62" r="58"></circle>

								<circle
									class="ring-fill {item.ringColor}"
									cx="62"
									cy="62"
									r="58"
									stroke-dasharray={RING_C}
									stroke-dashoffset={RING_C * (1 - item.pct / 100)}
								></circle>
							</svg>
							<img
								src={photoSrc(item.id, 'square')}
								alt={photoAlt(item.id)}
								width="832"
								height="832"
								style:object-position={item.pos}
								fetchpriority="high"
							/>
						</span>
						<span class="medallion-tag">{item.label}</span>
					</a>
				{/each}
			</div>
		</div>

		<!-- Mobile & tablet real-photo medallion showcase -->
		<div class="shell mobile-orbit" aria-label="Browse causes">
			{#each heroMedallions as item (item.id)}
				<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- resolved in causeHref -->
				<a class="mobile-medallion" href={causeHref(item.cause)}>
					<span class="ring-frame">
						<svg class="ring-svg" viewBox="0 0 124 124" aria-hidden="true">
							<circle class="ring-track" cx="62" cy="62" r="58"></circle>

							<circle
								class="ring-fill {item.ringColor}"
								cx="62"
								cy="62"
								r="58"
								stroke-dasharray={RING_C}
								stroke-dashoffset={RING_C * (1 - item.pct / 100)}
							></circle>
						</svg>
						<img
							src={photoSrc(item.id, 'square')}
							alt={photoAlt(item.id)}
							width="832"
							height="832"
							style:object-position={item.pos}
						/>
					</span>
					<span class="medallion-tag">{item.label}</span>
				</a>
			{/each}
		</div>
	</section>

	<!-- 2. Elevated Direct-Giving Pillars Showcase --------------------------- -->
	<section class="pillars-section shell" aria-label="Why Bahamians choose ChipIn">
		<div class="pillars-card">
			<div class="pillar">
				<span class="pillar-icon gold" aria-hidden="true">
					<svg viewBox="0 0 24 24">
						<circle cx="12" cy="12" r="8.5"></circle>
						<path
							d="M12 7.5v9M14.8 9.8c0-1-1.2-1.8-2.8-1.8s-2.8.8-2.8 1.8c0 2.2 5.6 1.2 5.6 3.6 0 1.1-1.2 2-2.8 2s-2.8-.8-2.8-2"
						></path>
					</svg>
				</span>
				<div class="pillar-text">
					<p class="pillar-stat tabular">0% fee</p>
					<h2>Every dollar reaches the host</h2>
					<p>No platform cut, no hidden deductions, and free to start any personal campaign.</p>
				</div>
			</div>

			<div class="pillar">
				<span class="pillar-icon aqua" aria-hidden="true">
					<svg viewBox="0 0 24 24">
						<path d="M3 9.5 12 4l9 5.5"></path>
						<path d="M5 10v8M10 10v8M14 10v8M19 10v8M3 20h18"></path>
					</svg>
				</span>
				<div class="pillar-text">
					<p class="pillar-stat">Direct rail</p>
					<h2>Straight to your own bank</h2>
					<p>No US bank account, no payout holds, and no middleman sitting on your funds.</p>
				</div>
			</div>

			<div class="pillar">
				<span class="pillar-icon aqua" aria-hidden="true">
					<svg viewBox="0 0 24 24">
						<path d="M12 3 4.5 6v5.5c0 4.6 3.2 8.2 7.5 9.5 4.3-1.3 7.5-4.9 7.5-9.5V6L12 3Z"></path>

						<path d="m9 12 2 2 4-4"></path>
					</svg>
				</span>
				<div class="pillar-text">
					<p class="pillar-stat">Human check</p>
					<h2>Reviewed before launch</h2>
					<p>A real person checks every story and receiving bank account before it goes live.</p>
				</div>
			</div>

			<div class="pillar">
				<span class="pillar-icon gold" aria-hidden="true">
					<svg viewBox="0 0 24 24">
						<circle cx="12" cy="12" r="9"></circle>

						<path d="M3.5 12h17M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"></path>
					</svg>
				</span>
				<div class="pillar-text">
					<p class="pillar-stat tabular">700+ islands</p>
					<h2>Grand Bahama to Inagua</h2>
					<p>Works across every major Bahamian bank, plus family giving from abroad.</p>
				</div>
			</div>
		</div>
	</section>

	<!-- 3. Discover fundraisers — GoFundMe asymmetric spotlight grid --------- -->
	<section class="section shell" id="campaigns" aria-labelledby="campaigns-heading">
		<div class="discover-head">
			<div>
				<p class="eyebrow">{live ? 'Open right now' : 'Example fundraisers'}</p>
				<h2 id="campaigns-heading">Discover fundraisers inspired by your community</h2>
			</div>
			<a class="see-all" href={resolve('discover')}>See all fundraisers →</a>
		</div>

		{#if filterCategories.length > 2}
			<div class="filter-bar" role="tablist" aria-label="Filter fundraisers by cause">
				{#each filterCategories as cat (cat)}
					<button
						type="button"
						role="tab"
						class="filter-pill"
						class:active={activeCategory === cat}
						aria-selected={activeCategory === cat}
						onclick={() => (activeCategory = cat)}
					>
						{cat === 'All' ? 'All' : categoryLabel(cat)}
					</button>
				{/each}
			</div>
		{/if}

		{#if !cardsLoaded}
			<p class="empty-note" role="status">Loading campaigns…</p>
		{:else if filteredCards.length === 0}
			<div class="empty-box">
				<p>
					<strong>The first campaigns are on their way.</strong>
				</p>

				<p>Be one of the first. It takes about five minutes to set up.</p>

				<Button href={resolve('start')}>Start a ChipIn</Button>
			</div>
		{:else if useSpotlight && featured}
			{@const featHref = hrefFor(featured)}

			{@const featPct =
				featured.goal > 0
					? Math.min(100, Math.round((featured.received / featured.goal) * 100))
					: 0}
			{@const featDeadline = deadlineLabel(featured.endsAt)}
			<div class="spotlight-layout">
				<article class="spotlight-card">
					<div class="spotlight-media">
						<img src={featured.coverImage} alt={featured.coverAlt} width="832" height="832" />
						<StatusChip label={categoryLabel(featured.category)} tone="active" />
						<span class="featured-pill">Featured</span>
					</div>
					<div class="spotlight-body">
						<p class="spot-location">{featured.location}</p>
						<h3>
							{#if featHref}
								<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- resolved in hrefFor -->
								<a href={featHref}>{featured.title}</a>
							{:else}
								{featured.title}
							{/if}
						</h3>
						{#if featured.story}
							<p class="spot-story">{featured.story}</p>
						{/if}
						{#if featured.hostName}
							<p class="spot-host">
								<Avatar
									name={featured.hostName}
									src={featured.hostAvatar}
									kind={featured.hostKind ?? 'person'}
									size={30}
									verified={featured.hostVerified}
									surface="var(--surface)"
								/>
								<span>Hosted by <strong>{featured.hostName}</strong></span>
							</p>
						{/if}
						{#if !live}
							<p class="spot-recent">
								<span class="spot-coin" aria-hidden="true"></span>
								<span><strong>Keisha M.</strong> chipped in BSD $100 · 2 hours ago</span>
							</p>
						{/if}
						<div class="spot-progress">
							<ProgressCoinBar
								received={featured.received}
								goal={featured.goal}
								showLabel={false}
							/>
							<div class="spot-figures tabular">
								<span>
									<strong>{money.format(featured.received)}</strong> confirmed of {money.format(
										featured.goal
									)}
								</span>
								<span class="spot-pct">{featPct}%</span>
							</div>
							{#if featDeadline}
								<p class="spot-meta">{featDeadline} · Host-confirmed total</p>
							{/if}
						</div>
					</div>
				</article>

				<div class="spotlight-grid">
					{#each gridCards as campaign (campaign.slug)}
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
							hostVerifiedKind={campaign.hostVerifiedKind}
							endsAt={campaign.endsAt}
						/>
					{/each}
				</div>
			</div>
		{:else}
			<div class="card-grid">
				{#each gridCards as campaign (campaign.slug)}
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
						hostVerifiedKind={campaign.hostVerifiedKind}
						endsAt={campaign.endsAt}
					/>
				{/each}
			</div>
		{/if}
	</section>

	<!-- 4. How ChipIn works — Steps, Direct MoneyPath & Actual Bank Logos ---- -->
	<section class="band how-band" id="how" aria-labelledby="how-heading">
		<div class="shell">
			<div class="section-head">
				<div>
					<p class="eyebrow">How it works</p>
					<h2 id="how-heading">Fundraising on ChipIn is direct, local, and honest.</h2>
				</div>
				<p>
					Start in five minutes, share to WhatsApp, and receive gifts straight into your Bahamian
					bank account — with ChipIn keeping the page people trust.
				</p>
			</div>

			<div class="steps-showcase">
				<div class="steps-list" role="tablist" aria-label="Three steps to fundraise on ChipIn">
					{#each steps as step, i (step.n)}
						<button
							type="button"
							role="tab"
							class="step-card"
							class:active={activeStep === i}
							aria-selected={activeStep === i}
							onclick={() => (activeStep = i as 0 | 1 | 2)}
						>
							<span class="step-num tabular">{step.n}</span>
							<span class="step-copy">
								<strong>{step.title}</strong>
								<span>{step.body}</span>
							</span>
						</button>
					{/each}
				</div>

				<div class="step-stage" role="tabpanel">
					{#key activeStep}
						{@const current = steps[activeStep]}
						<div class="stage-photo">
							<img
								src={photoSrc(current.photo, 'full')}
								alt={photoAlt(current.photo)}
								width="1248"
								height="832"
								style:object-position={current.photoPos}
							/>
							<span class="stage-badge">{current.badge}</span>
						</div>
						<div class="stage-caption">
							<div class="stage-caption-text">
								<strong>{current.captionTitle}</strong>
								<span>{current.captionMeta}</span>
							</div>
							{#if activeStep === 2}
								<StatusChip label="Marked received" tone="received" />
							{:else if activeStep === 1}
								<StatusChip label="WhatsApp ready" tone="active" />
							{:else}
								<StatusChip label="0% fee" tone="active" />
							{/if}
						</div>
					{/key}
				</div>
			</div>

			<!-- Upgraded Money Flow Section -->
			<div class="flow-subsection" aria-labelledby="flow-heading">
				<div class="flow-head">
					<p class="eyebrow">Where your money goes</p>
					<h3 id="flow-heading">Your gift moves straight from your bank to theirs.</h3>
					<p>
						ChipIn sits strictly beside the transfer — never in the middle — so there are no
						platform holds, no withdrawal fees, and no foreign accounts required.
					</p>
				</div>
				<MoneyPath />
			</div>

			<!-- Direct Local Bank Transfers — Zero Bank Access + 3-Step Verification Flow -->
			<div class="banks-showcase">
				<DirectBankTransfers headingTag="h3" />
			</div>
		</div>
	</section>

	<!-- 5. Causes — Real-photo editorial category cards ---------------------- -->
	<section class="section shell" id="causes" aria-labelledby="causes-heading">
		<div class="section-head">
			<div>
				<p class="eyebrow">What moves you?</p>
				<h2 id="causes-heading">Fundraise for what matters most to your people.</h2>
			</div>
			<p>
				From medical care abroad and parish roof repairs to reading rooms and storm cupboards — pick
				a category to browse active causes across The Bahamas.
			</p>
		</div>

		<ul class="cause-grid">
			{#each causeCards as cause (cause.id)}
				<li>
					<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- resolved in causeHref -->
					<a class="cause-card" href={causeHref(cause.id)}>
						<div class="cause-media">
							<img
								src={photoSrc(cause.photo, 'square')}
								alt={photoAlt(cause.photo)}
								width="832"
								height="832"
								style:object-position={cause.pos}
							/>
						</div>
						<div class="cause-body">
							<h3>{cause.label}</h3>
							<p>{cause.line}</p>
							<span class="cause-link">Browse causes →</span>
						</div>
					</a>
				</li>
			{/each}
		</ul>
	</section>

	<!-- 6. The ChipIn Trust Standard (Deep Ink Editorial Sanctuary) --------- -->
	<section class="band-dark on-dark trust-sanctuary" id="trust" aria-labelledby="trust-heading">
		<div class="shell trust-shell">
			<div class="trust-hero">
				<div class="trust-intro">
					<span class="trust-eyebrow-pill">
						<svg viewBox="0 0 20 20" aria-hidden="true">
							<path
								d="M10 2.2 3.5 4.8v4.8c0 4.2 2.8 7.5 6.5 8.8 3.7-1.3 6.5-4.6 6.5-8.8V4.8L10 2.2Z"
							/>
							<path d="m7.2 10.1 2 2 3.8-4" />
						</svg>
						The ChipIn Trust Standard
					</span>
					<h2 id="trust-heading">We protect your generosity — without ever touching your money.</h2>
					<p class="trust-sub">
						Bahamians already chip in for each other every week over WhatsApp and at church. ChipIn
						replaces scattered screenshots and guesswork with one clear, human-reviewed page.
					</p>

					<dl class="trust-metrics" aria-label="ChipIn trust highlights">
						<div>
							<dt>Reviewed before going live</dt>
							<dd class="tabular">100%</dd>
						</div>
						<div>
							<dt>Held or touched by ChipIn</dt>
							<dd class="tabular">0%</dd>
						</div>
						<div>
							<dt>Verification badge tiers</dt>
							<dd>Host &amp; Org</dd>
						</div>
					</dl>

					<div class="trust-actions">
						<a class="trust-cta-primary" href={resolve('trust')}>How verification works →</a>
						<a class="trust-cta-ghost" href={resolve('contact')}>Report a concern</a>
					</div>
				</div>

				<aside class="trust-dossier" aria-label="What ChipIn checks on every campaign">
					<div class="dossier-head">
						<span class="dossier-dot" aria-hidden="true"></span>
						<span>Checked before a link goes live</span>
					</div>
					<ul class="dossier-list">
						<li>
							<span class="check-circle" aria-hidden="true">
								<svg viewBox="0 0 16 16"><path d="m3.5 8.5 3 3 6-6.5" /></svg>
							</span>
							<div>
								<strong>Story &amp; organiser reviewed</strong>
								<span>Checked by a real person in Nassau before publishing</span>
							</div>
						</li>
						<li>
							<span class="check-circle" aria-hidden="true">
								<svg viewBox="0 0 16 16"><path d="m3.5 8.5 3 3 6-6.5" /></svg>
							</span>
							<div>
								<strong>Bank details locked &amp; guarded</strong>
								<span>Hidden until chip-in · auto-pauses if details ever change</span>
							</div>
						</li>
						<li>
							<span class="check-circle gold" aria-hidden="true">
								<svg viewBox="0 0 16 16"><path d="m3.5 8.5 3 3 6-6.5" /></svg>
							</span>
							<div>
								<strong>Optional ID &amp; bank-name match</strong>
								<span>Gold Verified Host or Verified Organisation badge</span>
							</div>
						</li>
						<li>
							<span class="check-circle" aria-hidden="true">
								<svg viewBox="0 0 16 16"><path d="m3.5 8.5 3 3 6-6.5" /></svg>
							</span>
							<div>
								<strong>Donor proof → host confirmation</strong>
								<span>Total moves only after the host confirms the deposit</span>
							</div>
						</li>
					</ul>
					<div class="dossier-foot">
						<svg viewBox="0 0 16 16" aria-hidden="true">
							<rect x="3" y="7" width="10" height="7" rx="1.8" />
							<path d="M5.2 7V5.2a2.8 2.8 0 0 1 5.6 0V7" />
						</svg>
						<span>ChipIn never accesses or connects to your bank account</span>
					</div>
				</aside>
			</div>

			<div class="trust-grid">
				{#each trustPillars as item (item.tag)}
					<article class="trust-card">
						<div class="trust-card-top">
							<span class="trust-ico" aria-hidden="true">
								{#if item.icon === 'review'}
									<svg viewBox="0 0 24 24">
										<path d="M12 3 4.5 6v5.5c0 4.6 3.2 8.2 7.5 9.5 4.3-1.3 7.5-4.9 7.5-9.5V6L12 3Z"
										></path>
										<path d="m9 12 2 2 4-4"></path>
									</svg>
								{:else if item.icon === 'badge'}
									<svg viewBox="0 0 24 24">
										<circle cx="12" cy="8.5" r="4"></circle>
										<path d="M5 20a7 7 0 0 1 14 0"></path>
										<path d="m16.5 11.5 1.5 1.5 3-3"></path>
									</svg>
								{:else if item.icon === 'ledger'}
									<svg viewBox="0 0 24 24">
										<rect x="4" y="4" width="16" height="16" rx="3"></rect>
										<path d="M8 9h8M8 13h5M8 17h3"></path>
									</svg>
								{:else}
									<svg viewBox="0 0 24 24"><path d="M4 12h16M14 6l6 6-6 6"></path></svg>
								{/if}
							</span>
							<span class="trust-num tabular">{item.num}</span>
						</div>
						<p class="trust-tag-label">{item.tag}</p>
						<h3>{item.title}</h3>
						<p>{item.body}</p>
					</article>
				{/each}
			</div>

			<div class="honest-callout">
				<span class="honest-badge">The honest part</span>
				<p>
					Human review lowers risk; it cannot remove it. Always give to people and causes you can
					check, and never send money to an account shared outside the campaign page.
				</p>
				<a class="honest-link" href={resolve('trust')}>Read Trust Guide →</a>
			</div>
		</div>
	</section>

	<!-- 7. For Hosts — Clean Warm Paper Showcase ----------------------------- -->
	<section class="section shell" id="hosts" aria-labelledby="hosts-heading">
		<div class="hosts-head">
			<div>
				<p class="eyebrow">For hosts</p>
				<h2 id="hosts-heading">Everything you need to rally your people. None of the fees.</h2>
			</div>
			<a class="cta-primary" href={resolve('start')}>Start a ChipIn, free</a>
		</div>

		<div class="tools-grid">
			<article class="tool-card">
				<div class="tool-visual wa-preview" aria-hidden="true">
					<div class="wa-bubble">
						<div class="wa-top">
							<strong>Rainbow Community Centre</strong>
							<span class="wa-pct">66%</span>
						</div>
						<p class="wa-text">
							Thank you all! BSD $5,240 confirmed of $8,000.
							<span class="wa-link">chipin242.com/c/rainbow</span>
						</p>
						<div class="wa-progress"><span style="width: 66%"></span></div>
						<span class="wa-time">9:41 ✓✓</span>
					</div>
				</div>
				<div class="tool-copy">
					<h3>WhatsApp kit &amp; Status card</h3>
					<p>
						A ready message for every group chat and a Status graphic that updates automatically
						with your host-confirmed total.
					</p>
				</div>
			</article>

			<article class="tool-card">
				<div class="tool-visual cohost-preview" aria-hidden="true">
					<div class="face-stack">
						<span class="chip-face a">NG</span>
						<span class="chip-face b">AR</span>
						<span class="chip-face c">SF</span>
						<span class="chip-face plus">+2</span>
					</div>
					<span class="preview-pill">Up to 5 trusted co-hosts</span>
				</div>
				<div class="tool-copy">
					<h3>Co-hosts &amp; team pages</h3>
					<p>
						Invite up to five trusted helpers to confirm gifts and post updates, or let supporters
						launch team pages that pay straight to you.
					</p>
				</div>
			</article>

			<article class="tool-card">
				<div class="tool-visual app-preview" aria-hidden="true">
					<div class="phone-tile">
						<svg
							class="app-icon-svg"
							viewBox="0 0 512 512"
							width="56"
							height="56"
							aria-hidden="true"
						>
							<defs>
								<linearGradient id={`${appIconId}-bg`} x1="0.1" y1="0.05" x2="0.9" y2="0.95">
									<stop offset="0" stop-color="#0D9488" />
									<stop offset="0.55" stop-color="#066E68" />
									<stop offset="1" stop-color="#043F3E" />
								</linearGradient>
								<linearGradient id={`${appIconId}-coin`} x1="0.2" y1="0.15" x2="0.85" y2="0.9">
									<stop offset="0" stop-color="#FFE27A" />
									<stop offset="0.5" stop-color="#F5B700" />
									<stop offset="1" stop-color="#D98F00" />
								</linearGradient>
							</defs>
							<rect width="512" height="512" rx="124" fill={`url(#${appIconId}-bg)`} />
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
							<circle cx="362" cy="256" r="46" fill={`url(#${appIconId}-coin)`} />
						</svg>
						<span>ChipIn</span>
					</div>
					<span class="preview-pill">Add to Home Screen · Free</span>
				</div>
				<div class="tool-copy">
					<h3>On your home screen</h3>
					<p>
						Install ChipIn like an app straight from your browser — free, lightweight for mobile
						data, and no app store needed.
					</p>
				</div>
			</article>
		</div>
	</section>

	<!-- 8. Straight Answers (Two-column FAQ) --------------------------------- -->
	<section class="section band faq-band" id="faq" aria-labelledby="faq-heading">
		<div class="shell faq-layout">
			<div class="faq-intro">
				<p class="eyebrow">Questions &amp; answers</p>
				<h2 id="faq-heading">Straight answers, no fine print.</h2>
				<p>
					No hidden cuts and no guesswork. Everything you need to know about giving directly and
					running a trusted Bahamian fundraiser.
				</p>

				<div class="faq-help-card">
					<p class="faq-help-title">Still have a question?</p>
					<p class="faq-help-copy">
						Our team in Nassau replies within one business day — whether you’re starting a campaign
						or checking on a transfer.
					</p>
					<div class="faq-help-links">
						<a class="faq-contact" href={resolve('contact')}>Contact our Nassau team →</a>
						<a class="faq-secondary-link" href={resolve('trust')}>How verification works</a>
					</div>
				</div>
			</div>
			<FaqAccordion items={faqs} label="Frequently asked questions" />
		</div>
	</section>

	<!-- 9. Closing Real-Photo CTA Banner ------------------------------------- -->
	<section class="closing-wrap shell" aria-labelledby="closing-heading">
		<div class="closing-card on-dark">
			<div class="closing-photo">
				<img
					src={photoSrc('friends', 'full')}
					alt={photoAlt('friends')}
					width="1248"
					height="832"
				/>
			</div>
			<div class="closing-copy">
				<p class="eyebrow">Ready when you are</p>
				<h2 id="closing-heading">Somebody always knows somebody who can help.</h2>
				<p>
					Put your cause where your people already are — free to start, checked by a real person,
					and straight to your own Bahamian bank.
				</p>
				<div class="closing-actions">
					<a class="btn cta-gold" href={resolve('start')}>Start a ChipIn</a>

					<a class="btn cta-outline-dark" href={resolve('discover')}>Find a cause</a>
				</div>
			</div>
		</div>
	</section>
</main>

<SiteFooter />

<style>
	/* ---- 1. Orbit Hero ----------------------------------------------------- */
	.hero {
		position: relative;
		padding-block: clamp(36px, 5.5vw, 84px) clamp(32px, 4.5vw, 56px);
		background:
			radial-gradient(62% 55% at 50% 18%, rgb(227 244 242 / 75%), transparent 72%),
			radial-gradient(40% 45% at 85% 75%, rgb(251 238 205 / 65%), transparent 70%), var(--paper);
		overflow: hidden;
	}

	.hero-stage {
		display: grid;
		align-items: center;
		gap: var(--space-6);
	}

	.orbit {
		display: none;
	}

	.hero-center {
		max-width: 600px;
		margin-inline: auto;
		text-align: center;
	}

	.hero-center .eyebrow {
		margin-bottom: var(--space-3);
	}

	.hero-center h1 {
		margin-bottom: var(--space-4);
		color: var(--ink);
		font-size: clamp(2.45rem, 5.2vw, 4.35rem);
		line-height: 1.01;
		letter-spacing: -0.036em;
	}

	.in {
		position: relative;
		display: inline-block;
		color: var(--aqua);
		white-space: nowrap;
	}

	.coin {
		position: absolute;
		top: 0.08em;
		left: 0.025em;
		width: 0.25em;
		height: 0.25em;
		border-radius: 50%;
		background: var(--gold);
	}

	.hero-lead {
		max-width: 50ch;
		margin: 0 auto var(--space-5);
		color: var(--ink-60);
		font-size: clamp(0.98rem, 1.45vw, 1.18rem);
		line-height: 1.55;
	}

	.hero-lead strong {
		color: var(--ink);
		font-weight: 700;
	}

	/* Side-by-side on mobile AND desktop — never stacks awkwardly on phones */
	.hero-actions {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 10px;
		max-width: 420px;
		margin-inline: auto;
	}

	.cta-primary,
	.cta-secondary,
	.cta-gold,
	.cta-outline-dark {
		display: inline-flex;
		min-height: 48px;
		align-items: center;
		justify-content: center;
		padding: 0 14px;
		border: 1.5px solid transparent;
		border-radius: var(--radius-full);
		font-family: var(--font-body);
		font-size: 0.9rem;
		font-weight: 700;
		text-decoration: none;
		white-space: nowrap;
		transition:
			background-color var(--dur-fast) var(--ease),
			border-color var(--dur-fast) var(--ease),
			transform var(--dur-fast) var(--ease),
			box-shadow var(--dur-fast) var(--ease);
	}

	@media (min-width: 560px) {
		.hero-actions {
			display: inline-flex;
			flex-wrap: nowrap;
			justify-content: center;
			max-width: none;
			gap: var(--space-3);
		}

		.cta-primary,
		.cta-secondary,
		.cta-gold,
		.cta-outline-dark {
			min-height: 52px;
			padding: 0 28px;
			font-size: var(--text-base);
		}
	}

	.cta-primary {
		color: white;
		background: var(--aqua-deep);
	}

	.cta-primary:hover {
		background: var(--aqua-press);
		box-shadow: var(--shadow-md);
		transform: translateY(-1px);
	}

	.cta-secondary {
		border-color: var(--border-strong);
		color: var(--ink);
		background: var(--surface);
	}

	.cta-secondary:hover {
		border-color: var(--ink);
		background: var(--paper-2);
		transform: translateY(-1px);
	}

	.cta-gold {
		color: var(--ink);
		background: var(--gold);
	}

	.cta-gold:hover {
		background: var(--gold-deep);
		box-shadow: var(--shadow-md);
		transform: translateY(-1px);
	}

	.cta-outline-dark {
		border-color: rgb(251 247 238 / 38%);
		color: var(--paper);
		background: transparent;
	}

	.cta-outline-dark:hover {
		border-color: var(--paper);
		background: rgb(251 247 238 / 10%);
		transform: translateY(-1px);
	}

	.hero-checks {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: var(--space-2) var(--space-4);
		margin: var(--space-5) 0 0;
		padding: 0;
		list-style: none;
		color: var(--ink-60);
		font-size: var(--text-sm);
		font-weight: 600;
	}

	.hero-checks li {
		display: inline-flex;
		align-items: center;
		gap: 6px;
	}

	.hero-checks svg {
		width: 16px;
		height: 16px;
		fill: none;
		stroke: var(--aqua-deep);
		stroke-linecap: round;
		stroke-linejoin: round;
		stroke-width: 2.2;
	}

	/* Circular real-photo medallions */
	.medallion,
	.mobile-medallion {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 8px;
		color: var(--ink);
		text-decoration: none;
		transition: transform var(--dur-base) var(--ease);
	}

	.medallion:hover,
	.mobile-medallion:hover {
		transform: translateY(-4px);
	}

	.ring-frame {
		position: relative;
		display: block;
		width: var(--sz, 118px);
		height: var(--sz, 118px);
		padding: 6px;
		border-radius: 50%;
		background: var(--surface);
		box-shadow: var(--shadow-md);
	}

	.ring-svg {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		transform: rotate(-90deg);
	}

	.ring-track {
		fill: none;
		stroke: var(--line);
		stroke-width: 4;
	}

	.ring-fill {
		fill: none;
		stroke-linecap: round;
		stroke-width: 4.5;
	}

	.ring-fill.aqua {
		stroke: var(--aqua);
	}

	.ring-fill.gold {
		stroke: var(--gold);
	}

	.ring-frame img {
		display: block;
		width: 100%;
		height: 100%;
		border-radius: 50%;
		object-fit: cover;
	}

	.medallion-tag {
		padding: 3px 11px;
		border: 1px solid var(--line);
		border-radius: var(--radius-full);
		background: var(--surface);
		color: var(--ink);
		font-size: var(--text-xs);
		font-weight: 700;
		white-space: nowrap;
		box-shadow: var(--shadow-sm);
	}

	.medallion:hover .medallion-tag,
	.mobile-medallion:hover .medallion-tag {
		border-color: var(--aqua-deep);
		color: var(--aqua-deep);
	}

	.mobile-orbit {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: var(--space-4) var(--space-3);
		margin-top: var(--space-6);
	}

	.mobile-medallion {
		--sz: clamp(84px, 24vw, 116px);
	}

	@media (min-width: 680px) {
		.mobile-orbit {
			grid-template-columns: repeat(6, minmax(0, 1fr));
		}

		.mobile-medallion {
			--sz: 96px;
		}
	}

	@media (min-width: 1060px) {
		.hero {
			padding-block: clamp(56px, 6.5vw, 88px) clamp(44px, 5vw, 68px);
		}

		.hero-stage {
			grid-template-columns: minmax(210px, 1fr) minmax(0, 560px) minmax(210px, 1fr);
			gap: var(--space-5);
		}

		.mobile-orbit {
			display: none;
		}

		.orbit {
			display: flex;
			flex-direction: column;
			justify-content: space-between;
			gap: var(--space-5);
			min-height: 440px;
		}

		.sz-sm {
			--sz: 112px;
		}

		.sz-md {
			--sz: 132px;
		}

		.sz-lg {
			--sz: 146px;
		}

		.pos-l-0 {
			align-self: flex-end;
			margin-right: 12px;
		}

		.pos-l-1 {
			align-self: flex-start;
		}

		.pos-l-2 {
			align-self: flex-end;
			margin-right: 20px;
		}

		.pos-r-0 {
			align-self: flex-start;
			margin-left: 12px;
		}

		.pos-r-1 {
			align-self: flex-end;
		}

		.pos-r-2 {
			align-self: flex-start;
			margin-left: 20px;
		}
	}

	/* ---- 2. Sculptural Direct-Giving Pillars Showcase ---------------------- */
	.pillars-section {
		padding-block: var(--space-4) var(--space-3);
	}

	.pillars-card {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		overflow: hidden;
		border: 1px solid var(--line);
		border-radius: var(--radius-lg);
		background: var(--surface);
		box-shadow: var(--shadow-md);
	}

	.pillar {
		display: flex;
		align-items: flex-start;
		gap: var(--space-4);
		padding: var(--space-5);
		border-top: 1px solid var(--line);
	}

	.pillar:first-child {
		border-top: 0;
	}

	.pillar-icon {
		display: grid;
		width: 44px;
		height: 44px;
		flex: none;
		place-items: center;
		border-radius: 13px;
	}

	.pillar-icon.gold {
		background: var(--gold-tint);
		color: #8a5a00;
	}

	.pillar-icon.aqua {
		background: var(--aqua-tint);
		color: var(--aqua-deep);
	}

	.pillar-icon svg {
		width: 22px;
		height: 22px;
		fill: none;
		stroke: currentColor;
		stroke-linecap: round;
		stroke-linejoin: round;
		stroke-width: 2;
	}

	.pillar-text {
		display: grid;
		gap: 3px;
	}

	.pillar-stat {
		margin: 0;
		color: var(--aqua-deep);
		font-size: 11px;
		font-weight: 800;
		letter-spacing: 0.09em;
		text-transform: uppercase;
	}

	.pillar-text h2 {
		margin: 0;
		color: var(--ink);
		font-family: var(--font-display);
		font-size: var(--text-md);
		line-height: 1.2;
	}

	.pillar-text p:last-child {
		margin: 2px 0 0;
		color: var(--ink-60);
		font-size: var(--text-xs);
		line-height: 1.48;
	}

	@media (min-width: 640px) {
		.pillars-card {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}

		.pillar {
			border-top: 1px solid var(--line);
			border-left: 1px solid var(--line);
		}

		.pillar:nth-child(odd) {
			border-left: 0;
		}

		.pillar:nth-child(1),
		.pillar:nth-child(2) {
			border-top: 0;
		}
	}

	@media (min-width: 1020px) {
		.pillars-card {
			grid-template-columns: repeat(4, minmax(0, 1fr));
		}

		.pillar {
			flex-direction: column;
			gap: var(--space-3);
			padding: var(--space-6) var(--space-5);
			border-top: 0;
			border-left: 1px solid var(--line);
		}

		.pillar:first-child {
			border-left: 0;
		}
	}

	/* ---- 3. Discover Fundraisers & Asymmetric Spotlight -------------------- */
	.discover-head {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-end;
		justify-content: space-between;
		gap: var(--space-4);
		margin-bottom: var(--space-5);
	}

	.discover-head h2 {
		max-width: 24ch;
		margin-bottom: 0;
		font-size: var(--text-2xl);
	}

	.see-all {
		display: inline-flex;
		min-height: var(--control-md);
		align-items: center;
		color: var(--aqua-deep);
		font-size: var(--text-sm);
		font-weight: 700;
		text-decoration: none;
	}

	.see-all:hover {
		text-decoration: underline;
	}

	.filter-bar {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
		margin-bottom: var(--space-5);
	}

	.filter-pill {
		display: inline-flex;
		min-height: 40px;
		align-items: center;
		padding: 0 18px;
		border: 1px solid var(--border);
		border-radius: var(--radius-full);
		background: var(--surface);
		color: var(--ink);
		font-size: var(--text-sm);
		font-weight: 600;
		cursor: pointer;
		transition:
			background-color var(--dur-fast) var(--ease),
			border-color var(--dur-fast) var(--ease),
			color var(--dur-fast) var(--ease);
	}

	.filter-pill:hover {
		border-color: var(--ink-60);
		background: var(--paper-2);
	}

	.filter-pill.active {
		border-color: var(--ink);
		background: var(--ink);
		color: var(--paper);
	}

	.spotlight-layout {
		display: grid;
		gap: var(--space-4);
	}

	.spotlight-grid {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-4);
	}

	.spotlight-card {
		position: relative;
		display: flex;
		flex-direction: column;
		overflow: hidden;
		border: 1px solid var(--line);
		border-radius: var(--radius-lg);
		background: var(--surface);
		transition:
			transform var(--dur-fast) var(--ease),
			box-shadow var(--dur-fast) var(--ease),
			border-color var(--dur-fast) var(--ease);
	}

	.spotlight-card:hover {
		border-color: var(--aqua);
		box-shadow: var(--shadow-md);
		transform: translateY(-3px);
	}

	.spotlight-media {
		position: relative;
		aspect-ratio: 4 / 3;
		background: var(--paper-2);
		overflow: hidden;
	}

	.spotlight-media img {
		width: 100%;
		height: 100%;
		object-fit: cover;
		object-position: center 58%;
		transition: transform var(--dur-slow) var(--ease);
	}

	.spotlight-card:hover .spotlight-media img {
		transform: scale(1.025);
	}

	.spotlight-media :global(.chip) {
		position: absolute;
		top: var(--space-3);
		left: var(--space-3);
		border: 1px solid rgb(255 255 255 / 65%);
		box-shadow: 0 1px 4px rgb(12 27 26 / 14%);
	}

	.featured-pill {
		position: absolute;
		top: var(--space-3);
		right: var(--space-3);
		padding: 4px 12px;
		border-radius: var(--radius-full);
		background: var(--gold);
		color: var(--ink);
		font-size: var(--text-xs);
		font-weight: 700;
		box-shadow: 0 1px 4px rgb(12 27 26 / 14%);
	}

	.spotlight-body {
		display: flex;
		flex: 1;
		flex-direction: column;
		padding: var(--space-6);
	}

	.spot-location {
		margin: 0 0 var(--space-2);
		color: var(--aqua-deep);
		font-size: var(--text-xs);
		font-weight: 700;
		letter-spacing: 0.06em;
		text-transform: uppercase;
	}

	.spotlight-body h3 {
		margin: 0 0 var(--space-3);
		font-size: clamp(1.35rem, 2.2vw, 1.7rem);
		line-height: 1.18;
	}

	.spotlight-body h3 a {
		color: inherit;
		text-decoration: none;
	}

	.spotlight-body h3 a::after {
		position: absolute;
		content: '';
		inset: 0;
	}

	.spotlight-card:hover h3 a {
		color: var(--aqua-deep);
	}

	.spot-story {
		margin: 0 0 var(--space-5);
		color: var(--ink-60);
		font-size: var(--text-sm);
		line-height: 1.6;
		display: -webkit-box;
		-webkit-line-clamp: 4;
		line-clamp: 4;
		-webkit-box-orient: vertical;
		overflow: hidden;
	}

	.spot-host {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		margin: 0 0 var(--space-4);
		color: var(--ink-60);
		font-size: var(--text-sm);
	}

	.spot-host strong {
		color: var(--ink);
		font-weight: 600;
	}

	.spot-recent {
		display: inline-flex;
		align-items: center;
		gap: var(--space-2);
		margin: 0 0 var(--space-5);
		padding: 8px 12px;
		border-radius: var(--radius-md);
		background: var(--gold-tint);
		color: var(--ink);
		font-size: var(--text-xs);
		line-height: 1.4;
	}

	.spot-coin {
		flex-shrink: 0;
		width: 10px;
		height: 10px;
		border-radius: 50%;
		background: var(--gold);
		box-shadow: 0 0 0 2px rgb(12 27 26 / 14%);
	}

	.spot-progress {
		margin-top: auto;
	}

	.spot-figures {
		display: flex;
		justify-content: space-between;
		gap: var(--space-3);
		margin-top: var(--space-2);
		color: var(--ink-60);
		font-size: var(--text-sm);
	}

	.spot-figures strong {
		color: var(--ink);
		font-size: var(--text-base);
	}

	.spot-pct {
		color: var(--aqua-deep);
		font-weight: 700;
	}

	.spot-meta {
		margin: var(--space-2) 0 0;
		color: var(--ink-60);
		font-size: var(--text-xs);
		font-weight: 600;
	}

	@media (min-width: 720px) {
		.spotlight-grid {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}

	@media (min-width: 1060px) {
		.spotlight-layout {
			grid-template-columns: minmax(0, 0.94fr) minmax(0, 1.3fr);
			align-items: stretch;
		}

		.spotlight-media {
			flex: 1 1 auto;
			min-height: 360px;
			aspect-ratio: auto;
		}

		.spotlight-body {
			flex: 0 0 auto;
		}
	}

	.empty-note {
		color: var(--ink-60);
	}

	.empty-box {
		padding: var(--space-6);
		border: 1px solid var(--line);
		border-radius: var(--radius-lg);
		background: var(--surface);
	}

	/* ---- 4. How It Works, Direct Money Flow & Actual Bank Logos ------------ */
	.how-band {
		padding-block: var(--space-8);
	}

	.steps-showcase {
		display: grid;
		gap: var(--space-5);
		margin-top: var(--space-6);
	}

	.steps-list {
		display: grid;
		gap: var(--space-3);
		align-content: start;
	}

	.step-card {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		gap: var(--space-4);
		align-items: start;
		padding: var(--space-5);
		border: 1.5px solid var(--line);
		border-radius: var(--radius-lg);
		background: var(--surface);
		color: var(--ink);
		text-align: left;
		cursor: pointer;
		transition:
			border-color var(--dur-fast) var(--ease),
			box-shadow var(--dur-fast) var(--ease);
	}

	.step-card:hover {
		border-color: var(--border-strong);
	}

	.step-card.active {
		border-color: var(--aqua-deep);
		box-shadow: var(--shadow-md);
	}

	.step-num {
		display: grid;
		width: 36px;
		height: 36px;
		place-items: center;
		border-radius: 50%;
		background: var(--paper-2);
		color: var(--ink);
		font-family: var(--font-display);
		font-size: var(--text-sm);
		font-weight: 700;
	}

	.step-card.active .step-num {
		background: var(--aqua-deep);
		color: white;
	}

	.step-copy {
		display: grid;
		gap: 6px;
	}

	.step-copy strong {
		font-family: var(--font-display);
		font-size: var(--text-lg);
		line-height: 1.2;
	}

	.step-copy span {
		color: var(--ink-60);
		font-size: var(--text-sm);
		line-height: 1.55;
	}

	.step-stage {
		display: flex;
		flex-direction: column;
		overflow: hidden;
		border: 1px solid var(--line);
		border-radius: var(--radius-lg);
		background: var(--surface);
		box-shadow: var(--shadow-md);
	}

	.stage-photo {
		position: relative;
		flex: 1;
		min-height: 260px;
		aspect-ratio: 3 / 2;
		background: var(--paper-2);
		overflow: hidden;
	}

	.stage-photo img {
		width: 100%;
		height: 100%;
		object-fit: cover;
	}

	.stage-badge {
		position: absolute;
		top: var(--space-4);
		left: var(--space-4);
		padding: 6px 14px;
		border-radius: var(--radius-full);
		background: rgb(12 27 26 / 84%);
		color: var(--paper);
		font-size: var(--text-xs);
		font-weight: 700;
	}

	.stage-caption {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3);
		padding: var(--space-4) var(--space-5);
		border-top: 1px solid var(--line);
		background: var(--surface);
	}

	.stage-caption-text {
		display: grid;
		gap: 2px;
	}

	.stage-caption-text strong {
		color: var(--ink);
		font-family: var(--font-display);
		font-size: var(--text-base);
	}

	.stage-caption-text span {
		color: var(--ink-60);
		font-size: var(--text-xs);
	}

	@media (min-width: 960px) {
		.steps-showcase {
			grid-template-columns: minmax(0, 0.95fr) minmax(0, 1.15fr);
			align-items: stretch;
		}
	}

	/* Direct Money Flow Subsection */
	.flow-subsection {
		margin-top: var(--space-8);
		padding-top: var(--space-7);
		border-top: 1px solid var(--line);
	}

	.flow-head {
		max-width: 60ch;
		margin: 0 auto var(--space-6);
		text-align: center;
	}

	.flow-head h3 {
		margin: 0 0 var(--space-2);
		font-size: var(--text-xl);
	}

	.flow-head p:last-child {
		margin: 0;
		color: var(--ink-60);
		font-size: var(--text-sm);
		line-height: 1.55;
	}

	/* Direct Local Bank Transfers — Zero Bank Access + 3-Step Flow + Bank Strip */
	.banks-showcase {
		margin-top: var(--space-8);
		padding-top: var(--space-7);
		border-top: 1px solid var(--line);
	}

	/* ---- 5. Real-photo Cause Category Cards -------------------------------- */
	.cause-grid {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-4);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	@media (min-width: 640px) {
		.cause-grid {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}

	@media (min-width: 1000px) {
		.cause-grid {
			grid-template-columns: repeat(3, minmax(0, 1fr));
		}
	}

	.cause-card {
		display: flex;
		height: 100%;
		flex-direction: column;
		overflow: hidden;
		border: 1px solid var(--line);
		border-radius: var(--radius-lg);
		background: var(--surface);
		color: var(--ink);
		text-decoration: none;
		transition:
			transform var(--dur-fast) var(--ease),
			border-color var(--dur-fast) var(--ease),
			box-shadow var(--dur-fast) var(--ease);
	}

	.cause-card:hover {
		border-color: var(--aqua);
		box-shadow: var(--shadow-md);
		transform: translateY(-3px);
	}

	.cause-media {
		aspect-ratio: 16 / 10;
		background: var(--paper-2);
		overflow: hidden;
	}

	.cause-media img {
		width: 100%;
		height: 100%;
		object-fit: cover;
		transition: transform var(--dur-slow) var(--ease);
	}

	.cause-card:hover .cause-media img {
		transform: scale(1.03);
	}

	.cause-body {
		display: flex;
		flex: 1;
		flex-direction: column;
		gap: var(--space-2);
		padding: var(--space-5);
	}

	.cause-body h3 {
		margin: 0;
		font-size: var(--text-lg);
	}

	.cause-body p {
		margin: 0;
		color: var(--ink-60);
		font-size: var(--text-sm);
		line-height: 1.5;
	}

	.cause-link {
		margin-top: auto;
		padding-top: var(--space-2);
		color: var(--aqua-deep);
		font-size: var(--text-sm);
		font-weight: 700;
	}

	/* ---- 6. The ChipIn Trust Standard (Deep Ink Editorial Sanctuary) ------- */
	.trust-sanctuary {
		padding-block: clamp(56px, 8vw, 96px);
		scroll-margin-top: 84px;
		background:
			radial-gradient(60% 45% at 80% 0%, rgb(5 163 155 / 18%), transparent 65%),
			radial-gradient(50% 40% at 10% 100%, rgb(242 176 30 / 8%), transparent 65%), var(--ink);
	}

	.trust-shell {
		display: grid;
		gap: clamp(28px, 4vw, 44px);
	}

	.trust-hero {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: clamp(24px, 4vw, 48px);
		align-items: center;
	}

	.trust-intro {
		display: grid;
		gap: var(--space-4);
		justify-items: start;
	}

	.trust-eyebrow-pill {
		display: inline-flex;
		align-items: center;
		gap: 8px;
		padding: 6px 14px;
		border: 1px solid rgb(20 190 178 / 35%);
		border-radius: var(--radius-full);
		background: rgb(20 190 178 / 12%);
		color: var(--aqua-bright);
		font-size: 0.72rem;
		font-weight: 800;
		letter-spacing: 0.08em;
		text-transform: uppercase;
	}

	.trust-eyebrow-pill svg {
		width: 15px;
		height: 15px;
		flex: none;
		fill: none;
		stroke: var(--gold);
		stroke-width: 1.9;
		stroke-linecap: round;
		stroke-linejoin: round;
	}

	.trust-intro h2 {
		margin: 0;
		max-width: 18ch;
		color: var(--paper);
		font-size: clamp(1.95rem, 3.8vw, 2.85rem);
		line-height: 1.08;
		letter-spacing: -0.025em;
	}

	.trust-sub {
		margin: 0;
		max-width: 52ch;
		color: var(--on-ink-soft);
		font-size: var(--text-base);
		line-height: 1.62;
	}

	.trust-metrics {
		display: grid;
		width: 100%;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: var(--space-3);
		margin: 4px 0 0;
		padding: var(--space-4) 0;
		border-top: 1px solid rgb(251 247 238 / 12%);
		border-bottom: 1px solid rgb(251 247 238 / 12%);
	}

	.trust-metrics div {
		display: flex;
		flex-direction: column-reverse;
		gap: 3px;
	}

	.trust-metrics dd {
		margin: 0;
		color: var(--paper);
		font-family: var(--font-display);
		font-size: clamp(1.3rem, 2.2vw, 1.65rem);
		font-weight: 800;
		line-height: 1.1;
	}

	.trust-metrics dt {
		color: var(--on-ink-soft);
		font-size: 0.74rem;
		line-height: 1.35;
	}

	.trust-actions {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 12px 20px;
	}

	.trust-sanctuary a.trust-cta-primary {
		display: inline-flex;
		min-height: 46px;
		align-items: center;
		justify-content: center;
		padding: 0 22px;
		border-radius: var(--radius-full);
		background: var(--gold);
		color: var(--ink);
		font-size: var(--text-sm);
		font-weight: 800;
		text-decoration: none;
		transition:
			background-color var(--dur-fast) var(--ease),
			transform var(--dur-fast) var(--ease);
	}

	.trust-sanctuary a.trust-cta-primary:hover {
		background: #f8be3a;
		color: var(--ink);
		transform: translateY(-1px);
	}

	.trust-sanctuary a.trust-cta-ghost {
		color: var(--on-ink-soft);
		font-size: var(--text-sm);
		font-weight: 700;
		text-decoration: none;
	}

	.trust-sanctuary a.trust-cta-ghost:hover {
		color: var(--paper);
		text-decoration: underline;
	}

	/* Right-side Verification Dossier Card */
	.trust-dossier {
		display: grid;
		gap: var(--space-4);
		padding: clamp(20px, 3vw, 28px);
		border: 1px solid rgb(20 190 178 / 28%);
		border-radius: var(--radius-lg);
		background: linear-gradient(180deg, rgb(251 247 238 / 8%) 0%, rgb(251 247 238 / 3%) 100%);
		box-shadow: 0 18px 40px rgb(0 0 0 / 28%);
	}

	.dossier-head {
		display: flex;
		align-items: center;
		gap: 10px;
		padding-bottom: 12px;
		border-bottom: 1px solid rgb(251 247 238 / 10%);
		color: var(--aqua-bright);
		font-size: var(--text-xs);
		font-weight: 800;
		letter-spacing: 0.06em;
		text-transform: uppercase;
	}

	.dossier-dot {
		width: 8px;
		height: 8px;
		border-radius: 50%;
		background: var(--aqua-bright);
		box-shadow: 0 0 0 4px rgb(20 190 178 / 22%);
	}

	.dossier-list {
		display: grid;
		gap: 14px;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.dossier-list li {
		display: flex;
		align-items: flex-start;
		gap: 12px;
	}

	.check-circle {
		display: inline-grid;
		width: 24px;
		height: 24px;
		flex: none;
		margin-top: 1px;
		place-items: center;
		border-radius: 50%;
		background: rgb(20 190 178 / 18%);
		color: var(--aqua-bright);
	}

	.check-circle.gold {
		background: rgb(242 176 30 / 20%);
		color: var(--gold);
	}

	.check-circle svg {
		width: 13px;
		height: 13px;
		fill: none;
		stroke: currentColor;
		stroke-width: 2.3;
		stroke-linecap: round;
		stroke-linejoin: round;
	}

	.dossier-list li div {
		display: grid;
		gap: 2px;
	}

	.dossier-list strong {
		color: var(--paper);
		font-size: var(--text-sm);
		font-weight: 700;
		line-height: 1.3;
	}

	.dossier-list span {
		color: var(--on-ink-soft);
		font-size: 0.78rem;
		line-height: 1.45;
	}

	.dossier-foot {
		display: flex;
		align-items: center;
		gap: 8px;
		padding: 10px 14px;
		border: 1px solid rgb(251 247 238 / 12%);
		border-radius: var(--radius-md);
		background: rgb(12 27 26 / 65%);
		color: var(--paper);
		font-size: 0.76rem;
		font-weight: 600;
	}

	.dossier-foot svg {
		width: 14px;
		height: 14px;
		flex: none;
		fill: none;
		stroke: var(--gold);
		stroke-width: 1.8;
		stroke-linecap: round;
		stroke-linejoin: round;
	}

	/* 4-Column Pillar Rail */
	.trust-grid {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-3);
	}

	.trust-card {
		display: grid;
		align-content: start;
		gap: 8px;
		padding: 22px 22px 24px;
		border: 1px solid rgb(251 247 238 / 11%);
		border-top: 2px solid rgb(20 190 178 / 38%);
		border-radius: var(--radius-md);
		background: rgb(251 247 238 / 4%);
		transition:
			border-color var(--dur-fast) var(--ease),
			background-color var(--dur-fast) var(--ease),
			transform var(--dur-fast) var(--ease);
	}

	.trust-card:hover {
		border-color: rgb(20 190 178 / 48%);
		background: rgb(251 247 238 / 7%);
		transform: translateY(-2px);
	}

	.trust-card-top {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3);
		margin-bottom: 6px;
	}

	.trust-ico {
		display: grid;
		width: 40px;
		height: 40px;
		place-items: center;
		border-radius: 12px;
		background: rgb(20 190 178 / 14%);
		color: var(--aqua-bright);
	}

	.trust-ico svg {
		width: 20px;
		height: 20px;
		fill: none;
		stroke: currentColor;
		stroke-linecap: round;
		stroke-linejoin: round;
		stroke-width: 1.9;
	}

	.trust-num {
		color: rgb(251 247 238 / 36%);
		font-family: var(--font-display);
		font-size: var(--text-sm);
		font-weight: 800;
		letter-spacing: 0.04em;
	}

	.trust-tag-label {
		margin: 0;
		color: var(--gold);
		font-size: 0.7rem;
		font-weight: 800;
		letter-spacing: 0.06em;
		text-transform: uppercase;
	}

	.trust-card h3 {
		margin: 0;
		color: var(--paper);
		font-size: var(--text-md);
		line-height: 1.25;
	}

	.trust-card p:last-child {
		margin: 0;
		color: var(--on-ink-soft);
		font-size: var(--text-sm);
		line-height: 1.55;
	}

	/* Honest Boundary Strip */
	.honest-callout {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3) var(--space-4);
		padding: 18px 22px;
		border: 1px solid rgb(242 176 30 / 32%);
		border-left: 4px solid var(--gold);
		border-radius: var(--radius-md);
		background: rgb(242 176 30 / 8%);
	}

	.honest-badge {
		padding: 4px 11px;
		border-radius: var(--radius-full);
		background: var(--gold);
		color: var(--ink);
		font-size: 11px;
		font-weight: 800;
		letter-spacing: 0.05em;
		text-transform: uppercase;
		white-space: nowrap;
	}

	.honest-callout p {
		flex: 1 1 340px;
		margin: 0;
		color: var(--paper);
		font-size: var(--text-sm);
		line-height: 1.55;
	}

	.trust-sanctuary a.honest-link {
		display: inline-flex;
		min-height: 38px;
		flex: none;
		align-items: center;
		padding: 0 15px;
		border: 1px solid rgb(242 176 30 / 45%);
		border-radius: var(--radius-full);
		color: var(--gold);
		font-size: var(--text-xs);
		font-weight: 800;
		text-decoration: none;
		white-space: nowrap;
		transition: background-color var(--dur-fast) var(--ease);
	}

	.trust-sanctuary a.honest-link:hover {
		background: rgb(242 176 30 / 14%);
		color: var(--gold);
	}

	@media (min-width: 680px) {
		.trust-grid {
			grid-template-columns: repeat(2, minmax(0, 1fr));
			gap: var(--space-4);
		}
	}

	@media (min-width: 960px) {
		.trust-hero {
			grid-template-columns: minmax(0, 1.18fr) minmax(0, 0.82fr);
		}

		.trust-grid {
			grid-template-columns: repeat(4, minmax(0, 1fr));
		}
	}

	/* ---- 7. For Hosts — Clean Warm Paper Showcase -------------------------- */
	.hosts-head {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-end;
		justify-content: space-between;
		gap: var(--space-4);
		margin-bottom: var(--space-6);
	}

	.hosts-head h2 {
		max-width: 24ch;
		margin: 0;
		font-size: var(--text-2xl);
	}

	.tools-grid {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-5);
	}

	@media (min-width: 820px) {
		.tools-grid {
			grid-template-columns: repeat(3, minmax(0, 1fr));
		}
	}

	.tool-card {
		display: flex;
		flex-direction: column;
		gap: var(--space-4);
		padding: var(--space-5);
		border: 1px solid var(--line);
		border-radius: var(--radius-lg);
		background: var(--surface);
		box-shadow: var(--shadow-sm);
		transition:
			transform 160ms ease,
			box-shadow 160ms ease,
			border-color 160ms ease;
	}

	.tool-card:hover {
		transform: translateY(-2px);
		border-color: rgb(5 163 155 / 32%);
		box-shadow: var(--shadow-md);
	}

	.tool-visual {
		display: flex;
		min-height: 196px;
		align-items: center;
		justify-content: center;
		padding: var(--space-4);
		border: 1px solid rgb(12 27 26 / 6%);
		border-radius: var(--radius-md);
		background: linear-gradient(160deg, var(--paper) 0%, var(--paper-2) 100%);
	}

	.wa-preview {
		padding: 12px 14px;
	}

	.wa-bubble {
		display: grid;
		gap: 5px;
		width: 100%;
		padding: 11px 13px;
		border: 1px solid rgb(14 118 110 / 12%);
		border-radius: 14px 14px 14px 4px;
		background: #ffffff;
		color: var(--ink);
		box-shadow: 0 6px 18px -10px rgb(12 27 26 / 22%);
	}

	.wa-top {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
	}

	.wa-top strong {
		font-family: var(--font-display);
		font-size: 12.5px;
		font-weight: 700;
		color: var(--ink);
	}

	.wa-pct {
		padding: 2px 7px;
		border-radius: var(--radius-full);
		background: #e4f1e9;
		color: var(--aqua-deep);
		font-size: 10.5px;
		font-weight: 800;
		font-variant-numeric: tabular-nums;
	}

	.wa-text {
		margin: 0;
		color: var(--ink-60);
		font-size: 11.5px;
		line-height: 1.4;
	}

	.wa-link {
		display: block;
		margin-top: 2px;
		color: var(--aqua-deep);
		font-weight: 600;
	}

	.wa-progress {
		height: 5px;
		border-radius: var(--radius-full);
		background: var(--line);
		overflow: hidden;
	}

	.wa-progress span {
		display: block;
		height: 100%;
		border-radius: inherit;
		background: linear-gradient(90deg, var(--aqua-deep), var(--aqua));
	}

	.wa-time {
		color: #5b726d;
		font-size: 10px;
		font-weight: 600;
		text-align: right;
	}

	.cohost-preview,
	.app-preview {
		flex-direction: column;
		gap: 12px;
	}

	.face-stack {
		display: flex;
		align-items: center;
		justify-content: center;
	}

	.chip-face {
		display: grid;
		width: 50px;
		height: 50px;
		margin-left: -10px;
		place-items: center;
		border: 3px solid var(--surface);
		border-radius: 50%;
		font-family: var(--font-display);
		font-size: var(--text-sm);
		font-weight: 700;
		box-shadow: 0 6px 14px -8px rgb(12 27 26 / 28%);
	}

	.chip-face:first-child {
		margin-left: 0;
	}

	.chip-face.a {
		background: var(--aqua-deep);
		color: #fff;
	}

	.chip-face.b {
		background: var(--gold);
		color: var(--ink);
	}

	.chip-face.c {
		background: var(--ink);
		color: var(--paper);
	}

	.chip-face.plus {
		background: var(--surface);
		color: var(--aqua-deep);
		border-color: var(--surface);
		box-shadow:
			0 0 0 1px var(--line),
			0 6px 14px -8px rgb(12 27 26 / 22%);
	}

	.phone-tile {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 7px;
	}

	.phone-tile .app-icon-svg {
		display: block;
		width: 56px;
		height: 56px;
		border-radius: 14px;
		box-shadow: 0 10px 22px -10px rgb(4 63 62 / 48%);
	}

	.phone-tile span {
		color: var(--ink);
		font-family: var(--font-display);
		font-size: var(--text-xs);
		font-weight: 700;
	}

	.preview-pill {
		padding: 4px 10px;
		border: 1px solid var(--line);
		border-radius: var(--radius-full);
		background: var(--surface);
		color: var(--ink-60);
		font-size: 11px;
		font-weight: 600;
		white-space: nowrap;
	}

	.tool-copy {
		display: grid;
		gap: 6px;
	}

	.tool-card h3 {
		margin: 0;
		color: var(--ink);
		font-size: var(--text-lg);
		letter-spacing: -0.015em;
	}

	.tool-card p {
		margin: 0;
		color: var(--ink-60);
		font-size: var(--text-sm);
		line-height: 1.55;
	}

	/* ---- 8. Two-Column FAQ ------------------------------------------------- */
	.faq-band {
		padding-block: var(--space-8);
		background: var(--paper);
		scroll-margin-top: 84px;
	}

	.faq-layout {
		display: grid;
		gap: var(--space-6);
		align-items: start;
	}

	.faq-intro h2 {
		margin-bottom: var(--space-3);
		font-size: var(--text-2xl);
	}

	.faq-intro > p {
		max-width: 38ch;
		margin-bottom: var(--space-5);
		color: var(--ink-60);
	}

	.faq-help-card {
		display: grid;
		gap: 10px;
		padding: 20px 22px;
		border: 1px solid var(--line);
		border-radius: var(--radius-md);
		background: var(--surface);
		box-shadow: var(--shadow-sm);
	}

	.faq-help-title {
		margin: 0;
		color: var(--ink);
		font-family: var(--font-display);
		font-size: var(--text-md);
		font-weight: 800;
	}

	.faq-help-copy {
		margin: 0;
		color: var(--ink-60);
		font-size: var(--text-sm);
		line-height: 1.55;
	}

	.faq-help-links {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 10px 18px;
		margin-top: 4px;
	}

	.faq-contact {
		display: inline-flex;
		min-height: 40px;
		align-items: center;
		padding: 0 16px;
		border-radius: var(--radius-full);
		background: var(--ink);
		color: var(--paper);
		font-size: var(--text-xs);
		font-weight: 700;
		text-decoration: none;
		transition: background-color var(--dur-fast) var(--ease);
	}

	.faq-contact:hover {
		background: var(--aqua-deep);
	}

	.faq-secondary-link {
		color: var(--aqua-deep);
		font-size: var(--text-xs);
		font-weight: 700;
		text-decoration: none;
	}

	.faq-secondary-link:hover {
		text-decoration: underline;
	}

	@media (min-width: 920px) {
		.faq-layout {
			grid-template-columns: minmax(0, 0.78fr) minmax(0, 1.22fr);
			gap: var(--space-8);
		}

		.faq-intro {
			position: sticky;
			top: 92px;
		}
	}

	/* ---- 9. Closing Real-Photo CTA Banner ---------------------------------- */
	.closing-wrap {
		padding-block: var(--space-8) var(--space-9);
	}

	.closing-card {
		display: grid;
		overflow: hidden;
		border-radius: var(--radius-lg);
		background: var(--ink);
		color: var(--paper);
		box-shadow: var(--shadow-lg);
	}

	.closing-photo {
		aspect-ratio: 16 / 10;
		background: var(--paper-2);
		overflow: hidden;
	}

	.closing-photo img {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
		object-position: center 58%;
	}

	.closing-copy {
		display: flex;
		flex-direction: column;
		justify-content: center;
		padding: clamp(28px, 5vw, 56px);
	}

	.closing-copy .eyebrow {
		color: var(--aqua-bright);
	}

	.closing-copy h2 {
		max-width: 18ch;
		margin-bottom: var(--space-3);
		color: var(--paper);
		font-size: var(--text-2xl);
	}

	.closing-copy p {
		max-width: 44ch;
		margin-bottom: var(--space-6);
		color: var(--on-ink-soft);
		font-size: var(--text-base);
		line-height: 1.55;
	}

	.closing-actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-3);
	}

	@media (min-width: 860px) {
		.closing-card {
			grid-template-columns: minmax(0, 1fr) minmax(0, 1.05fr);
		}

		.closing-photo {
			aspect-ratio: auto;
			min-height: 360px;
		}
	}
</style>
