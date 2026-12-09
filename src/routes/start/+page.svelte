<script lang="ts">
	import { deadlineLabel, endOfDayInNassau, nassauDay } from '$lib/deadline';
	import ShareButtons from '$lib/components/ShareButtons.svelte';
	import { browser } from '$app/environment';
	import { beforeNavigate, goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import CauseArt from '$lib/components/CauseArt.svelte';
	import HostSignIn from '$lib/components/HostSignIn.svelte';
	import BankMark from '$lib/components/BankMark.svelte';
	import BankPicker from '$lib/components/BankPicker.svelte';
	import Field from '$lib/components/Field.svelte';
	import SiteFooter from '$lib/components/SiteFooter.svelte';
	import SiteHeader from '$lib/components/SiteHeader.svelte';
	import ProgressCoinBar from '$lib/components/ProgressCoinBar.svelte';
	import StatusChip from '$lib/components/StatusChip.svelte';
	import { getBank } from '$lib/prototype/banks';
	import {
		CAMPAIGN_ISLANDS,
		COVER_PRESETS,
		dollarsToGoalCents,
		formatGoal,
		type CampaignCategory,
		type CampaignIsland,
		type ReceivingAccount
	} from '$lib/prototype/campaigns';
	import {
		ATTESTATION_FALLBACK,
		createCampaign,
		dataMode,
		hostUser,
		loadAttestation,
		type Attestation
	} from '$lib/data';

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
	import { PROTOTYPE_PHOTO_DISCLOSURE } from '$lib/prototype/photos';

	/**
	 * The first screen: pick what you are raising for, as picture cards. Each
	 * kind brings its own examples and story prompts, so the blank form that
	 * follows already knows what a good page for this cause looks like.
	 */
	const causes: Array<{
		id: CampaignCategory;
		label: string;
		examples: string;
		titleIdea: string;
		prompts: string[];
		goal: string;
	}> = [
		{
			id: 'Medical',
			label: 'Medical',
			examples: 'Surgery, treatment abroad, hospital bills',
			titleIdea: 'Help Andrea get her surgery in Miami',
			prompts: [
				'Who is it for, and what happened?',
				'What will the money pay for: bills, flights, medicine?',
				'When is it needed by?'
			],
			goal: '10000'
		},
		{
			id: 'Community',
			label: 'Community & church',
			examples: 'A roof, a park, a club, a church project',
			titleIdea: 'Put a new roof on the Bain Town community centre',
			prompts: [
				'Who does this help, and how many people?',
				'What exactly will you buy or fix?',
				'How will people see that it got done?'
			],
			goal: '5000'
		},
		{
			id: 'Education',
			label: 'School & youth',
			examples: 'Fees, uniforms, a team or choir trip',
			titleIdea: 'Send the youth choir to Kingston',
			prompts: [
				'Who is the student, team or school?',
				'What does the money cover: fees, travel, supplies?',
				'What is the deadline?'
			],
			goal: '4000'
		},
		{
			id: 'Funeral',
			label: 'Funeral',
			examples: 'Service, burial, bringing a loved one home',
			titleIdea: 'Lay Mr. Rolle to rest with dignity',
			prompts: [
				'Who are you remembering?',
				'What does the money cover: service, burial, repast?',
				'When is the service?'
			],
			goal: '6000'
		},
		{
			id: 'Emergency',
			label: 'Storm & emergency',
			examples: 'Hurricane damage, fire, a sudden loss',
			titleIdea: 'Help the Ferguson family rebuild after the storm',
			prompts: [
				'What happened, and when?',
				'What do they need first: shelter, food, repairs?',
				'Who is the money going to?'
			],
			goal: '8000'
		},
		{
			id: 'Other',
			label: 'Something else',
			examples: 'A dream, a business, anything good',
			titleIdea: 'Help Marcus open his first barber shop',
			prompts: [
				'What are you raising money for?',
				'Why does it matter to you and your people?',
				'What happens once you reach the goal?'
			],
			goal: '3000'
		}
	];

	type Step = 'type' | 'basics' | 'story' | 'banking' | 'preview' | 'done';
	const FLOW: Array<{ step: Step; label: string }> = [
		{ step: 'basics', label: 'Basics' },
		{ step: 'story', label: 'Story' },
		{ step: 'banking', label: 'Bank details' },
		{ step: 'preview', label: 'Check' },
		{ step: 'done', label: 'Share' }
	];

	let step = $state<Step>('type');
	const stepIndex = $derived(FLOW.findIndex((f) => f.step === step));
	let title = $state('');
	let hostName = $state('');
	let location = $state('Nassau, The Bahamas');
	let category = $state<CampaignCategory>('Community');
	const cause = $derived(causes.find((c) => c.id === category) ?? causes[0]);

	function pickCause(id: CampaignCategory) {
		const before = cause;
		category = id;
		const next = causes.find((c) => c.id === id) ?? causes[0];
		// Only swap the suggested goal if the host has not typed their own.
		if (goalInput === before.goal || goalInput === '5000') goalInput = next.goal;
		error = '';
		step = 'basics';
		if (browser) window.scrollTo({ top: 0, behavior: 'smooth' });
	}

	let island = $state<CampaignIsland>('np');
	let story = $state('');
	let goalInput = $state('5000');
	/** Optional last day to give, YYYY-MM-DD on the Nassau calendar. */
	let endDate = $state('');
	const minEnd = nassauDay(1);
	const maxEnd = nassauDay(365);
	const previewDeadline = $derived(endDate ? deadlineLabel(endOfDayInNassau(endDate)) : '');
	let coverId = $state<(typeof COVER_PRESETS)[number]['id']>('friends');
	let error = $state('');
	let publishing = $state(false);
	let published = $state<{ slug: string; title: string; reviewPending: boolean } | null>(null);

	// Hosts routinely receive on more than one channel; each saved account becomes
	// an option the donor can pick, and picking the bank they already use turns an
	// interbank wait into a same-day transfer. The form below edits one candidate
	// account; `accounts` is the list already saved.
	let accounts = $state<ReceivingAccount[]>([]);
	// Deliberately empty. This was defaulted to 'bob', so a host who scrolled
	// past the picker published Bank of The Bahamas as the account strangers
	// wire money to — the single most consequential field in the product,
	// pre-answered and wearing the same selected ring as a real choice.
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

	/** Validate the in-progress form; returns the account or an error message. */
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

	/**
	 * Leaving half way through asks first: keep editing, or throw it away. A
	 * tab close or reload gets the browser's own "Leave site?" prompt instead.
	 */
	const dirty = $derived(
		step !== 'type' &&
			step !== 'done' &&
			Boolean(title.trim() || story.trim() || accounts.length > 0 || !formEmpty)
	);
	let leaveDialog = $state<HTMLDialogElement | null>(null);
	let pendingLeave = $state<string | null>(null);
	let allowLeave = false;

	beforeNavigate((navigation) => {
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
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- the address SvelteKit was already navigating to
		await goto(target);
	}

	const cover = $derived(COVER_PRESETS.find((c) => c.id === coverId) ?? COVER_PRESETS[0]);
	const goalCents = $derived(dollarsToGoalCents(goalInput));
	const publishedHref = $derived(published ? resolve('/c/[slug]', { slug: published.slug }) : '');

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
		error = '';
		step = 'banking';
	}

	function goPreview2(event: Event) {
		event.preventDefault();
		// A half-filled form on Continue is almost always "I typed my details and
		// didn't press Save" — fold it in rather than losing it or nagging.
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
	}

	async function publish() {
		if (goalCents === null || publishing) return;
		if (live && !attested) {
			error = 'Tick the confirmation box before you submit.';
			return;
		}
		publishing = true;
		error = '';
		const result = await createCampaign({
			title: title.trim(),
			hostDisplayName: hostName.trim(),
			location: location.trim() || 'The Bahamas',
			island,
			category,
			story: story.trim(),
			goalCents,
			coverImage: cover.image,
			coverImageWide: cover.imageWide,
			coverAlt: cover.alt,
			attestationVersion: attestation.version,
			endDate: endDate || undefined,
			accounts
		});
		publishing = false;
		if (result.error) {
			error = result.error;
			return;
		}
		published = { slug: result.slug, title: title.trim(), reviewPending: result.reviewPending };
		step = 'done';
	}
</script>

<svelte:head>
	<title>Start a campaign | ChipIn</title>
	<meta
		name="description"
		content="Start a ChipIn campaign. Shareable like GoFundMe, with money moving by local bank transfer straight to you."
	/>
</svelte:head>

{#if !live}
	<div class="prototype-banner">
		<strong>Start a campaign</strong>
		<span>Prototype pages stay in this browser. No review queue or real money yet.</span>
	</div>
{/if}

<SiteHeader />

<main class="shell" class:picking={step === 'type'}>
	{#if step === 'type'}
		<p class="eyebrow">New fundraiser</p>
		<h1>What are you raising money for?</h1>
		<p class="lede">
			Pick one to start. Donors send money straight to your bank, and ChipIn keeps the story and the
			progress.
		</p>
	{:else}
		<div class="flow-head">
			<button
				type="button"
				class="cause-chip"
				onclick={() => (step = 'type')}
				disabled={step === 'done'}
			>
				<span class="mini-art"><CauseArt cause={category} /></span>
				<span>{cause.label}</span>
				{#if step !== 'done'}<span class="change">Change</span>{/if}
			</button>
			<p class="step-count">Step {stepIndex + 1} of {FLOW.length}</p>
		</div>
		<ol class="steps" aria-label="Create steps">
			{#each FLOW as item, i (item.step)}
				<li
					class:current={i === stepIndex}
					class:done={i < stepIndex}
					aria-current={i === stepIndex ? 'step' : undefined}
				>
					<span class="bar"></span>
					<span class="name">{item.label}</span>
				</li>
			{/each}
		</ol>
	{/if}

	{#if signedIn === 'unknown'}
		<p class="lede" role="status">Checking your sign-in…</p>
	{:else if signedIn === 'no'}
		<HostSignIn onsignedin={() => (signedIn = 'yes')} />
	{:else}
		{#if step === 'type'}
			<ul class="cause-grid">
				{#each causes as item, i (item.id)}
					<li style:--i={i}>
						<button
							type="button"
							class="cause-card"
							class:chosen={item.id === category && title.trim() !== ''}
							onclick={() => pickCause(item.id)}
						>
							<span class="cause-art"><CauseArt cause={item.id} /></span>
							<span class="cause-text">
								<strong>{item.label}</strong>
								<span>{item.examples}</span>
							</span>
							<span class="arrow" aria-hidden="true">
								<svg viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
							</span>
						</button>
					</li>
				{/each}
			</ul>
			<p class="free-note">
				<span class="dot" aria-hidden="true"></span>
				Free to start. ChipIn never holds the money, so there are no fees to take.
			</p>
		{:else}
			<div class="layout">
				{#if step === 'basics'}
					<form class="card" onsubmit={goStory}>
						<h2>Who is this for?</h2>
						<Field label="Campaign title">
							<input type="text" bind:value={title} placeholder={cause.titleIdea} required />
						</Field>
						<Field label="Host / organiser name">
							<input
								type="text"
								bind:value={hostName}
								placeholder="Your name or organisation"
								required
							/>
						</Field>
						<Field label="Location">
							<input type="text" bind:value={location} placeholder="Nassau, The Bahamas" />
						</Field>
						<Field label="Island" hint="Lets people find your campaign by island.">
							<select bind:value={island}>
								{#each Object.entries(CAMPAIGN_ISLANDS) as [id, name] (id)}
									<option value={id}>{name}</option>
								{/each}
							</select>
						</Field>
						{#if error}
							<p class="error" role="alert">{error}</p>
						{/if}
						<div class="row-actions">
							<button type="button" class="ghost" onclick={() => (step = 'type')}>Back</button>
							<button type="submit" class="primary">Continue</button>
						</div>
					</form>
				{:else if step === 'story'}
					<form class="card" onsubmit={goPreview}>
						<h2>Tell the story</h2>
						<div class="prompts">
							<p>A good {cause.label.toLowerCase()} story answers:</p>
							<ul>
								{#each cause.prompts as prompt (prompt)}
									<li>{prompt}</li>
								{/each}
							</ul>
						</div>
						<Field label="Why are you raising money?">
							<textarea
								bind:value={story}
								rows="7"
								placeholder="Share what happened, what the money is for, and how people can help."
								required></textarea>
						</Field>
						<Field label="Goal (BSD)">
							<input type="text" inputmode="decimal" bind:value={goalInput} required />
						</Field>
						<Field
							label="Last day to give (optional)"
							hint="A deadline helps people act now. Leave it blank to keep your campaign open. Giving closes at midnight, Nassau time."
						>
							<input type="date" bind:value={endDate} min={minEnd} max={maxEnd} />
						</Field>
						<fieldset>
							<legend>Cover photo</legend>
							<div class="covers">
								{#each COVER_PRESETS as preset (preset.id)}
									<label class="cover-option">
										<input type="radio" name="cover" value={preset.id} bind:group={coverId} />
										<img src={preset.image} alt={preset.alt} width="160" height="100" />
									</label>
								{/each}
							</div>
							<!--
						Carried here as well as beside the preview: below 1000px the
						preview stacks after the whole form, so from this picker the
						footer and the preview are both far below the fold. The covers
						are eight real photographs, so the notice rides with them.
					-->
							<p class="disclosure">{PROTOTYPE_PHOTO_DISCLOSURE}</p>
						</fieldset>
						{#if error}
							<p class="error" role="alert">{error}</p>
						{/if}
						<div class="row-actions">
							<button type="button" class="ghost" onclick={() => (step = 'basics')}>Back</button>
							<button type="submit" class="primary">Continue</button>
						</div>
					</form>
				{:else if step === 'banking'}
					<!--
				novalidate: the account fields carry `required`, but once the host has
				saved an account the form is legitimately empty — native constraint
				validation would block "Preview page" before goPreview2 could see the
				saved list. readAccountForm() does the real validation with better
				messages either way.
			-->
					<form class="card" novalidate onsubmit={goPreview2}>
						<h2>Where should donors send money?</h2>
						<p class="step-lede">
							Donors see these details only after they start chipping in — never on your public
							campaign page, and never in a WhatsApp link preview. ChipIn never touches this money;
							donors send it straight to you. Add every account you can receive on — when a donor
							banks where you do, their transfer usually lands the same day instead of taking days.
						</p>

						{#if accounts.length > 0}
							<ul class="account-list" aria-label="Accounts donors can send to">
								{#each accounts as account, index (index)}
									{@const bank = getBank(account.bankId)}
									<li>
										{#if bank}
											<BankMark {bank} size="sm" />
										{/if}
										<div class="account-text">
											<strong>{bank?.shortName ?? account.bankId}</strong>
											<span>{account.accountName} · {account.handle || account.accountNumber}</span>
										</div>
										<button type="button" class="remove" onclick={() => removeAccount(index)}>
											Remove
										</button>
									</li>
								{/each}
							</ul>
						{/if}

						<fieldset>
							<legend id="receiving-bank-label">Your bank or wallet</legend>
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
								<input type="text" bind:value={handle} placeholder="What donors send to" required />
							</Field>
						{:else}
							<Field label="Account number">
								<input type="text" inputmode="numeric" bind:value={accountNumber} required />
							</Field>
							<Field label="Branch (optional)">
								<input type="text" bind:value={branch} placeholder="Where the account is held" />
							</Field>
						{/if}

						<button type="button" class="add-account" onclick={addAccount}>
							Save this account · add another
						</button>

						<p class="gate-warning">
							<strong>Prototype only.</strong> Use fictional details. This build stores campaigns in your
							browser and has no server, no encryption at rest, and no access controls. Do not enter a
							real account number until the disclosure decision in the threat model is closed.
						</p>

						{#if error}
							<p class="error" role="alert">{error}</p>
						{/if}
						<div class="row-actions">
							<button type="button" class="ghost" onclick={() => (step = 'story')}>Back</button>
							<button type="submit" class="primary">Preview page</button>
						</div>
					</form>
				{:else if step === 'preview'}
					<section class="card">
						<h2>Looking good?</h2>
						{#if live}
							<p>
								Submit your campaign for review. ChipIn checks every campaign and its bank details
								before it goes live, usually within a day. You'll be able to share the link once
								it's approved.
							</p>
						{:else}
							<p>
								Publish a prototype page in this browser. You can share the link locally; it is not
								on a public server yet.
							</p>
						{/if}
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
							<button type="button" class="ghost" onclick={() => (step = 'banking')}
								>Edit details</button
							>
							<button
								type="button"
								class="primary"
								onclick={publish}
								disabled={publishing || (live && !attested)}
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
					<section class="card done-card">
						<StatusChip label="Submitted for review" tone="pending" />
						<h2>Thanks, your campaign is with ChipIn for review</h2>
						<p>
							We check every campaign and the accounts donors will send money to before anything
							goes public. You'll be able to share your link as soon as it's approved. Nobody can
							see it or send money to it until then.
						</p>
						<a class="primary" href={resolve('/host')}>See your campaigns</a>
					</section>
				{:else if published}
					<section class="card done-card">
						<StatusChip label="Campaign published" tone="received" />
						<h2>Your page is ready — share it</h2>
						<p>
							Same instinct as GoFundMe: get the link into WhatsApp. This prototype link works in
							this browser on this device.
						</p>
						<code class="share-url">{publishedHref}</code>
						<ShareButtons
							url={publishedHref}
							message={`${published.title}: chip in here`}
							emphasis
						/>
						<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- publishedHref comes from resolve() -->
						<a class="open-page" href={publishedHref}>Open your campaign page</a>
					</section>
				{/if}

				<aside class="preview" aria-label="Live preview">
					<p class="preview-label">Live preview</p>
					<article class="preview-card">
						<img src={cover.image} alt={cover.alt} width="640" height="360" />
						<div class="preview-body">
							<StatusChip label={category} tone="active" />
							<h3>{title.trim() || 'Your campaign title'}</h3>
							<p class="host">
								Hosted by <strong>{hostName.trim() || 'Your name'}</strong>
								· {location.trim() || 'The Bahamas'}
							</p>
							<p class="amount">
								{goalCents ? formatGoal(goalCents) : 'BSD $0'} goal{previewDeadline
									? ` · ${previewDeadline}`
									: ''}
							</p>
							<ProgressCoinBar received={0} goal={goalCents ? goalCents / 100 : 1} />
							<p class="story-preview">
								{story.trim() || 'Your story will show here as you write it.'}
							</p>
							<span class="fake-cta">Chip in now</span>
						</div>
					</article>
					{#if live}
						<p class="disclosure">Illustrative photo. Choose the one that fits your cause.</p>
					{:else}
						<p class="disclosure">{PROTOTYPE_PHOTO_DISCLOSURE}</p>
					{/if}
				</aside>
			</div>
		{/if}
	{/if}
</main>

<dialog
	bind:this={leaveDialog}
	class="leave"
	aria-labelledby="leave-title"
	onclose={() => (pendingLeave = null)}
>
	<div class="leave-body">
		<span class="leave-art"><CauseArt cause={category} /></span>
		<h2 id="leave-title">Leave your campaign?</h2>
		<p>You haven't submitted it yet. If you leave now, what you've written will be lost.</p>
		<button type="button" class="keep" onclick={keepEditing}>Keep editing</button>
		<button type="button" class="discard" onclick={discard}>Discard and leave</button>
	</div>
</dialog>

<SiteFooter />

<style>
	.prototype-banner {
		display: flex;
		flex-wrap: wrap;
		min-height: 40px;
		align-items: center;
		justify-content: center;
		gap: var(--space-2);
		padding: var(--space-2) var(--space-4);
		background: var(--gold-tint);
		font-size: var(--text-sm);
		text-align: center;
	}

	.prototype-banner strong {
		font-family: var(--font-display);
	}

	/* .shell supplies the gutters; the cap keeps the two-column flow from
	   stretching into a wall of form on a wide monitor. */
	main {
		max-width: 1100px;
		margin-inline: auto;
		padding-block: var(--space-7) var(--space-9);
	}

	h1 {
		margin: 0 0 var(--space-4);
	}

	.lede {
		max-width: 58ch;
		margin: 0 0 var(--space-6);
		color: var(--ink-60);
		font-size: var(--text-lg);
	}

	/* The flow's header: the cause you picked, and a five-segment progress bar. */
	.flow-head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3);
		margin-bottom: var(--space-3);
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
		background: var(--surface);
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

	.mini-art {
		width: 48px;
		height: 34px;
		overflow: hidden;
		border-radius: var(--radius-full);
	}

	.change {
		color: var(--aqua-deep);
		font-weight: 600;
	}

	.step-count {
		margin: 0;
		color: var(--ink-60);
		font-size: var(--text-sm);
		font-weight: 600;
	}

	.steps {
		display: grid;
		grid-template-columns: repeat(5, minmax(0, 1fr));
		gap: 6px;
		padding: 0;
		margin: 0 0 var(--space-6);
		list-style: none;
		font-size: var(--text-xs);
		font-weight: 700;
	}

	.steps li {
		display: grid;
		gap: 6px;
		color: var(--ink-60);
	}

	.steps .bar {
		height: 6px;
		border-radius: var(--radius-full);
		background: var(--paper-2);
		transition: background-color var(--dur-slow) var(--ease);
	}

	.steps li.done .bar {
		background: var(--aqua);
	}

	.steps li.current .bar {
		background: linear-gradient(90deg, var(--aqua) 50%, var(--gold) 50%);
	}

	.steps li.current {
		color: var(--ink);
	}

	@media (max-width: 520px) {
		.steps .name {
			display: none;
		}

		.steps li.current .name {
			display: block;
		}

		.steps li.current {
			grid-column: span 1;
		}
	}

	/* Step one: the cause cards. */
	.cause-grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 300px), 1fr));
		gap: var(--space-3);
		margin: 0 0 var(--space-5);
		padding: 0;
		list-style: none;
	}

	.cause-grid li {
		animation: rise 480ms cubic-bezier(0.16, 1, 0.3, 1) both;
		animation-delay: calc(var(--i) * 55ms);
	}

	@keyframes rise {
		from {
			opacity: 0;
			transform: translateY(16px);
		}
	}

	.cause-card {
		display: grid;
		width: 100%;
		height: 100%;
		grid-template-columns: 112px minmax(0, 1fr) auto;
		align-items: center;
		gap: var(--space-4);
		padding: 10px var(--space-4) 10px 10px;
		border: 1.5px solid var(--line);
		border-radius: 22px;
		color: var(--ink);
		background: var(--surface);
		font: inherit;
		text-align: left;
		cursor: pointer;
		transition:
			border-color var(--dur-fast) var(--ease),
			box-shadow var(--dur-fast) var(--ease),
			transform var(--dur-fast) var(--ease);
	}

	.cause-card:hover {
		border-color: var(--aqua-deep);
		box-shadow: 0 10px 28px rgb(12 27 26 / 10%);
		transform: translateY(-2px);
	}

	.cause-card.chosen {
		border-color: var(--aqua-deep);
		box-shadow: 0 0 0 3px var(--aqua-tint);
	}

	.cause-art {
		width: 112px;
		height: 80px;
		overflow: hidden;
		border-radius: 14px;
	}

	.cause-text {
		display: grid;
		gap: 4px;
	}

	.cause-text strong {
		font-family: var(--font-display);
		font-size: var(--text-lg);
		line-height: 1.15;
	}

	.cause-text span {
		color: var(--ink-60);
		font-size: var(--text-sm);
		line-height: 1.35;
	}

	.arrow {
		display: grid;
		width: 36px;
		height: 36px;
		place-items: center;
		border-radius: 50%;
		background: var(--paper-2);
		transition: background-color var(--dur-fast) var(--ease);
	}

	.arrow svg {
		width: 18px;
		height: 18px;
		fill: none;
		stroke: var(--ink);
		stroke-linecap: round;
		stroke-linejoin: round;
		stroke-width: 2.2;
	}

	.cause-card:hover .arrow {
		background: var(--gold);
	}

	@media (min-width: 720px) {
		.cause-grid {
			grid-template-columns: repeat(3, minmax(0, 1fr));
		}

		.cause-card {
			grid-template-columns: 1fr;
			align-content: start;
			gap: var(--space-3);
			padding: 10px 10px var(--space-4);
		}

		.cause-art {
			width: 100%;
			height: auto;
			aspect-ratio: 160 / 112;
		}

		.cause-text {
			padding: 0 6px;
		}

		.arrow {
			display: none;
		}
	}

	.free-note {
		display: flex;
		align-items: center;
		gap: 10px;
		margin: 0;
		color: var(--ink-60);
		font-size: var(--text-sm);
	}

	.free-note .dot {
		width: 10px;
		height: 10px;
		flex: none;
		border-radius: 50%;
		background: var(--gold);
	}

	.prompts {
		padding: var(--space-3) var(--space-4);
		border-radius: 14px;
		background: var(--gold-tint);
		font-size: var(--text-sm);
	}

	.prompts p {
		margin: 0 0 6px;
		font-weight: 700;
	}

	.prompts ul {
		display: grid;
		gap: 4px;
		margin: 0;
		padding-left: 1.2em;
	}

	/* "Leave your campaign?" */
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
		background: rgb(12 27 26 / 55%);
	}

	@keyframes pop {
		from {
			opacity: 0;
			transform: scale(0.94) translateY(10px);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.leave[open],
		.cause-grid li {
			animation: none;
		}
	}

	.leave-body {
		display: grid;
		gap: 10px;
		padding: 0 0 20px;
		text-align: center;
	}

	.leave-art {
		display: block;
		height: 120px;
		overflow: hidden;
		border-radius: 24px 24px 0 0;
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
		border-radius: 14px;
		font: inherit;
		font-weight: 800;
		cursor: pointer;
		transition:
			background-color var(--dur-fast) var(--ease),
			border-color var(--dur-fast) var(--ease),
			color var(--dur-fast) var(--ease);
	}

	.keep {
		border: 0;
		color: var(--paper);
		background: var(--aqua-deep);
	}

	.keep:hover {
		background: var(--ink);
	}

	.discard {
		border: 1.5px solid var(--line);
		color: var(--status-dispute);
		background: var(--surface);
	}

	.discard:hover {
		border-color: var(--status-dispute);
		background: #fbeeee;
	}

	.done-card h2 {
		margin-top: var(--space-4);
	}

	.share-url {
		display: block;
		margin: var(--space-4) 0;
		padding: var(--space-3);
		border-radius: var(--radius-sm);
		background: var(--gold-tint);
		font-family: var(--font-mono);
		font-size: var(--text-sm);
		word-break: break-all;
	}

	.open-page {
		display: grid;
		min-height: 52px;
		margin-top: var(--space-4);
		place-items: center;
		border-radius: var(--radius-md);
		color: var(--ink);
		background: var(--paper-2);
		font-weight: 700;
		text-decoration: none;
	}

	.layout {
		display: grid;
		gap: var(--space-6);
	}

	.preview-card {
		border: 1px solid var(--line);
		border-radius: var(--radius-md);
		background: var(--surface);
		box-shadow: var(--shadow-raise);
	}

	/* Each step is a form, so the card spaces its own fields rather than every
	   field carrying a trailing margin. */
	form.card {
		display: grid;
		gap: var(--space-4);
		align-content: start;
	}

	.card h2 {
		margin: 0;
	}

	fieldset {
		display: grid;
		gap: var(--space-2);
		border: 0;
		padding: 0;
		font-size: var(--text-sm);
		font-weight: 600;
	}

	/* `fieldset` is deliberately bold for its legend, but the disclosure under
	   the covers is fine print and must match the footer's weight. */
	fieldset .disclosure {
		margin-top: var(--space-1);
		font-weight: 400;
	}

	textarea {
		min-height: 160px;
		resize: vertical;
	}

	.attest {
		display: flex;
		align-items: start;
		gap: var(--space-3);
		padding: var(--space-4);
		border: 1px solid var(--border);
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

	.step-lede {
		margin: 0 0 var(--space-4);
		color: var(--ink-60);
		font-size: var(--text-sm);
	}

	.account-list {
		display: grid;
		gap: var(--space-2);
		margin: 0 0 var(--space-2);
		padding: 0;
		list-style: none;
	}

	.account-list li {
		display: flex;
		align-items: center;
		gap: var(--space-3);
		padding: var(--space-3);
		border: 1px solid var(--line);
		border-radius: var(--radius-sm);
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
		min-height: 40px;
		padding: 0 var(--space-3);
		border: 1px solid var(--line);
		border-radius: var(--radius-sm);
		background: transparent;
		color: var(--ink-60);
		font-size: var(--text-xs);
		font-weight: 700;
		cursor: pointer;
	}

	.add-account {
		min-height: 48px;
		border: 1px dashed var(--ink);
		border-radius: var(--radius-sm);
		background: transparent;
		color: var(--ink);
		font-size: var(--text-sm);
		font-weight: 700;
		cursor: pointer;
	}

	.gate-warning {
		margin: var(--space-2) 0 0;
		padding: var(--space-3);
		border-radius: var(--radius-sm);
		background: var(--gold-tint);
		color: var(--ink-60);
		font-size: var(--text-sm);
	}

	.covers {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: var(--space-3);
	}

	.cover-option {
		position: relative;
		margin: 0;
		cursor: pointer;
	}

	.cover-option input {
		position: absolute;
		inset: 0;
		opacity: 0;
	}

	.cover-option img {
		width: 100%;
		aspect-ratio: 16 / 10;
		border: 2px solid var(--line);
		border-radius: var(--radius-sm);
		object-fit: cover;
	}

	.cover-option:has(input:checked) img {
		border-color: var(--aqua-deep);
		box-shadow: 0 0 0 2px var(--aqua-tint);
	}

	.row-actions {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: var(--space-3);
	}

	.error {
		margin: 0 0 var(--space-4);
		color: var(--status-dispute);
		font-size: var(--text-sm);
		font-weight: 600;
	}

	.preview-label {
		margin: 0 0 var(--space-3);
		color: var(--ink-60);
		font-size: var(--text-sm);
		font-weight: 700;
	}

	/* The disclosure sits below the card, so it needs the same gap the label
	   takes above it. */
	.preview .disclosure {
		margin-top: var(--space-3);
	}

	.preview-card {
		overflow: hidden;
	}

	.preview-card img {
		width: 100%;
		aspect-ratio: 16 / 9;
		object-fit: cover;
	}

	.preview-body {
		padding: var(--space-5);
	}

	.preview-body h3 {
		margin: var(--space-3) 0;
		font-size: var(--text-xl);
	}

	.host,
	.story-preview {
		color: var(--ink-60);
		font-size: var(--text-sm);
	}

	.amount {
		margin: var(--space-4) 0 var(--space-2);
		font-family: var(--font-display);
		font-size: var(--text-lg);
		font-weight: 700;
	}

	.fake-cta {
		display: grid;
		min-height: 48px;
		margin-top: var(--space-4);
		place-items: center;
		border-radius: var(--radius-md);
		color: white;
		background: var(--aqua-deep);
		font-weight: 700;
	}

	@media (min-width: 1000px) {
		.layout {
			grid-template-columns: minmax(0, 1fr) minmax(280px, 0.9fr);
			align-items: start;
		}

		.preview {
			position: sticky;
			top: var(--space-4);
		}
	}
</style>
