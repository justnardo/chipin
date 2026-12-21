<script lang="ts">
	import { deadlineLabel, endOfDayInNassau, nassauDay } from '#lib/deadline.ts';
	import ShareButtons from '#lib/components/ShareButtons.svelte';
	import { browser } from '$app/env';
	import { beforeNavigate, goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import Avatar from '#lib/components/Avatar.svelte';
	import HostSignIn from '#lib/components/HostSignIn.svelte';
	import BankMark from '#lib/components/BankMark.svelte';
	import BankPicker from '#lib/components/BankPicker.svelte';
	import CampaignFlyerButton from '#lib/components/CampaignFlyerButton.svelte';
	import CelebrationBurst from '#lib/components/CelebrationBurst.svelte';
	import DatePicker from '#lib/components/DatePicker.svelte';
	import Field from '#lib/components/Field.svelte';
	import SiteFooter from '#lib/components/SiteFooter.svelte';
	import SiteHeader from '#lib/components/SiteHeader.svelte';
	import ProgressCoinBar from '#lib/components/ProgressCoinBar.svelte';
	import StatusChip from '#lib/components/StatusChip.svelte';
	import { markFirstCampaignLaunch } from '#lib/celebration.ts';
	import { getBank } from '#lib/prototype/banks.ts';
	import {
		CAMPAIGN_ISLANDS,
		dollarsToGoalCents,
		formatGoal,
		listSessionCampaigns,
		type CampaignCategory,
		type CampaignIsland,
		type ReceivingAccount
	} from '#lib/prototype/campaigns.ts';
	import { photoAlt, photoSrc, type PrototypePhotoId } from '#lib/prototype/photos.ts';
	import { CATEGORIES, type CategoryInfo } from '#lib/categories.ts';
	import CategoryIcon from '#lib/components/CategoryIcon.svelte';
	import { prepareCoverImage, type PreparedCover } from '#lib/cover.ts';
	import {
		ATTESTATION_FALLBACK,
		createCampaign,
		dataMode,
		hostUser,
		loadAttestation,
		type Attestation
	} from '#lib/data/index.ts';

	const live = dataMode === 'live';

	/**
	 * Live mode needs a signed-in host before anything else: the campaign is
	 * created under their account and its receiving accounts are theirs.
	 * 'unknown' until the session check finishes, so the form never flashes.
	 */
	let signedIn = $state<'unknown' | 'yes' | 'no'>(live ? 'unknown' : 'yes');

	$effect(() => {
		if (!browser || !live) return;

		hostUser()
			.then((user) => (signedIn = user ? 'yes' : 'no'))
			.catch(() => (signedIn = 'no'));
		loadAttestation()
			.then((a) => (attestation = a))
			.catch(() => {});
	});

	/**
	 * The host confirms the cause is real before submitting. The database keeps
	 * the exact wording they ticked and refuses a submission without it.
	 */
	let attestation = $state<Attestation>(ATTESTATION_FALLBACK);
	let attested = $state(false);

	/**
	 * Step 1: pick what you are raising for, shown as sunlit Bahamian category cards.
	 * Each kind brings its own examples, story prompts, and suggested goal.
	 * Campaign cover photos are always uploaded by the host in Step 2.
	 */
	/**
	 * The six most common causes get a sunlit photo card; every other category is
	 * a compact icon tile underneath, so the full list is one tap away without
	 * burying the popular ones.
	 */
	const FEATURED_PHOTOS: Partial<
		Record<CampaignCategory, { photo: PrototypePhotoId; photoPos: string }>
	> = {
		Medical: { photo: 'care', photoPos: 'center 35%' },
		Funeral: { photo: 'memorial', photoPos: 'center 58%' },
		Emergency: { photo: 'food', photoPos: 'center 42%' },
		Community: { photo: 'table', photoPos: 'center 60%' },
		Education: { photo: 'reading', photoPos: 'center 48%' },
		Business: { photo: 'produce', photoPos: 'center 58%' }
	};
	type Cause = CategoryInfo & { photo?: PrototypePhotoId; photoPos?: string };
	const causes: Cause[] = CATEGORIES.map((c) => ({ ...c, ...FEATURED_PHOTOS[c.id] }));
	const featuredCauses = causes.filter((c) => c.photo);
	const moreCauses = causes.filter((c) => !c.photo);

	const GOAL_PRESETS = ['1500', '3000', '5000', '10000'] as const;

	type Step = 'type' | 'basics' | 'story' | 'banking' | 'preview' | 'done';
	const FLOW: Array<{ step: Step; label: string; hint: string }> = [
		{ step: 'basics', label: 'Basics', hint: 'Title & island' },
		{ step: 'story', label: 'Story', hint: 'Photo & goal' },
		{ step: 'banking', label: 'Bank details', hint: 'Where funds go' },
		{ step: 'preview', label: 'Review', hint: 'Check details' },
		{ step: 'done', label: 'Share', hint: 'Go live' }
	];

	const ISLAND_LOCATIONS: Record<
		CampaignIsland,
		{ placeholder: string; towns: readonly string[] }
	> = {
		np: {
			placeholder: 'e.g. Nassau, New Providence',
			towns: ['Nassau', 'Carmichael', 'Cable Beach', 'Eastern Road']
		},
		gb: {
			placeholder: 'e.g. Freeport, Grand Bahama',
			towns: ['Freeport', 'Lucaya', 'Eight Mile Rock', 'West End']
		},
		abaco: {
			placeholder: 'e.g. Marsh Harbour, Abaco',
			towns: ['Marsh Harbour', 'Treasure Cay', 'Hope Town', 'Murphy Town']
		},
		eleuthera: {
			placeholder: 'e.g. Governor’s Harbour, Eleuthera',
			towns: ['Governor’s Harbour', 'Rock Sound', 'Harbour Island', 'Spanish Wells']
		},
		exuma: {
			placeholder: 'e.g. George Town, Exuma',
			towns: ['George Town', 'Rolleville', 'Staniel Cay']
		},
		other: {
			placeholder: 'e.g. Andros, Long Island, or Cat Island',
			towns: ['Andros', 'Long Island', 'Bimini', 'Cat Island', 'Inagua']
		}
	};

	let step = $state<Step>('type');
	const stepIndex = $derived(FLOW.findIndex((f) => f.step === step));
	const currentFlow = $derived(FLOW[stepIndex] ?? FLOW[0]);
	const progressPercent = $derived(
		stepIndex < 0 ? 0 : Math.round(((stepIndex + 1) / FLOW.length) * 100)
	);
	let title = $state('');
	let hostName = $state('');
	let location = $state('');
	let category = $state<CampaignCategory>('Community');
	const cause = $derived(causes.find((c) => c.id === category) ?? causes[0]);

	function pickCause(id: CampaignCategory) {
		const before = cause;
		category = id;
		const next = causes.find((c) => c.id === id) ?? causes[0];
		// Only swap the suggested goal if the host has not customized it.
		if (goalInput === before.goal || goalInput === '5000') goalInput = next.goal;
		error = '';
		step = 'basics';
		if (browser) window.scrollTo({ top: 0, behavior: 'smooth' });
	}

	function jumpToStep(target: Step) {
		const targetIdx = FLOW.findIndex((f) => f.step === target);
		if (targetIdx >= 0 && targetIdx < stepIndex && step !== 'done') {
			error = '';
			step = target;
			if (browser) window.scrollTo({ top: 0, behavior: 'smooth' });
		}
	}

	let island = $state<CampaignIsland>('np');
	const islandMeta = $derived(ISLAND_LOCATIONS[island]);
	const fallbackLocation = $derived(
		island === 'other' ? 'The Bahamas' : `${CAMPAIGN_ISLANDS[island]}, The Bahamas`
	);
	const effectiveLocation = $derived(location.trim() || fallbackLocation);

	function onIslandChange(nextIsland: CampaignIsland) {
		const prev = island;
		island = nextIsland;
		if (prev === nextIsland) return;
		// Clear any previous island's town/name so switching islands never leaves stale text (e.g. Nassau on Grand Bahama).
		const trimmed = location.trim();
		if (!trimmed) return;
		const prevMeta = ISLAND_LOCATIONS[prev];
		const prevName = CAMPAIGN_ISLANDS[prev].toLowerCase();
		const lower = trimmed.toLowerCase();
		const matchesPrev =
			lower.includes(prevName) ||
			prevMeta.towns.some(
				(t) => lower === t.toLowerCase() || lower.startsWith(`${t.toLowerCase()},`)
			);
		if (matchesPrev) {
			location = '';
		}
	}

	function pickTown(town: string) {
		location = island === 'other' ? `${town}, The Bahamas` : `${town}, ${CAMPAIGN_ISLANDS[island]}`;
	}
	let story = $state('');
	let goalInput = $state('5000');
	let goalInputEl = $state<HTMLInputElement | null>(null);
	/** Optional last day to give, YYYY-MM-DD on the Nassau calendar. */
	let endDate = $state('');
	const minEnd = nassauDay(1);
	const maxEnd = nassauDay(365);
	const endDatePresets = [
		{ label: 'In 2 weeks', value: nassauDay(14) },
		{ label: 'In 30 days', value: nassauDay(30) },
		{ label: 'In 60 days', value: nassauDay(60) }
	];
	const previewDeadline = $derived(endDate ? deadlineLabel(endOfDayInNassau(endDate)) : '');

	function focusCustomGoal() {
		goalInputEl?.focus();
		goalInputEl?.select();
	}

	/** Required host-uploaded cover photo (never pulled from site presets). */
	let uploadedCover = $state<PreparedCover | null>(null);
	let coverProcessing = $state(false);
	let coverError = $state('');
	let dragOver = $state(false);
	let coverInputEl = $state<HTMLInputElement | null>(null);

	async function handleCoverFile(file: File | null) {
		if (!file) return;
		coverError = '';
		error = '';
		coverProcessing = true;
		try {
			uploadedCover = await prepareCoverImage(file);
		} catch (err) {
			coverError =
				err instanceof Error
					? err.message
					: 'Could not use that image. Try a JPG, PNG, or WebP photo.';
		} finally {
			coverProcessing = false;
			if (coverInputEl) coverInputEl.value = '';
		}
	}

	function onCoverChange(event: Event) {
		const input = event.currentTarget as HTMLInputElement;
		void handleCoverFile(input.files?.[0] ?? null);
	}

	function onCoverDrop(event: DragEvent) {
		event.preventDefault();
		dragOver = false;
		const file = event.dataTransfer?.files?.[0] ?? null;
		void handleCoverFile(file);
	}

	function removeCover() {
		uploadedCover = null;
		coverError = '';
		if (coverInputEl) coverInputEl.value = '';
	}

	/** Optional additional photos (up to 5) shown in the swipeable campaign gallery. */
	const MAX_EXTRA_PHOTOS = 5;
	type ExtraPhotoItem = PreparedCover & { id: string };
	let extraPhotoSeq = 0;
	let extraPhotos = $state<ExtraPhotoItem[]>([]);
	let extraProcessing = $state(false);
	let extraError = $state('');
	let extraInputEl = $state<HTMLInputElement | null>(null);

	async function handleExtraFiles(files: FileList | null) {
		if (!files || files.length === 0) return;
		extraError = '';
		const remaining = MAX_EXTRA_PHOTOS - extraPhotos.length;
		if (remaining <= 0) {
			extraError = `You can add up to ${MAX_EXTRA_PHOTOS} extra photos.`;
			if (extraInputEl) extraInputEl.value = '';
			return;
		}
		const batch = Array.from(files).slice(0, remaining);
		extraProcessing = true;
		try {
			const seen = extraPhotos.map((p) => p.dataUrl);
			const prepared: ExtraPhotoItem[] = [];
			for (const file of batch) {
				const item = await prepareCoverImage(file);
				if (seen.includes(item.dataUrl)) continue;
				seen.push(item.dataUrl);
				prepared.push({ ...item, id: `extra-${++extraPhotoSeq}` });
			}
			extraPhotos = [...extraPhotos, ...prepared].slice(0, MAX_EXTRA_PHOTOS);
			if (files.length > remaining) {
				extraError = `Added ${batch.length}. You can include up to ${MAX_EXTRA_PHOTOS} extra photos.`;
			}
		} catch (err) {
			extraError =
				err instanceof Error
					? err.message
					: 'One of those images could not be used. Try JPG, PNG, or WebP.';
		} finally {
			extraProcessing = false;
			if (extraInputEl) extraInputEl.value = '';
		}
	}

	function onExtraChange(event: Event) {
		const input = event.currentTarget as HTMLInputElement;
		void handleExtraFiles(input.files);
	}

	function removeExtraPhoto(index: number) {
		extraPhotos = extraPhotos.filter((_, i) => i !== index);
		extraError = '';
	}

	let error = $state('');
	let publishing = $state(false);
	let celebrationBurst = $state(0);
	let published = $state<{
		slug: string;
		title: string;
		reviewPending: boolean;
		goalCents: number;
		accountCount: number;
		isFirst: boolean;
	} | null>(null);

	let accounts = $state<ReceivingAccount[]>([]);
	let receivingBankId = $state('');
	let accountName = $state('');
	let accountNumber = $state('');
	let branch = $state('');
	let handle = $state('');

	const receivingBank = $derived(getBank(receivingBankId));
	const isWallet = $derived(receivingBank?.kind === 'wallet');
	const formEmpty = $derived(
		!receivingBankId &&
			!accountName.trim() &&
			!accountNumber.trim() &&
			!handle.trim() &&
			!branch.trim()
	);

	function readAccountForm(): ReceivingAccount | string {
		if (!receivingBankId) {
			return 'Choose the bank or wallet this account is held at.';
		}
		if (accountName.trim().length < 2) {
			return 'Add the account name exactly as your bank shows it.';
		}
		if (isWallet) {
			if (handle.trim().length < 4) {
				return 'Add the wallet handle or number donors should send to.';
			}
		} else if (accountNumber.replace(/\D/g, '').length < 6) {
			return 'Add the account number donors should send to.';
		}
		return {
			bankId: receivingBankId,
			accountName: accountName.trim(),
			accountNumber: isWallet ? '' : accountNumber.trim(),
			branch: branch.trim(),
			handle: isWallet ? handle.trim() : ''
		};
	}

	function clearAccountForm() {
		receivingBankId = '';
		accountName = '';
		accountNumber = '';
		branch = '';
		handle = '';
	}

	function addAccount() {
		const result = readAccountForm();
		if (typeof result === 'string') {
			error = result;
			return;
		}
		error = '';
		accounts = [...accounts, result];
		clearAccountForm();
	}

	function removeAccount(index: number) {
		accounts = accounts.filter((_, i) => i !== index);
	}

	const dirty = $derived(
		step !== 'type' &&
			step !== 'done' &&
			Boolean(title.trim() || story.trim() || uploadedCover || accounts.length > 0 || !formEmpty)
	);
	let leaveDialog = $state<HTMLDialogElement | null>(null);
	let pendingLeave = $state<string | null>(null);
	let allowLeave = false;

	beforeNavigate((navigation) => {
		if (navigation.shallow && navigation.type === 'goto') return;
		if (allowLeave || !dirty) return;
		if (navigation.type === 'leave') {
			navigation.cancel();
			return;
		}
		if (!navigation.to) return;
		navigation.cancel();
		const url = navigation.to.url;
		pendingLeave = url.pathname + url.search + url.hash;
		leaveDialog?.showModal();
	});

	function keepEditing() {
		pendingLeave = null;
		leaveDialog?.close();
	}

	async function discard() {
		allowLeave = true;
		leaveDialog?.close();
		const target = pendingLeave ?? resolve('/');
		pendingLeave = null;
		await goto(target);
	}

	const goalCents = $derived(dollarsToGoalCents(goalInput));
	const isPresetGoal = $derived(
		goalCents !== null && GOAL_PRESETS.some((p) => Number(p) * 100 === goalCents)
	);
	const publishedHref = $derived(published ? resolve('/c/[slug]', { slug: published.slug }) : '');
	const storyLen = $derived(story.trim().length);

	function goStory(event: Event) {
		event.preventDefault();
		if (title.trim().length < 8) {
			error = 'Give your campaign a clear title (at least a short sentence).';
			return;
		}
		if (hostName.trim().length < 2) {
			error = 'Add the host or organiser name.';
			return;
		}
		error = '';
		step = 'story';
		if (browser) window.scrollTo({ top: 0, behavior: 'smooth' });
	}

	function goPreview(event: Event) {
		event.preventDefault();
		if (story.trim().length < 40) {
			error = 'Tell a bit more of the story so people know why to chip in.';
			return;
		}
		if (goalCents === null) {
			error = 'Set a goal of at least BSD $100.';
			return;
		}
		if (endDate && (endDate < minEnd || endDate > maxEnd)) {
			error = 'Pick an end date from tomorrow up to a year from now, or leave it blank.';
			return;
		}
		if (coverProcessing) {
			error = 'Please wait a moment while your cover photo finishes preparing.';
			return;
		}
		if (!uploadedCover) {
			coverError = 'A cover photo is required.';
			error = 'Upload a cover photo for your fundraiser to continue.';
			return;
		}
		error = '';
		coverError = '';
		step = 'banking';
		if (browser) window.scrollTo({ top: 0, behavior: 'smooth' });
	}

	function goPreview2(event: Event) {
		event.preventDefault();
		if (!formEmpty) {
			const result = readAccountForm();
			if (typeof result === 'string') {
				error = result;
				return;
			}
			accounts = [...accounts, result];
			clearAccountForm();
		}
		if (accounts.length === 0) {
			error = 'Add at least one account or wallet donors can send to.';
			return;
		}
		error = '';
		step = 'preview';
		if (browser) window.scrollTo({ top: 0, behavior: 'smooth' });
	}

	async function publish() {
		if (goalCents === null || publishing) return;
		if (!uploadedCover) {
			error = 'Upload a cover photo for your fundraiser before publishing.';
			return;
		}
		if (live && !attested) {
			error = 'Tick the confirmation box before you submit.';
			return;
		}
		publishing = true;
		error = '';
		const existingCount = !live && browser ? listSessionCampaigns().length : 0;
		const result = await createCampaign({
			title: title.trim(),
			hostDisplayName: hostName.trim(),
			location: effectiveLocation,
			island,
			category,
			story: story.trim(),
			goalCents,
			coverImage: uploadedCover.dataUrl,
			coverImageWide: uploadedCover.dataUrl,
			coverBlob: uploadedCover.blob,
			coverAlt: `${title.trim()} cover photo`,
			galleryImages: extraPhotos.map((p) => p.dataUrl),
			galleryBlobs: extraPhotos.map((p) => p.blob),
			attestationVersion: attestation.version,
			endDate: endDate || undefined,
			accounts
		});
		publishing = false;
		if (result.error) {
			error = result.error;
			return;
		}
		const isFirst = browser ? markFirstCampaignLaunch(existingCount) : false;
		published = {
			slug: result.slug,
			title: title.trim(),
			reviewPending: result.reviewPending,
			goalCents,
			accountCount: accounts.length,
			isFirst
		};
		celebrationBurst += 1;
		step = 'done';
		if (browser) window.scrollTo({ top: 0, behavior: 'smooth' });
	}
</script>

<svelte:head>
	<title>Start a ChipIn | Direct Bahamian Fundraising</title>
	<meta
		name="description"
		content="Start a free ChipIn fundraiser in five minutes. Supporters send money straight from their Bahamian bank to yours — 0% platform fees."
	/>
	<link rel="canonical" href="https://www.chipin242.com/start" />
</svelte:head>

{#if !live}
	<div class="prototype-banner">
		<strong>Prototype preview</strong>
		<span>Draft pages stay in this browser — no review queue or real transfers yet.</span>
	</div>
{/if}

<SiteHeader showStartAction={false} />

<main class="start-page" class:picking={step === 'type'}>
	{#if step === 'type'}
		<!-- Step 1: GoFundMe-inspired Real-Photo Cause Picker Hero -->
		<section class="picker-hero">
			<div class="shell picker-head">
				<p class="eyebrow">Start a ChipIn · Free forever</p>
				<h1>What are you raising money for?</h1>
				<p class="lede">
					Pick the cause that fits best. Supporters send directly from their Bahamian bank to yours,
					and ChipIn keeps your story and progress honest.
				</p>
				<ul class="picker-checks">
					<li>
						<svg viewBox="0 0 16 16" aria-hidden="true"><path d="m3.5 8.5 3 3 6-6.5"></path></svg>
						0% platform fee
					</li>
					<li>
						<svg viewBox="0 0 16 16" aria-hidden="true"><path d="m3.5 8.5 3 3 6-6.5"></path></svg>
						Takes ~5 minutes
					</li>
					<li>
						<svg viewBox="0 0 16 16" aria-hidden="true"><path d="m3.5 8.5 3 3 6-6.5"></path></svg>
						Straight to your bank
					</li>
				</ul>

				<ol class="process-strip" aria-label="How starting a ChipIn works">
					{#each FLOW as item, i (item.step)}
						<li>
							<span class="proc-num tabular" aria-hidden="true">{i + 1}</span>
							<span class="proc-text">
								<strong>{item.label}</strong>
								<span>{item.hint}</span>
							</span>
						</li>
					{/each}
				</ol>
			</div>
		</section>

		<section class="shell picker-body">
			{#if signedIn === 'unknown'}
				<p class="status-note" role="status">Checking your sign-in…</p>
			{:else if signedIn === 'no'}
				<HostSignIn onsignedin={() => (signedIn = 'yes')} />
			{:else}
				<ul class="cause-grid">
					{#each featuredCauses as item, i (item.id)}
						<li style:--i={i}>
							<button
								type="button"
								class="cause-card"
								class:chosen={item.id === category && title.trim() !== ''}
								onclick={() => pickCause(item.id)}
							>
								<span class="cause-photo">
									<img
										src={photoSrc(item.photo ?? 'table', 'square')}
										alt={photoAlt(item.photo ?? 'table')}
										width="832"
										height="832"
										style:object-position={item.photoPos}
									/>
								</span>
								<span class="cause-info">
									<strong>{item.label}</strong>
									<span class="cause-examples">{item.examples}</span>
									<span class="cause-go">
										Start this fundraiser
										<svg viewBox="0 0 20 20" aria-hidden="true">
											<path d="M4.5 10h11M11 5.5 15.5 10 11 14.5"></path>
										</svg>
									</span>
								</span>
							</button>
						</li>
					{/each}
				</ul>

				<div class="more-causes">
					<div class="more-head">
						<h2>More ways to raise</h2>
						<p>Every category goes straight to your bank, with 0% platform fee.</p>
					</div>
					<ul class="more-grid">
						{#each moreCauses as item (item.id)}
							<li>
								<button
									type="button"
									class="more-tile"
									class:chosen={item.id === category && title.trim() !== ''}
									onclick={() => pickCause(item.id)}
								>
									<span class="more-icon tone-{item.tone}">
										<CategoryIcon category={item.id} size={22} />
									</span>
									<span class="more-text">
										<strong>{item.label}</strong>
										<span>{item.examples}</span>
									</span>
								</button>
							</li>
						{/each}
					</ul>
				</div>

				<div class="reassurance-bar">
					<span class="coin-dot" aria-hidden="true"></span>
					<p>
						<strong>Every dollar reaches you directly.</strong> ChipIn never holds or pools funds, so
						there are no platform fees and no waiting to withdraw.
					</p>
				</div>
			{/if}
		</section>
	{:else}
		<!-- Steps 2-6: Clean Guided Wizard + Sticky Live Preview -->
		<div class="shell wizard-shell">
			<div class="wizard-top">
				<div class="flow-head">
					<button
						type="button"
						class="cause-chip"
						onclick={() => (step = 'type')}
						disabled={step === 'done'}
					>
						{#if cause.photo}
							<img
								class="mini-photo"
								src={photoSrc(cause.photo, 'square')}
								alt=""
								width="36"
								height="36"
								style:object-position={cause.photoPos}
							/>
						{:else}
							<span class="mini-photo mini-icon tone-{cause.tone}">
								<CategoryIcon category={cause.id} size={20} />
							</span>
						{/if}
						<span>{cause.label}</span>
						{#if step !== 'done'}<span class="change">Change</span>{/if}
					</button>
					<div class="step-meta">
						<p class="step-count tabular">
							Step {stepIndex + 1} of {FLOW.length}
							<span class="step-current-name">· {currentFlow.label}</span>
						</p>
						<span class="progress-pct tabular">{progressPercent}%</span>
					</div>
				</div>

				<div
					class="progress-bar"
					role="progressbar"
					aria-label="Campaign setup completion"
					aria-valuemin={0}
					aria-valuemax={100}
					aria-valuenow={progressPercent}
				>
					<span class="progress-fill" style:width={`${progressPercent}%`}></span>
				</div>

				<ol class="stepper" aria-label="Campaign setup progress">
					{#each FLOW as item, i (item.step)}
						{@const isDone = i < stepIndex}
						{@const isCurrent = i === stepIndex}
						<li
							class:done={isDone}
							class:current={isCurrent}
							aria-current={isCurrent ? 'step' : undefined}
						>
							{#if isDone && step !== 'done'}
								<button
									type="button"
									class="step-btn"
									aria-label="Go back to step {i + 1}: {item.label}"
									onclick={() => jumpToStep(item.step)}
								>
									<span class="step-dot" aria-hidden="true">
										<svg viewBox="0 0 16 16"><path d="m3.5 8.5 3 3 6-6.5"></path></svg>
									</span>
									<span class="step-text">
										<span class="step-label">{item.label}</span>
										<span class="step-hint">{item.hint}</span>
									</span>
								</button>
							{:else}
								<div class="step-node">
									<span class="step-dot tabular" aria-hidden="true">
										{#if isDone}
											<svg viewBox="0 0 16 16"><path d="m3.5 8.5 3 3 6-6.5"></path></svg>
										{:else}
											{i + 1}
										{/if}
									</span>
									<span class="step-text">
										<span class="step-label">{item.label}</span>
										<span class="step-hint">{item.hint}</span>
									</span>
								</div>
							{/if}
						</li>
					{/each}
				</ol>
			</div>

			{#if signedIn === 'unknown'}
				<p class="status-note" role="status">Checking your sign-in…</p>
			{:else if signedIn === 'no'}
				<HostSignIn onsignedin={() => (signedIn = 'yes')} />
			{:else}
				<div class="layout">
					{#if step === 'basics'}
						<form class="wizard-card" onsubmit={goStory}>
							<div class="card-head">
								<p class="eyebrow">Step 1 · Basics</p>
								<h1>Who is this fundraiser for?</h1>
								<p class="step-lede">
									Use a clear, specific title that friends and family recognise immediately when
									shared on WhatsApp.
								</p>
							</div>

							<Field label="Campaign title">
								<input type="text" bind:value={title} placeholder={cause.titleIdea} required />
							</Field>
							{#if !title.trim()}
								<button type="button" class="idea-pill" onclick={() => (title = cause.titleIdea)}>
									<span class="idea-tag">Example</span>
									<span>“{cause.titleIdea}”</span>
								</button>
							{/if}

							<Field label="Host or organiser name">
								<input
									type="text"
									bind:value={hostName}
									placeholder="Your name, church, school, or group"
									required
								/>
							</Field>

							<div class="field-pair">
								<Field label="Island" hint="Helps neighbours filter by island.">
									<select
										value={island}
										onchange={(e) => onIslandChange(e.currentTarget.value as CampaignIsland)}
									>
										{#each Object.entries(CAMPAIGN_ISLANDS) as [id, name] (id)}
											<option value={id}>{name}</option>
										{/each}
									</select>
								</Field>
								<Field
									label="Town or neighbourhood (optional)"
									hint="Leave blank to show your island name."
								>
									<input type="text" bind:value={location} placeholder={islandMeta.placeholder} />
								</Field>
							</div>

							<div class="town-chips" role="group" aria-label="Common areas on this island">
								<span class="town-label">Quick fill:</span>
								{#each islandMeta.towns as town (town)}
									<button
										type="button"
										class="town-chip"
										class:active={location.toLowerCase().startsWith(town.toLowerCase())}
										onclick={() => pickTown(town)}
									>
										{town}
									</button>
								{/each}
							</div>

							{#if error}
								<p class="error" role="alert">{error}</p>
							{/if}
							<div class="row-actions">
								<button type="button" class="btn-secondary" onclick={() => (step = 'type')}
									>Back</button
								>

								<button type="submit" class="btn-primary">Continue to story</button>
							</div>
						</form>
					{:else if step === 'story'}
						<form class="wizard-card" onsubmit={goPreview}>
							<div class="card-head">
								<p class="eyebrow">Step 2 · Story &amp; goal</p>
								<h1>Tell your story</h1>
								<p class="step-lede">Plain, honest details help people give with confidence.</p>
							</div>

							<div class="prompts">
								<p class="prompts-title">A strong story answers:</p>
								<ul>
									{#each cause.prompts as prompt (prompt)}
										<li>{prompt}</li>
									{/each}
								</ul>
							</div>

							<Field label="Why are you raising money?">
								<textarea
									bind:value={story}
									rows="6"
									placeholder="Share what happened, what the money is for, and how people can help."
									required></textarea>
								<small class="story-meter" class:ready={storyLen >= 40}>
									{#if storyLen >= 40}
										✓ Good length ({storyLen} characters)
									{:else}
										{storyLen} / 40 characters minimum — add a couple of sentences
									{/if}
								</small>
							</Field>

							<div class="goal-block">
								<div class="field-pair">
									<div class="field">
										<label for="goal-amount-input">Fundraising goal</label>
										<div class="goal-input-wrap">
											<span class="currency-prefix" aria-hidden="true">BSD $</span>
											<input
												bind:this={goalInputEl}
												id="goal-amount-input"
												type="text"
												inputmode="decimal"
												class="tabular"
												bind:value={goalInput}
												placeholder="Enter any amount"
												aria-describedby="goal-amount-hint"
												required
											/>
										</div>
										<small id="goal-amount-hint">
											Prefilled estimate — type any amount from BSD $100 up, or pick below.
										</small>
									</div>
									<div class="field">
										<label for="end-date-picker">Last day to give (optional)</label>
										<DatePicker
											id="end-date-picker"
											bind:value={endDate}
											min={minEnd}
											max={maxEnd}
											placeholder="No end date"
											clearable
											align="right"
											ariaLabel="Last day to give"
											presets={endDatePresets}
										/>
										<small>Midnight, Nassau time.</small>
									</div>
								</div>
								<div class="goal-chips-row">
									<span class="goal-chips-label">Quick amounts:</span>
									<div class="goal-chips" role="group" aria-label="Quick goal amounts">
										{#each GOAL_PRESETS as preset (preset)}
											<button
												type="button"
												class="goal-chip tabular"
												class:active={goalCents === Number(preset) * 100}
												aria-pressed={goalCents === Number(preset) * 100}
												onclick={() => (goalInput = preset)}
												>BSD ${Number(preset).toLocaleString('en-US')}</button
											>
										{/each}
										<button
											type="button"
											class="goal-chip custom-chip"
											class:active={!isPresetGoal && goalInput.trim() !== ''}
											aria-pressed={!isPresetGoal && goalInput.trim() !== ''}
											onclick={focusCustomGoal}
										>
											Custom amount
										</button>
									</div>
								</div>
							</div>

							<fieldset class="cover-fieldset">
								<legend>
									Upload your campaign photo <span class="req-pill">Required</span>
								</legend>
								<p class="cover-hint">
									Use your own real photo — no stock images. Location metadata is removed
									automatically before saving.
								</p>

								<input
									bind:this={coverInputEl}
									id="cover-upload-input"
									class="sr-input"
									type="file"
									accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
									onchange={onCoverChange}
								/>

								{#if uploadedCover}
									<div class="uploaded-box">
										<div class="uploaded-frame">
											<img
												src={uploadedCover.dataUrl}
												alt="Uploaded campaign cover preview"
												width={uploadedCover.width}
												height={uploadedCover.height}
											/>
											<span class="uploaded-badge">
												<svg viewBox="0 0 16 16" aria-hidden="true"
													><path d="m3.5 8.5 3 3 6-6.5"></path></svg
												>
												Photo ready
											</span>
										</div>
										<div class="uploaded-bar">
											<span class="uploaded-name">{uploadedCover.fileName}</span>
											<div class="uploaded-actions">
												<button
													type="button"
													class="cover-action"
													onclick={() => coverInputEl?.click()}
													disabled={coverProcessing}
												>
													Replace photo
												</button>
												<button
													type="button"
													class="cover-action danger"
													onclick={removeCover}
													disabled={coverProcessing}
												>
													Remove
												</button>
											</div>
										</div>
									</div>
								{:else}
									<label
										for="cover-upload-input"
										class="upload-dropzone"
										class:drag-over={dragOver}
										class:has-error={Boolean(coverError)}
										ondragover={(e) => {
											e.preventDefault();
											dragOver = true;
										}}
										ondragleave={() => (dragOver = false)}
										ondrop={onCoverDrop}
									>
										<span class="upload-icon" aria-hidden="true">
											<svg viewBox="0 0 24 24">
												<path d="M4 16.5V18a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-1.5"></path>
												<path d="M12 15V4m0 0-4 4m4-4 4 4"></path>
											</svg>
										</span>
										<strong class="upload-title">
											{coverProcessing
												? 'Preparing your photo…'
												: 'Choose a photo from your device'}
										</strong>
										<span class="upload-sub">
											Drag and drop or tap to browse · JPG, PNG, or WebP up to 15 MB
										</span>
									</label>
								{/if}

								{#if coverError}
									<p class="cover-error" role="alert">{coverError}</p>
								{/if}
							</fieldset>

							<fieldset class="cover-fieldset extra-fieldset">
								<legend>
									More photos <span class="optional-tag">Optional · up to {MAX_EXTRA_PHOTOS}</span>
								</legend>
								<p class="field-hint">
									Add extra photos so supporters can swipe through your story. Only have one feature
									photo? That’s completely fine — you can skip this.
								</p>

								<input
									bind:this={extraInputEl}
									id="extra-photos-input"
									class="sr-input"
									type="file"
									multiple
									accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
									onchange={onExtraChange}
								/>

								<div class="extra-grid">
									{#each extraPhotos as photo, i (photo.id)}
										<div class="extra-thumb">
											<img
												src={photo.dataUrl}
												alt={`Additional campaign photo ${i + 1}`}
												width={photo.width}
												height={photo.height}
											/>
											<button
												type="button"
												class="extra-remove"
												aria-label={`Remove extra photo ${i + 1}`}
												onclick={() => removeExtraPhoto(i)}
											>
												×
											</button>
										</div>
									{/each}

									{#if extraPhotos.length < MAX_EXTRA_PHOTOS}
										<button
											type="button"
											class="extra-add"
											disabled={extraProcessing}
											onclick={() => extraInputEl?.click()}
										>
											<svg viewBox="0 0 24 24" aria-hidden="true">
												<path d="M12 5v14M5 12h14" />
											</svg>
											<span>
												{extraProcessing
													? 'Preparing…'
													: extraPhotos.length === 0
														? 'Add extra photos'
														: 'Add more'}
											</span>
										</button>
									{/if}
								</div>

								{#if extraError}
									<p class="cover-error" role="alert">{extraError}</p>
								{/if}
							</fieldset>

							{#if error}
								<p class="error" role="alert">{error}</p>
							{/if}
							<div class="row-actions">
								<button type="button" class="btn-secondary" onclick={() => (step = 'basics')}
									>Back</button
								>

								<button type="submit" class="btn-primary">Continue to bank details</button>
							</div>
						</form>
					{:else if step === 'banking'}
						<!--
							novalidate: once the host has saved an account the form is legitimately empty —
							readAccountForm() does the real validation with clearer messages.
						-->
						<form class="wizard-card" novalidate onsubmit={goPreview2}>
							<div class="card-head">
								<p class="eyebrow">Step 3 · Direct local bank transfers</p>
								<h1>Where should supporters send money?</h1>
								<p class="step-lede">
									Add every Bahamian account you can receive on — when a supporter banks where you
									do, their transfer often arrives the same day instead of waiting for cross-bank
									ACH.
								</p>
							</div>

							<div class="privacy-note">
								<svg viewBox="0 0 24 24" aria-hidden="true">
									<rect x="5" y="11" width="14" height="10" rx="2.5"></rect>
									<path d="M8 11V7.5a4 4 0 0 1 8 0V11"></path>
								</svg>
								<span>
									<strong>ChipIn never accesses your bank account:</strong> details appear only inside
									the transfer flow (never on your public page). Donors send in their own bank app, upload
									proof, and you confirm once funds land.
								</span>
							</div>

							{#if accounts.length > 0}
								<ul class="account-list" aria-label="Accounts donors can send to">
									{#each accounts as account, index (index)}
										{@const bank = getBank(account.bankId)}
										<li>
											{#if bank}
												<BankMark {bank} size="sm" />
											{/if}
											<div class="account-text">
												<strong>{bank?.name ?? account.bankId}</strong>
												<span
													>{account.accountName} · {account.handle || account.accountNumber}</span
												>
											</div>
											<button type="button" class="remove" onclick={() => removeAccount(index)}>
												Remove
											</button>
										</li>
									{/each}
								</ul>
							{/if}

							<fieldset class="bank-fieldset">
								<legend id="receiving-bank-label">Select your bank</legend>
								<BankPicker
									bind:value={receivingBankId}
									variant="list"
									labelledBy="receiving-bank-label"
								/>
							</fieldset>

							<Field label="Account name">
								<input
									type="text"
									bind:value={accountName}
									placeholder="Exactly as your bank shows it"
									required
								/>
							</Field>

							{#if isWallet}
								<Field label="Wallet handle or number">
									<input
										type="text"
										bind:value={handle}
										placeholder="What donors send to"
										required
									/>
								</Field>
							{:else}
								<div class="field-pair">
									<Field label="Account number">
										<input
											type="text"
											inputmode="numeric"
											bind:value={accountNumber}
											placeholder="e.g. 0000 1234 5678"
											required
										/>
									</Field>
									<Field label="Branch (optional)">
										<input type="text" bind:value={branch} placeholder="e.g. Palmdale or Bay St." />
									</Field>
								</div>
							{/if}

							<button type="button" class="add-account" onclick={addAccount}>
								+ Save this account &amp; add another
							</button>

							{#if !live}
								<p class="gate-warning">
									<strong>Prototype only.</strong> Use fictional details. This prototype stores campaigns
									locally in your browser with no server storage.
								</p>
							{/if}

							{#if error}
								<p class="error" role="alert">{error}</p>
							{/if}
							<div class="row-actions">
								<button type="button" class="btn-secondary" onclick={() => (step = 'story')}
									>Back</button
								>

								<button type="submit" class="btn-primary">Review campaign</button>
							</div>
						</form>
					{:else if step === 'preview'}
						<section class="wizard-card">
							<div class="card-head">
								<p class="eyebrow">Step 4 · Final check</p>
								<h1>Ready to publish?</h1>
								{#if live}
									<p class="step-lede">
										Submit your fundraiser for review. A real person at ChipIn checks every story
										and bank account before it goes live, usually within a day.
									</p>
								{:else}
									<p class="step-lede">
										Check your summary below and publish a prototype campaign page in this browser.
									</p>
								{/if}
							</div>

							<dl class="summary-list">
								<div>
									<dt>Cause</dt>
									<dd>{cause.label}</dd>
								</div>

								<div>
									<dt>Location</dt>
									<dd>{effectiveLocation} · {CAMPAIGN_ISLANDS[island]}</dd>
								</div>
								<div>
									<dt>Goal</dt>
									<dd class="tabular">
										{goalCents ? formatGoal(goalCents) : 'BSD $0'}{previewDeadline
											? ` · ${previewDeadline}`
											: ''}
									</dd>
								</div>
								<div>
									<dt>Receiving accounts</dt>
									<dd>
										{accounts.length}
										{accounts.length === 1 ? 'account' : 'accounts'} ({accounts
											.map((a) => getBank(a.bankId)?.shortName ?? a.bankId)
											.join(', ')})
									</dd>
								</div>
								<div>
									<dt>Cover photo</dt>
									<dd class="summary-photo">
										{#if uploadedCover}
											<img src={uploadedCover.dataUrl} alt="" width="40" height="25" />
											<span>Uploaded ✓</span>
										{:else}
											<span class="summary-missing">Missing</span>
										{/if}
									</dd>
								</div>
							</dl>

							{#if live}
								<label class="attest">
									<input type="checkbox" bind:checked={attested} />
									<span>{attestation.text}</span>
								</label>
							{/if}
							{#if error}
								<p class="error" role="alert">{error}</p>
							{/if}
							<div class="row-actions">
								<button type="button" class="btn-secondary" onclick={() => (step = 'banking')}
									>Edit details</button
								>

								<button
									type="button"
									class="btn-primary"
									onclick={publish}
									disabled={publishing || !uploadedCover || (live && !attested)}
								>
									{#if live}
										{publishing ? 'Submitting…' : 'Submit for review'}
									{:else}
										{publishing ? 'Publishing…' : 'Publish campaign page'}
									{/if}
								</button>
							</div>
						</section>
					{:else if published?.reviewPending}
						<CelebrationBurst active={step === 'done'} burst={celebrationBurst} variant="launch" />
						<section class="wizard-card done-card celebrate-card">
							<div class="celebrate-hero">
								<button
									type="button"
									class="celebrate-medallion"
									aria-label="Replay celebration confetti"
									onclick={() => (celebrationBurst += 1)}
								>
									<span class="sparkle s1" aria-hidden="true">✦</span>
									<span class="sparkle s2" aria-hidden="true">✦</span>
									<span class="sparkle s3" aria-hidden="true">✧</span>
									<svg viewBox="0 0 24 24" aria-hidden="true">
										<path d="M12 3l2.2 4.6 5.1.7-3.7 3.5.9 5-4.5-2.4-4.5 2.4.9-5-3.7-3.5 5.1-.7Z"
										></path>
									</svg>
								</button>
								<div class="celebrate-badges">
									{#if published.isFirst}
										<span class="milestone-pill">★ First campaign milestone</span>
									{/if}
									<StatusChip label="Submitted for review" tone="pending" />
								</div>
								<h1>
									{published.isFirst
										? 'Congratulations — your first ChipIn is on its way!'
										: 'Congratulations — your campaign is submitted!'}
								</h1>
								<p class="step-lede">
									We check every campaign and its receiving bank details before anything goes
									public. You’ll be able to share your link on WhatsApp as soon as it’s approved.
								</p>
							</div>

							<div class="launch-stats" aria-label="Campaign launch summary">
								<div class="launch-stat">
									<span class="stat-k">Goal</span>
									<strong class="tabular">{formatGoal(published.goalCents)}</strong>
								</div>
								<div class="launch-stat">
									<span class="stat-k">Platform fee</span>
									<strong>0% fee</strong>
								</div>
								<div class="launch-stat">
									<span class="stat-k">Payout</span>
									<strong>
										{published.accountCount} local {published.accountCount === 1
											? 'account'
											: 'accounts'}
									</strong>
								</div>
							</div>

							<div class="done-actions">
								<a class="btn-primary" href={resolve('host')}>Go to your campaigns</a>

								<button type="button" class="replay-btn" onclick={() => (celebrationBurst += 1)}
									>✦ Celebrate again</button
								>
							</div>
						</section>
					{:else if published}
						<CelebrationBurst active={step === 'done'} burst={celebrationBurst} variant="launch" />
						<section class="wizard-card done-card celebrate-card">
							<div class="celebrate-hero">
								<button
									type="button"
									class="celebrate-medallion"
									aria-label="Replay celebration confetti"
									onclick={() => (celebrationBurst += 1)}
								>
									<span class="sparkle s1" aria-hidden="true">✦</span>
									<span class="sparkle s2" aria-hidden="true">✦</span>
									<span class="sparkle s3" aria-hidden="true">✧</span>
									<svg viewBox="0 0 24 24" aria-hidden="true"
										><path d="m5.5 12.5 4.2 4.2L18.8 7.5"></path></svg
									>
								</button>
								<div class="celebrate-badges">
									{#if published.isFirst}
										<span class="milestone-pill">★ First campaign milestone</span>
									{/if}
									<StatusChip label="Campaign published" tone="received" />
								</div>
								<h1>
									{published.isFirst
										? 'Congratulations — your first ChipIn is live!'
										: 'Congratulations — your ChipIn is live!'}
								</h1>
								<p class="step-lede">
									You did it! Get your link into family and church WhatsApp groups first — most
									early momentum comes from people who already know and trust you.
								</p>
							</div>

							<div class="launch-stats" aria-label="Campaign launch summary">
								<div class="launch-stat">
									<span class="stat-k">Goal</span>
									<strong class="tabular">{formatGoal(published.goalCents)}</strong>
								</div>
								<div class="launch-stat">
									<span class="stat-k">Platform fee</span>
									<strong>0% fee</strong>
								</div>
								<div class="launch-stat">
									<span class="stat-k">Payout</span>
									<strong>
										{published.accountCount} local {published.accountCount === 1
											? 'account'
											: 'accounts'}
									</strong>
								</div>
							</div>

							<code class="share-url">{publishedHref}</code>
							<ShareButtons
								url={publishedHref}
								message={`${published.title}: chip in here`}
								emphasis
							/>

							<div class="flyer-done-wrap">
								<CampaignFlyerButton
									fileName={`chipin-${published.slug}-flyer.png`}
									input={() => ({
										title: published!.title,
										hostName: hostName.trim() || 'Organiser',
										location: effectiveLocation,
										coverImage: uploadedCover?.dataUrl ?? '',
										goalCents: published!.goalCents,
										link: browser
											? new URL(publishedHref, window.location.origin).toString()
											: publishedHref
									})}
								/>
							</div>

							<div class="momentum-box">
								<p class="momentum-title">Your first-hour launch boost</p>
								<ol>
									<li>Send your link to 5 close family members or friends on WhatsApp first.</li>
									<li>Post it to your WhatsApp Status so neighbours see it naturally.</li>
									<li>Confirm your first gift quickly — visible progress builds instant trust.</li>
								</ol>
							</div>

							<div class="done-actions">
								<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- publishedHref comes from resolve() -->
								<a class="open-page" href={publishedHref}>Open your campaign page →</a>

								<button type="button" class="replay-btn" onclick={() => (celebrationBurst += 1)}
									>✦ Celebrate again</button
								>
							</div>
						</section>
					{/if}

					<!-- Sticky Live Preview matching ChipIn's Home/Discover Card Design -->
					<aside class="preview" aria-label="Live campaign preview">
						<div class="preview-header">
							<span class="preview-dot" aria-hidden="true"></span>
							<p class="preview-label">Live preview · Updates as you type</p>
						</div>
						<article class="preview-card">
							<div class="preview-media" class:empty={!uploadedCover}>
								{#if uploadedCover}
									<img
										src={uploadedCover.dataUrl}
										alt={`${title.trim() || cause.titleIdea} cover preview`}
										width={uploadedCover.width}
										height={uploadedCover.height}
									/>
								{:else}
									<div class="preview-empty">
										<svg viewBox="0 0 24 24" aria-hidden="true">
											<rect x="3" y="5" width="18" height="14" rx="3"></rect>
											<circle cx="9" cy="10.5" r="1.5"></circle>
											<path d="m21 15-4.5-4.5L9 18"></path>
										</svg>
										<strong>Your campaign photo</strong>
										<span>
											{step === 'story'
												? 'Add your own photo to preview it here'
												: 'Upload your own photo in Step 2 · Story'}
										</span>
									</div>
								{/if}
								<StatusChip label={cause.label} tone="active" />
								<span class="preview-fee">0% fee</span>
							</div>
							<div class="preview-body">
								<p class="preview-location">{effectiveLocation}</p>
								<h2>{title.trim() || cause.titleIdea}</h2>
								<p class="preview-host">
									<Avatar
										name={hostName.trim() || 'Your name'}
										size={26}
										surface="var(--surface)"
									/>
									<span>Hosted by <strong>{hostName.trim() || 'Your name'}</strong></span>
								</p>
								<p class="story-preview">
									{story.trim() ||
										'Your story appears here as you write it — share what happened and how every contribution helps.'}
								</p>
								<div class="preview-progress">
									<ProgressCoinBar
										received={0}
										goal={goalCents ? goalCents / 100 : 1}
										showLabel={false}
									/>
									<p class="preview-figures tabular">
										<span
											><strong>BSD $0</strong> of {goalCents
												? formatGoal(goalCents)
												: 'BSD $0'}</span
										>
										<span class="preview-pct">0%</span>
									</p>
									{#if previewDeadline}
										<p class="preview-deadline">{previewDeadline}</p>
									{/if}
								</div>
								<span class="fake-cta">Chip in now</span>
							</div>
						</article>
					</aside>
				</div>
			{/if}
		</div>
	{/if}
</main>

<dialog
	bind:this={leaveDialog}
	class="leave"
	aria-labelledby="leave-title"
	onclose={() => (pendingLeave = null)}
>
	<div class="leave-body">
		{#if uploadedCover}
			<div class="leave-photo">
				<img
					src={uploadedCover.dataUrl}
					alt=""
					width={uploadedCover.width}
					height={uploadedCover.height}
				/>
			</div>
		{/if}
		<h2 id="leave-title">Leave your campaign?</h2>
		<p>You haven’t submitted it yet. If you leave now, what you’ve written will be lost.</p>
		<button type="button" class="keep" onclick={keepEditing}>Keep editing</button>
		<button type="button" class="discard" onclick={discard}>Discard and leave</button>
	</div>
</dialog>

<SiteFooter />

<style>
	.prototype-banner {
		display: flex;
		flex-wrap: wrap;
		min-height: 38px;
		align-items: center;
		justify-content: center;
		gap: var(--space-2);
		padding: var(--space-2) var(--space-4);
		background: var(--gold-tint);
		border-bottom: 1px solid #ead39a;
		font-size: var(--text-xs);
		text-align: center;
	}

	.prototype-banner strong {
		font-family: var(--font-display);
		font-weight: 700;
	}

	.start-page {
		padding-bottom: var(--space-9);
	}

	/* ---- Step 1: Real-Photo Cause Picker ----------------------------------- */
	.picker-hero {
		padding-block: clamp(36px, 5vw, 68px) clamp(24px, 3vw, 40px);
		background:
			radial-gradient(60% 60% at 50% 10%, rgb(227 244 242 / 80%), transparent 72%),
			radial-gradient(40% 50% at 88% 75%, rgb(251 238 205 / 60%), transparent 70%), var(--paper);
	}

	.picker-head {
		max-width: 680px;
		text-align: center;
	}

	.picker-head h1 {
		margin: 0 0 var(--space-3);
		font-size: clamp(2.15rem, 4.5vw, 3.4rem);
		line-height: 1.05;
		letter-spacing: -0.03em;
	}

	.lede {
		max-width: 54ch;
		margin: 0 auto var(--space-5);
		color: var(--ink-60);
		font-size: clamp(0.98rem, 1.4vw, 1.12rem);
		line-height: 1.55;
	}

	.picker-checks {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: var(--space-2) var(--space-5);
		margin: 0;
		padding: 0;
		list-style: none;
		color: var(--ink-60);
		font-size: var(--text-sm);
		font-weight: 600;
	}

	.picker-checks li {
		display: inline-flex;
		align-items: center;
		gap: 6px;
	}

	.picker-checks svg {
		width: 16px;
		height: 16px;
		fill: none;
		stroke: var(--aqua-deep);
		stroke-linecap: round;
		stroke-linejoin: round;
		stroke-width: 2.2;
	}

	.picker-body {
		max-width: 1120px;
		padding-top: var(--space-2);
	}

	.status-note {
		color: var(--ink-60);
		text-align: center;
	}

	.cause-grid {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-4);
		margin: 0 0 var(--space-6);
		padding: 0;
		list-style: none;
	}

	@media (min-width: 640px) {
		.cause-grid {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}

	@media (min-width: 960px) {
		.cause-grid {
			grid-template-columns: repeat(3, minmax(0, 1fr));
		}
	}

	.cause-grid li {
		animation: rise 420ms cubic-bezier(0.16, 1, 0.3, 1) both;
		animation-delay: calc(var(--i) * 45ms);
	}

	@keyframes rise {
		from {
			opacity: 0;
			transform: translateY(14px);
		}
	}

	.cause-card {
		display: flex;
		width: 100%;
		height: 100%;
		flex-direction: column;
		padding: 0;
		overflow: hidden;
		border: 1.5px solid var(--line);
		border-radius: var(--radius-lg);
		color: var(--ink);
		background: var(--surface);
		font: inherit;
		text-align: left;
		cursor: pointer;
		box-shadow: var(--shadow-sm);
		transition:
			border-color var(--dur-fast) var(--ease),
			box-shadow var(--dur-fast) var(--ease),
			transform var(--dur-fast) var(--ease);
	}

	.cause-card:hover {
		border-color: var(--aqua-deep);
		box-shadow: var(--shadow-md);
		transform: translateY(-3px);
	}

	.cause-card.chosen {
		border-color: var(--aqua-deep);
		box-shadow: 0 0 0 3px var(--aqua-tint);
	}

	.cause-photo {
		display: block;
		width: 100%;
		aspect-ratio: 16 / 10;
		background: var(--paper-2);
		overflow: hidden;
	}

	.cause-photo img {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
		transition: transform var(--dur-slow) var(--ease);
	}

	.cause-card:hover .cause-photo img {
		transform: scale(1.03);
	}

	.cause-info {
		display: flex;
		flex: 1;
		flex-direction: column;
		gap: 6px;
		padding: var(--space-5);
	}

	.cause-info strong {
		font-family: var(--font-display);
		font-size: var(--text-lg);
		line-height: 1.2;
	}

	.cause-examples {
		color: var(--ink-60);
		font-size: var(--text-sm);
		line-height: 1.45;
	}

	.cause-go {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		margin-top: auto;
		padding-top: var(--space-3);
		color: var(--aqua-deep);
		font-size: var(--text-sm);
		font-weight: 700;
	}

	.cause-go svg {
		width: 16px;
		height: 16px;
		fill: none;
		stroke: currentColor;
		stroke-linecap: round;
		stroke-linejoin: round;
		stroke-width: 2.2;
		transition: transform var(--dur-fast) var(--ease);
	}

	.cause-card:hover .cause-go svg {
		transform: translateX(3px);
	}

	.more-causes {
		margin-bottom: var(--space-6);
	}

	.more-head {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		justify-content: space-between;
		gap: 4px 16px;
		margin-bottom: var(--space-4);
	}

	.more-head h2 {
		margin: 0;
		font-size: var(--text-xl);
	}

	.more-head p {
		margin: 0;
		color: var(--ink-60);
		font-size: var(--text-sm);
	}

	.more-grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 230px), 1fr));
		gap: 12px;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.more-tile {
		display: flex;
		width: 100%;
		height: 100%;
		align-items: center;
		gap: 12px;
		padding: 12px 14px;
		border: 1.5px solid var(--line);
		border-radius: var(--radius-md);
		color: var(--ink);
		background: var(--surface);
		font: inherit;
		text-align: left;
		cursor: pointer;
		transition:
			border-color var(--dur-fast) var(--ease),
			transform var(--dur-fast) var(--ease),
			box-shadow var(--dur-fast) var(--ease);
	}

	.more-tile:hover {
		border-color: var(--aqua);
		box-shadow: var(--shadow-sm);
		transform: translateY(-1px);
	}

	.more-tile.chosen {
		border-color: var(--aqua-deep);
		background: var(--aqua-tint);
	}

	.more-icon {
		display: grid;
		width: 44px;
		height: 44px;
		flex: none;
		place-items: center;
		border-radius: 12px;
	}

	.more-text {
		display: grid;
		gap: 2px;
		min-width: 0;
	}

	.more-text strong {
		font-size: var(--text-base);
	}

	.more-text span {
		color: var(--ink-60);
		font-size: var(--text-xs);
		line-height: 1.35;
	}

	.mini-icon {
		display: grid;
		place-items: center;
	}

	@media (prefers-reduced-motion: reduce) {
		.more-tile:hover {
			transform: none;
		}
	}

	.reassurance-bar {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 12px;
		padding: var(--space-4) var(--space-5);
		border: 1px solid var(--line);
		border-radius: var(--radius-lg);
		background: var(--surface);
		text-align: left;
	}

	.coin-dot {
		width: 12px;
		height: 12px;
		flex: none;
		border-radius: 50%;
		background: var(--gold);
		box-shadow: 0 0 0 3px var(--gold-tint);
	}

	.reassurance-bar p {
		margin: 0;
		color: var(--ink-60);
		font-size: var(--text-sm);
		line-height: 1.5;
	}

	.reassurance-bar strong {
		color: var(--ink);
	}

	/* ---- Steps 2-6: Guided Wizard Header & Stepper ------------------------- */
	.wizard-shell {
		max-width: 1120px;
		padding-top: var(--space-6);
	}

	.wizard-top {
		margin-bottom: var(--space-6);
		padding: var(--space-4) var(--space-5);
		border: 1px solid var(--line);
		border-radius: var(--radius-lg);
		background: var(--surface);
		box-shadow: var(--shadow-sm);
	}

	.flow-head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3);
		margin-bottom: var(--space-4);
	}

	.cause-chip {
		display: inline-flex;
		min-height: 44px;
		align-items: center;
		gap: 10px;
		padding: 4px 14px 4px 4px;
		border: 1.5px solid var(--line);
		border-radius: var(--radius-full);
		color: var(--ink);
		background: var(--paper);
		font: inherit;
		font-size: var(--text-sm);
		font-weight: 700;
		cursor: pointer;
		transition:
			border-color var(--dur-fast) var(--ease),
			background-color var(--dur-fast) var(--ease);
	}

	.cause-chip:hover:not(:disabled) {
		border-color: var(--aqua-deep);
		background: var(--aqua-tint);
	}

	.cause-chip:disabled {
		cursor: default;
	}

	.mini-photo {
		width: 34px;
		height: 34px;
		border-radius: 50%;
		object-fit: cover;
	}

	.change {
		color: var(--aqua-deep);
		font-weight: 600;
	}

	.step-count {
		margin: 0;
		color: var(--ink-60);
		font-size: var(--text-xs);
		font-weight: 700;
		letter-spacing: 0.06em;
		text-transform: uppercase;
	}

	.process-strip {
		display: grid;
		grid-template-columns: repeat(5, minmax(0, 1fr));
		gap: 10px;
		max-width: 820px;
		margin: var(--space-5) auto 0;
		padding: 14px 16px;
		border: 1px solid var(--line);
		border-radius: var(--radius-lg);
		background: var(--surface);
		list-style: none;
		text-align: left;
		box-shadow: var(--shadow-sm);
	}

	.process-strip li {
		display: flex;
		align-items: center;
		gap: 10px;
		min-width: 0;
	}

	.proc-num {
		display: grid;
		width: 26px;
		height: 26px;
		flex: none;
		place-items: center;
		border-radius: 50%;
		background: var(--aqua-tint);
		color: var(--aqua-deep);
		font-size: 12px;
		font-weight: 800;
	}

	.proc-text {
		display: grid;
		min-width: 0;
	}

	.proc-text strong {
		font-size: var(--text-xs);
		color: var(--ink);
		line-height: 1.2;
	}

	.proc-text span {
		font-size: 0.72rem;
		color: var(--ink-60);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	@media (max-width: 780px) {
		.process-strip {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}

	.step-meta {
		display: inline-flex;
		align-items: center;
		gap: 10px;
	}

	.step-current-name {
		color: var(--ink);
	}

	.progress-pct {
		padding: 3px 10px;
		border-radius: var(--radius-full);
		background: var(--aqua-tint);
		color: var(--aqua-deep);
		font-size: var(--text-xs);
		font-weight: 800;
	}

	.progress-bar {
		height: 6px;
		overflow: hidden;
		margin-bottom: var(--space-3);
		border-radius: var(--radius-full);
		background: var(--paper-2);
	}

	.progress-fill {
		display: block;
		height: 100%;
		border-radius: var(--radius-full);
		background: linear-gradient(90deg, var(--aqua) 0%, var(--aqua-bright) 68%, var(--gold) 100%);
		transition: width 300ms var(--ease);
	}

	.step-text {
		display: grid;
		min-width: 0;
		gap: 1px;
	}

	.step-hint {
		color: var(--ink-60);
		font-size: 0.7rem;
		font-weight: 500;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.town-chips {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 6px;
		margin-top: -6px;
	}

	.town-label {
		color: var(--ink-60);
		font-size: var(--text-xs);
		font-weight: 600;
		margin-right: 2px;
	}

	.town-chip {
		min-height: 30px;
		padding: 0 11px;
		border: 1px solid var(--line);
		border-radius: var(--radius-full);
		background: var(--paper);
		color: var(--ink);
		font: inherit;
		font-size: var(--text-xs);
		font-weight: 600;
		cursor: pointer;
		transition:
			border-color var(--dur-fast) var(--ease),
			background-color var(--dur-fast) var(--ease),
			color var(--dur-fast) var(--ease);
	}

	.town-chip:hover,
	.town-chip.active {
		border-color: var(--aqua);
		background: var(--aqua-tint);
		color: var(--aqua-deep);
	}

	@media (max-width: 780px) {
		.step-hint {
			display: none;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.progress-fill {
			transition: none;
		}
	}

	.stepper {
		display: grid;
		grid-template-columns: repeat(5, minmax(0, 1fr));
		gap: 8px;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.step-node,
	.step-btn {
		display: flex;
		width: 100%;
		align-items: center;
		gap: 8px;
		padding: 6px 8px;
		border: 1px solid transparent;
		border-radius: var(--radius-full);
		background: transparent;
		color: var(--ink-60);
		font: inherit;
		font-size: var(--text-xs);
		font-weight: 700;
		text-align: left;
	}

	.step-btn {
		cursor: pointer;
		transition: background-color var(--dur-fast) var(--ease);
	}

	.step-btn:hover {
		background: var(--aqua-tint);
		color: var(--aqua-deep);
	}

	.stepper li.current .step-node {
		border-color: rgb(5 163 155 / 35%);
		background: var(--aqua-tint);
		color: var(--ink);
	}

	.step-dot {
		display: grid;
		width: 24px;
		height: 24px;
		flex: none;
		place-items: center;
		border-radius: 50%;
		background: var(--paper-2);
		color: var(--ink-60);
		font-size: 11px;
		font-weight: 800;
	}

	.stepper li.done .step-dot {
		background: var(--aqua);
		color: white;
	}

	.stepper li.current .step-dot {
		background: var(--aqua-deep);
		color: white;
	}

	.step-dot svg {
		width: 13px;
		height: 13px;
		fill: none;
		stroke: currentColor;
		stroke-linecap: round;
		stroke-linejoin: round;
		stroke-width: 2.5;
	}

	.step-label {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	@media (max-width: 640px) {
		.step-node,
		.step-btn {
			position: relative;
			justify-content: center;
			gap: 0;
			padding: 4px;
		}

		.step-label {
			position: absolute;
			width: 1px;
			height: 1px;
			padding: 0;
			margin: -1px;
			overflow: hidden;
			clip-path: inset(50%);
			border: 0;
			white-space: nowrap;
		}
	}

	/* ---- Two-Column Form + Sticky Preview Layout --------------------------- */
	.layout {
		display: grid;
		gap: var(--space-6);
	}

	@media (min-width: 980px) {
		.layout {
			grid-template-columns: minmax(0, 1.15fr) minmax(300px, 0.85fr);
			align-items: start;
		}

		.preview {
			position: sticky;
			top: calc(var(--nav-height) + var(--space-4));
		}
	}

	.wizard-card {
		display: grid;
		gap: var(--space-5);
		align-content: start;
		padding: clamp(22px, 4vw, 36px);
		border: 1px solid var(--line);
		border-radius: var(--radius-lg);
		background: var(--surface);
		box-shadow: var(--shadow-md);
	}

	.card-head h1 {
		margin: 0 0 var(--space-2);
		font-size: clamp(1.55rem, 2.8vw, 2.05rem);
		line-height: 1.12;
	}

	.step-lede {
		margin: 0;
		color: var(--ink-60);
		font-size: var(--text-sm);
		line-height: 1.55;
	}

	.idea-pill {
		display: flex;
		align-items: center;
		gap: 10px;
		margin-top: calc(-1 * var(--space-3));
		padding: 8px 12px;
		border: 1px dashed var(--border-strong);
		border-radius: var(--radius-md);
		background: var(--paper);
		color: var(--ink-60);
		font-size: var(--text-xs);
		text-align: left;
		cursor: pointer;
		transition:
			border-color var(--dur-fast) var(--ease),
			background-color var(--dur-fast) var(--ease);
	}

	.idea-pill:hover {
		border-color: var(--aqua-deep);
		background: var(--aqua-tint);
		color: var(--ink);
	}

	.idea-tag {
		padding: 2px 8px;
		border-radius: var(--radius-full);
		background: var(--gold-tint);
		color: #7c5200;
		font-weight: 800;
		text-transform: uppercase;
		letter-spacing: 0.05em;
		font-size: 10px;
		flex: none;
	}

	.field-pair {
		display: grid;
		align-items: start;
		gap: var(--space-4);
	}

	@media (min-width: 600px) {
		.field-pair {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}

	textarea {
		min-height: 156px;
		resize: vertical;
	}

	.story-meter {
		color: var(--ink-60);
		font-size: var(--text-xs);
		font-weight: 600;
	}

	.story-meter.ready {
		color: var(--status-received);
	}

	.prompts {
		padding: var(--space-4);
		border-left: 3px solid var(--gold);
		border-radius: 0 var(--radius-md) var(--radius-md) 0;
		background: var(--gold-tint);
		font-size: var(--text-sm);
	}

	.prompts-title {
		margin: 0 0 6px;
		color: var(--ink);
		font-weight: 700;
	}

	.prompts ul {
		display: grid;
		gap: 4px;
		margin: 0;
		padding-left: 1.2em;
		color: #3d3522;
	}

	.goal-block {
		display: grid;
		gap: var(--space-3);
	}

	.goal-input-wrap {
		display: flex;
		align-items: center;
		width: 100%;
		min-width: 0;
		min-height: 48px;
		border: 1px solid var(--border);
		border-radius: var(--radius-md);
		background: var(--surface);
		transition:
			border-color var(--dur-fast) var(--ease),
			box-shadow var(--dur-fast) var(--ease);
	}

	.goal-input-wrap:hover {
		border-color: var(--border-strong);
	}

	.goal-input-wrap:focus-within {
		border-color: var(--aqua-deep);
		box-shadow: 0 0 0 3px var(--aqua-tint);
	}

	.currency-prefix {
		display: grid;
		align-self: stretch;
		place-items: center;
		padding: 0 12px;
		border-right: 1px solid var(--line);
		border-radius: calc(var(--radius-md) - 1px) 0 0 calc(var(--radius-md) - 1px);
		background: var(--paper);
		color: var(--ink-60);
		font-size: var(--text-xs);
		font-weight: 800;
		letter-spacing: 0.03em;
		white-space: nowrap;
		flex: none;
	}

	.goal-input-wrap input {
		flex: 1;
		width: 100%;
		min-width: 0;
		min-height: 46px;
		padding: 0 12px;
		border: 0;
		border-radius: 0 calc(var(--radius-md) - 1px) calc(var(--radius-md) - 1px) 0;
		background: transparent;
		color: var(--ink);
		font-size: var(--text-base);
		font-weight: 600;
		box-shadow: none;
	}

	.goal-input-wrap input:hover,
	.goal-input-wrap input:focus {
		border: 0;
		box-shadow: none;
		outline: none;
	}

	.goal-chips-row {
		display: grid;
		gap: 8px;
	}

	.goal-chips-label {
		color: var(--ink-60);
		font-size: var(--text-xs);
		font-weight: 700;
	}

	.goal-chips {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}

	.goal-chip {
		min-height: 36px;
		padding: 0 14px;
		border: 1px solid var(--border);
		border-radius: var(--radius-full);
		background: var(--paper);
		color: var(--ink);
		font-size: var(--text-xs);
		font-weight: 700;
		cursor: pointer;
		transition:
			border-color var(--dur-fast) var(--ease),
			background-color var(--dur-fast) var(--ease);
	}

	.goal-chip:hover {
		border-color: var(--aqua-deep);
		background: var(--aqua-tint);
	}

	.goal-chip.active {
		border-color: var(--ink);
		background: var(--ink);
		color: var(--paper);
	}

	.goal-chip.custom-chip {
		border-style: dashed;
	}

	.goal-chip.custom-chip.active {
		border-style: solid;
		border-color: var(--aqua-deep);
		background: var(--aqua-deep);
		color: white;
	}

	.cover-fieldset,
	.bank-fieldset {
		display: grid;
		gap: var(--space-3);
		margin: 0;
		padding: 0;
		border: 0;
		font-size: var(--text-sm);
		font-weight: 600;
	}

	.cover-fieldset legend {
		display: flex;
		align-items: center;
		gap: 8px;
		padding: 0;
	}

	.req-pill {
		padding: 2px 8px;
		border-radius: var(--radius-full);
		background: var(--gold-tint);
		color: #7c5200;
		font-size: 11px;
		font-weight: 800;
		text-transform: uppercase;
		letter-spacing: 0.04em;
	}

	.cover-hint {
		margin: 4px 0 0;
		color: var(--ink-60);
		font-size: var(--text-xs);
		font-weight: 400;
		line-height: 1.5;
	}

	.sr-input {
		position: absolute;
		width: 1px;
		height: 1px;
		padding: 0;
		margin: -1px;
		overflow: hidden;
		clip-path: inset(50%);
		border: 0;
		white-space: nowrap;
	}

	.upload-dropzone {
		display: grid;
		justify-items: center;
		gap: 6px;
		padding: clamp(24px, 4vw, 34px) var(--space-4);
		border: 2px dashed var(--border-strong);
		border-radius: var(--radius-lg);
		background: var(--paper);
		text-align: center;
		cursor: pointer;
		transition:
			border-color var(--dur-fast) var(--ease),
			background-color var(--dur-fast) var(--ease);
	}

	.upload-dropzone:hover,
	.upload-dropzone.drag-over {
		border-color: var(--aqua-deep);
		background: var(--aqua-tint);
	}

	.upload-dropzone.has-error {
		border-color: var(--status-disputed);
		background: #fdf4f2;
	}

	.upload-icon {
		display: grid;
		width: 48px;
		height: 48px;
		margin-bottom: 4px;
		place-items: center;
		border-radius: 50%;
		background: var(--surface);
		border: 1px solid var(--line);
		color: var(--aqua-deep);
	}

	.upload-icon svg {
		width: 22px;
		height: 22px;
		fill: none;
		stroke: currentColor;
		stroke-linecap: round;
		stroke-linejoin: round;
		stroke-width: 2.1;
	}

	.upload-title {
		color: var(--ink);
		font-size: var(--text-base);
		font-weight: 700;
	}

	.upload-sub {
		color: var(--ink-60);
		font-size: var(--text-xs);
		font-weight: 500;
	}

	.uploaded-box {
		overflow: hidden;
		border: 1.5px solid var(--aqua-deep);
		border-radius: var(--radius-lg);
		background: var(--paper);
	}

	.uploaded-frame {
		position: relative;
		aspect-ratio: 16 / 10;
		background: var(--paper-2);
		overflow: hidden;
	}

	.uploaded-frame img {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
	}

	.uploaded-badge {
		position: absolute;
		top: var(--space-3);
		left: var(--space-3);
		display: inline-flex;
		align-items: center;
		gap: 5px;
		padding: 4px 10px;
		border-radius: var(--radius-full);
		background: var(--aqua-deep);
		color: white;
		font-size: var(--text-xs);
		font-weight: 700;
	}

	.uploaded-badge svg {
		width: 14px;
		height: 14px;
		fill: none;
		stroke: currentColor;
		stroke-linecap: round;
		stroke-linejoin: round;
		stroke-width: 2.5;
	}

	.uploaded-bar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2);
		padding: var(--space-3) var(--space-4);
		background: var(--surface);
		border-top: 1px solid var(--line);
	}

	.uploaded-name {
		min-width: 0;
		flex: 1 1 160px;
		color: var(--ink-60);
		font-size: var(--text-xs);
		font-weight: 600;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.uploaded-actions {
		display: flex;
		align-items: center;
		gap: 8px;
	}

	.cover-action {
		min-height: 36px;
		padding: 0 12px;
		border: 1px solid var(--border);
		border-radius: var(--radius-full);
		background: var(--paper);
		color: var(--ink);
		font-family: var(--font-body);
		font-size: var(--text-xs);
		font-weight: 700;
		cursor: pointer;
	}

	.cover-action:hover {
		border-color: var(--aqua-deep);
		background: var(--aqua-tint);
		color: var(--aqua-deep);
	}

	.cover-action.danger {
		color: var(--status-disputed);
	}

	.cover-action.danger:hover {
		border-color: var(--status-disputed);
		background: #fbeae7;
		color: var(--status-disputed);
	}

	.optional-tag {
		margin-left: 6px;
		padding: 2px 8px;
		border-radius: var(--radius-full);
		background: var(--paper-2);
		color: var(--ink-60);
		font-size: var(--text-xs);
		font-weight: 600;
	}

	.extra-grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(104px, 1fr));
		gap: 10px;
		margin-top: 10px;
	}

	.extra-thumb {
		position: relative;
		aspect-ratio: 4 / 3;
		overflow: hidden;
		border: 1px solid var(--line);
		border-radius: var(--radius-md);
		background: var(--paper);
	}

	.extra-thumb img {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
	}

	.extra-remove {
		position: absolute;
		top: 5px;
		right: 5px;
		display: grid;
		width: 26px;
		height: 26px;
		place-items: center;
		border: none;
		border-radius: 50%;
		background: rgb(12 27 26 / 78%);
		color: #fff;
		font-size: 1rem;
		line-height: 1;
		cursor: pointer;
	}

	.extra-remove:hover {
		background: var(--status-dispute);
	}

	.extra-add {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 6px;
		min-height: 82px;
		padding: 12px 10px;
		border: 1.5px dashed var(--border);
		border-radius: var(--radius-md);
		background: var(--paper);
		color: var(--aqua-deep);
		font: inherit;
		font-size: var(--text-xs);
		font-weight: 700;
		cursor: pointer;
		transition:
			border-color var(--dur-fast) var(--ease),
			background-color var(--dur-fast) var(--ease);
	}

	.extra-add:hover:not(:disabled) {
		border-color: var(--aqua);
		background: var(--aqua-tint);
	}

	.extra-add svg {
		width: 20px;
		height: 20px;
		fill: none;
		stroke: currentColor;
		stroke-width: 2;
		stroke-linecap: round;
	}

	.cover-error {
		margin: 0;
		color: var(--status-disputed);
		font-size: var(--text-xs);
		font-weight: 600;
	}

	.summary-photo {
		display: inline-flex;
		align-items: center;
		gap: 8px;
		color: var(--status-received);
	}

	.summary-photo img {
		width: 40px;
		height: 25px;
		border-radius: 4px;
		object-fit: cover;
		border: 1px solid var(--line);
	}

	.summary-missing {
		color: var(--status-disputed);
	}

	/* Banking step */
	.privacy-note {
		display: flex;
		align-items: flex-start;
		gap: 12px;
		padding: var(--space-4);
		border: 1px solid rgb(5 163 155 / 28%);
		border-radius: var(--radius-md);
		background: var(--aqua-tint);
		color: var(--ink);
		font-size: var(--text-sm);
		line-height: 1.5;
	}

	.privacy-note svg {
		width: 20px;
		height: 20px;
		flex: none;
		margin-top: 2px;
		fill: none;
		stroke: var(--aqua-deep);
		stroke-linecap: round;
		stroke-linejoin: round;
		stroke-width: 2;
	}

	.account-list {
		display: grid;
		gap: var(--space-2);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.account-list li {
		display: flex;
		align-items: center;
		gap: var(--space-3);
		padding: var(--space-3);
		border: 1px solid var(--line);
		border-radius: var(--radius-md);
		background: var(--paper);
	}

	.account-text {
		display: grid;
		gap: 2px;
		min-width: 0;
		font-size: var(--text-sm);
	}

	.account-text span {
		color: var(--ink-60);
		overflow-wrap: anywhere;
	}

	.remove {
		margin-left: auto;
		min-height: 36px;
		padding: 0 var(--space-3);
		border: 1px solid var(--border);
		border-radius: var(--radius-full);
		background: var(--surface);
		color: var(--ink-60);
		font-size: var(--text-xs);
		font-weight: 700;
		cursor: pointer;
	}

	.remove:hover {
		border-color: var(--status-dispute);
		color: var(--status-dispute);
	}

	.add-account {
		min-height: 48px;
		border: 1.5px dashed var(--border-strong);
		border-radius: var(--radius-full);
		background: var(--paper);
		color: var(--ink);
		font-size: var(--text-sm);
		font-weight: 700;
		cursor: pointer;
		transition:
			border-color var(--dur-fast) var(--ease),
			background-color var(--dur-fast) var(--ease);
	}

	.add-account:hover {
		border-color: var(--aqua-deep);
		background: var(--aqua-tint);
		color: var(--aqua-deep);
	}

	.gate-warning {
		margin: 0;
		padding: var(--space-3) var(--space-4);
		border-radius: var(--radius-md);
		background: var(--gold-tint);
		color: #3d3522;
		font-size: var(--text-xs);
		line-height: 1.5;
	}

	/* Review summary */
	.summary-list {
		display: grid;
		gap: var(--space-3);
		margin: 0;
		padding: var(--space-4);
		border: 1px solid var(--line);
		border-radius: var(--radius-md);
		background: var(--paper);
	}

	.summary-list > div {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		gap: 4px var(--space-4);
		padding-top: var(--space-2);
		border-top: 1px solid var(--line);
		font-size: var(--text-sm);
	}

	.summary-list > div:first-child {
		padding-top: 0;
		border-top: 0;
	}

	.summary-list dt {
		color: var(--ink-60);
		font-weight: 600;
	}

	.summary-list dd {
		margin: 0;
		color: var(--ink);
		font-weight: 700;
		text-align: right;
	}

	.attest {
		display: flex;
		align-items: start;
		gap: var(--space-3);
		padding: var(--space-4);
		border: 1.5px solid var(--border);
		border-radius: var(--radius-md);
		background: var(--aqua-tint);
		font-size: var(--text-sm);
		line-height: 1.5;
		cursor: pointer;
	}

	.attest:has(input:checked) {
		border-color: var(--aqua-deep);
	}

	.attest input {
		flex: none;
		width: 22px;
		height: 22px;
		margin: 1px 0 0;
		accent-color: var(--aqua-deep);
		cursor: pointer;
	}

	/* Buttons inside wizard */
	.row-actions {
		display: grid;
		grid-template-columns: minmax(0, 0.7fr) minmax(0, 1.3fr);
		gap: var(--space-3);
		padding-top: var(--space-2);
	}

	.btn-primary,
	.btn-secondary {
		display: inline-flex;
		min-height: 50px;
		align-items: center;
		justify-content: center;
		padding: 10px 18px;
		border: 1.5px solid transparent;
		border-radius: var(--radius-full);
		font-family: var(--font-body);
		font-size: var(--text-base);
		font-weight: 700;
		line-height: 1.25;
		text-align: center;
		text-decoration: none;
		cursor: pointer;
		transition:
			background-color var(--dur-fast) var(--ease),
			border-color var(--dur-fast) var(--ease),
			transform var(--dur-fast) var(--ease);
	}

	.btn-primary {
		color: white;
		background: var(--aqua-deep);
	}

	.btn-primary:hover:not(:disabled) {
		background: var(--aqua-press);
		transform: translateY(-1px);
	}

	.btn-primary:disabled {
		opacity: 0.55;
		cursor: not-allowed;
	}

	.btn-secondary {
		border-color: var(--border-strong);
		color: var(--ink);
		background: var(--paper);
	}

	.btn-secondary:hover {
		border-color: var(--ink);
		background: var(--paper-2);
	}

	.error {
		margin: 0;
		padding: 10px 14px;
		border-radius: var(--radius-md);
		background: var(--dispute-tint);
		color: var(--status-dispute);
		font-size: var(--text-sm);
		font-weight: 600;
	}

	/* Done card */
	.celebrate-card {
		position: relative;
		overflow: hidden;
		background:
			radial-gradient(circle at 50% -10%, rgb(245 183 0 / 16%), transparent 48%),
			radial-gradient(circle at 90% 10%, rgb(0 171 201 / 12%), transparent 42%), var(--surface);
	}

	.celebrate-hero {
		display: grid;
		justify-items: center;
		gap: var(--space-3);
		text-align: center;
	}

	.celebrate-medallion {
		position: relative;
		display: grid;
		width: 78px;
		height: 78px;
		place-items: center;
		border: 4px solid var(--gold-tint);
		border-radius: 50%;
		background: linear-gradient(135deg, var(--aqua-deep), #0092a8);
		color: white;
		box-shadow:
			0 0 0 6px rgb(0 171 201 / 12%),
			0 12px 24px rgb(3 109 103 / 24%);
		cursor: pointer;
		animation: medallion-pop 520ms cubic-bezier(0.22, 1.35, 0.36, 1) both;
		transition: transform var(--dur-fast) var(--ease);
	}

	.celebrate-medallion:hover {
		transform: scale(1.06);
	}

	.celebrate-medallion:active {
		transform: scale(0.95);
	}

	.celebrate-medallion svg {
		width: 34px;
		height: 34px;
		fill: none;
		stroke: currentColor;
		stroke-linecap: round;
		stroke-linejoin: round;
		stroke-width: 2.5;
	}

	.sparkle {
		position: absolute;
		color: var(--gold);
		font-size: 16px;
		line-height: 1;
		pointer-events: none;
		animation: sparkle-float 2.4s ease-in-out infinite;
	}

	.sparkle.s1 {
		top: -10px;
		right: -12px;
	}

	.sparkle.s2 {
		bottom: -6px;
		left: -14px;
		color: var(--aqua);
		font-size: 14px;
		animation-delay: 0.6s;
	}

	.sparkle.s3 {
		top: 6px;
		left: -18px;
		font-size: 12px;
		animation-delay: 1.1s;
	}

	.celebrate-badges {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		align-items: center;
		gap: 8px;
	}

	.milestone-pill {
		display: inline-flex;
		align-items: center;
		gap: 5px;
		padding: 4px 12px;
		border: 1px solid rgb(245 183 0 / 55%);
		border-radius: var(--radius-full);
		background: var(--gold-tint);
		color: #6b4700;
		font-size: var(--text-xs);
		font-weight: 800;
		letter-spacing: 0.02em;
	}

	.done-card h1 {
		margin: 0;
		font-size: clamp(1.45rem, 2.8vw, 1.95rem);
		line-height: 1.15;
	}

	.launch-stats {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 10px;
	}

	.launch-stat {
		display: grid;
		gap: 2px;
		padding: 12px;
		border: 1px solid var(--line);
		border-radius: var(--radius-md);
		background: var(--paper);
		text-align: center;
	}

	.stat-k {
		color: var(--ink-60);
		font-size: 11px;
		font-weight: 700;
		text-transform: uppercase;
		letter-spacing: 0.05em;
	}

	.launch-stat strong {
		color: var(--ink);
		font-size: var(--text-sm);
		font-weight: 800;
	}

	.momentum-box {
		display: grid;
		gap: 8px;
		padding: var(--space-4);
		border: 1px solid var(--line);
		border-left: 3px solid var(--aqua-deep);
		border-radius: var(--radius-md);
		background: var(--paper);
	}

	.momentum-title {
		margin: 0;
		color: var(--ink);
		font-size: var(--text-xs);
		font-weight: 800;
		text-transform: uppercase;
		letter-spacing: 0.05em;
	}

	.momentum-box ol {
		display: grid;
		gap: 6px;
		margin: 0;
		padding-left: 1.25em;
		color: var(--ink-60);
		font-size: var(--text-sm);
		line-height: 1.45;
	}

	.done-actions {
		display: grid;
		gap: 10px;
	}

	.replay-btn {
		display: inline-flex;
		min-height: 40px;
		align-items: center;
		justify-content: center;
		gap: 6px;
		padding: 0 16px;
		border: 1px dashed var(--border-strong);
		border-radius: var(--radius-full);
		background: transparent;
		color: var(--aqua-deep);
		font-size: var(--text-xs);
		font-weight: 800;
		cursor: pointer;
		transition:
			background-color var(--dur-fast) var(--ease),
			border-color var(--dur-fast) var(--ease);
	}

	.replay-btn:hover {
		border-color: var(--aqua-deep);
		background: var(--aqua-tint);
	}

	@keyframes medallion-pop {
		from {
			opacity: 0;
			transform: scale(0.55) rotate(-10deg);
		}
		to {
			opacity: 1;
			transform: scale(1) rotate(0deg);
		}
	}

	@keyframes sparkle-float {
		0%,
		100% {
			transform: translateY(0) scale(1);
			opacity: 0.9;
		}
		50% {
			transform: translateY(-4px) scale(1.18);
			opacity: 1;
		}
	}

	@media (max-width: 520px) {
		.launch-stats {
			gap: 6px;
		}

		.launch-stat {
			padding: 10px 6px;
		}

		.launch-stat strong {
			font-size: var(--text-xs);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.celebrate-medallion,
		.sparkle {
			animation: none;
		}
	}

	.share-url {
		display: block;
		padding: var(--space-3) var(--space-4);
		border: 1px solid #ead39a;
		border-radius: var(--radius-md);
		background: var(--gold-tint);
		font-family: var(--font-mono);
		font-size: var(--text-sm);
		word-break: break-all;
	}

	.open-page {
		display: inline-flex;
		min-height: 50px;
		align-items: center;
		justify-content: center;
		border-radius: var(--radius-full);
		color: var(--ink);
		background: var(--paper-2);
		font-weight: 700;
		text-decoration: none;
	}

	.open-page:hover {
		background: var(--line);
	}

	/* ---- Sticky Live Preview Card ------------------------------------------ */
	.preview-header {
		display: flex;
		align-items: center;
		gap: 8px;
		margin-bottom: var(--space-3);
	}

	.preview-dot {
		width: 8px;
		height: 8px;
		border-radius: 50%;
		background: var(--aqua);
		box-shadow: 0 0 0 3px var(--aqua-tint);
	}

	.preview-label {
		margin: 0;
		color: var(--ink-60);
		font-size: var(--text-xs);
		font-weight: 700;
		letter-spacing: 0.06em;
		text-transform: uppercase;
	}

	.preview-card {
		overflow: hidden;
		border: 1px solid var(--line);
		border-radius: var(--radius-lg);
		background: var(--surface);
		box-shadow: var(--shadow-md);
	}

	.preview-media {
		position: relative;
		aspect-ratio: 16 / 10;
		background: var(--paper-2);
		overflow: hidden;
	}

	.preview-media.empty {
		display: grid;
		place-items: center;
		background: radial-gradient(ellipse 80% 80% at 50% 45%, var(--paper) 0%, var(--paper-2) 100%);
		border-bottom: 1px solid var(--line);
	}

	.preview-empty {
		display: grid;
		justify-items: center;
		gap: 4px;
		padding: var(--space-5);
		text-align: center;
		color: var(--ink-60);
	}

	.preview-empty svg {
		width: 34px;
		height: 34px;
		margin-bottom: 4px;
		fill: none;
		stroke: var(--aqua-deep);
		stroke-linecap: round;
		stroke-linejoin: round;
		stroke-width: 1.7;
		opacity: 0.75;
	}

	.preview-empty strong {
		color: var(--ink);
		font-size: var(--text-sm);
		font-weight: 700;
	}

	.preview-empty span {
		font-size: var(--text-xs);
		max-width: 26ch;
	}

	.preview-media img {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
		object-position: center 55%;
	}

	.preview-media :global(.chip) {
		position: absolute;
		top: var(--space-3);
		left: var(--space-3);
		border: 1px solid rgb(255 255 255 / 65%);
	}

	.preview-fee {
		position: absolute;
		top: var(--space-3);
		right: var(--space-3);
		padding: 4px 10px;
		border-radius: var(--radius-full);
		background: var(--gold);
		color: var(--ink);
		font-size: 11px;
		font-weight: 800;
	}

	.preview-body {
		display: grid;
		gap: var(--space-3);
		padding: var(--space-5);
	}

	.preview-location {
		margin: 0;
		color: var(--aqua-deep);
		font-size: var(--text-xs);
		font-weight: 700;
		letter-spacing: 0.06em;
		text-transform: uppercase;
	}

	.preview-body h2 {
		margin: 0;
		font-size: var(--text-xl);
		line-height: 1.18;
	}

	.preview-host {
		display: flex;
		align-items: center;
		gap: 8px;
		margin: 0;
		color: var(--ink-60);
		font-size: var(--text-sm);
	}

	.preview-host strong {
		color: var(--ink);
		font-weight: 600;
	}

	.story-preview {
		margin: 0;
		color: var(--ink-60);
		font-size: var(--text-sm);
		line-height: 1.5;
		display: -webkit-box;
		-webkit-line-clamp: 3;
		line-clamp: 3;
		-webkit-box-orient: vertical;
		overflow: hidden;
	}

	.preview-progress {
		display: grid;
		gap: 6px;
		padding-top: var(--space-2);
	}

	.preview-figures {
		display: flex;
		justify-content: space-between;
		margin: 0;
		color: var(--ink-60);
		font-size: var(--text-sm);
	}

	.preview-figures strong {
		color: var(--ink);
	}

	.preview-pct {
		color: var(--aqua-deep);
		font-weight: 700;
	}

	.preview-deadline {
		margin: 0;
		color: var(--ink);
		font-size: var(--text-xs);
		font-weight: 700;
	}

	.fake-cta {
		display: grid;
		min-height: 46px;
		margin-top: var(--space-1);
		place-items: center;
		border-radius: var(--radius-full);
		color: white;
		background: var(--aqua-deep);
		font-size: var(--text-sm);
		font-weight: 700;
	}

	/* ---- Leave Campaign Dialog --------------------------------------------- */
	.leave {
		width: min(400px, calc(100vw - 32px));
		max-width: none;
		padding: 0;
		border: 0;
		border-radius: 24px;
		color: var(--ink);
		background: var(--paper);
		box-shadow: 0 20px 60px rgb(12 27 26 / 35%);
	}

	.leave[open] {
		animation: pop 320ms cubic-bezier(0.16, 1, 0.3, 1);
	}

	.leave::backdrop {
		background: rgb(12 27 26 / 58%);
		backdrop-filter: blur(3px);
	}

	@keyframes pop {
		from {
			opacity: 0;
			transform: scale(0.94) translateY(10px);
		}
	}

	.leave-body {
		display: grid;
		gap: 10px;
		padding: 0 0 22px;
		text-align: center;
	}

	.leave-photo {
		height: 124px;
		overflow: hidden;
		border-radius: 24px 24px 0 0;
		background: var(--paper-2);
	}

	.leave-photo img {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
	}

	.leave-body h2 {
		margin: 8px 20px 0;
		font-size: 1.35rem;
	}

	.leave-body p {
		margin: 0 20px 8px;
		color: var(--ink-60);
		font-size: var(--text-sm);
	}

	.keep,
	.discard {
		min-height: var(--control-lg);
		margin: 0 20px;
		border-radius: var(--radius-full);
		font: inherit;
		font-weight: 700;
		cursor: pointer;
		transition:
			background-color var(--dur-fast) var(--ease),
			border-color var(--dur-fast) var(--ease);
	}

	.keep {
		border: 0;
		color: var(--paper);
		background: var(--aqua-deep);
	}

	.keep:hover {
		background: var(--aqua-press);
	}

	.discard {
		border: 1.5px solid var(--border);
		color: var(--status-dispute);
		background: var(--surface);
	}

	.discard:hover {
		border-color: var(--status-dispute);
		background: var(--dispute-tint);
	}

	@media (prefers-reduced-motion: reduce) {
		.leave[open],
		.cause-grid li {
			animation: none;
		}
	}
</style>
