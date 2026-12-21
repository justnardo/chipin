<script lang="ts">
	/**
	 * The host's own profile: photo, name, two lines about them, and whether
	 * they are a person or a group. What donors see on every campaign page and on
	 * the public profile at /h/<id>.
	 *
	 * The photo is optional on purpose. Without one, ChipIn draws warm initials,
	 * so nobody is pressured into posting a picture of themselves to raise money.
	 */
	import { resolve } from '$app/paths';
	import Avatar from '#lib/components/Avatar.svelte';
	import Field from '#lib/components/Field.svelte';
	import { CATEGORIES } from '#lib/categories.ts';
	import {
		BIO_MAX,
		CAUSE_TAGS_MAX,
		TAGLINE_MAX,
		cleanHandle,
		removeMyPhoto,
		saveMyProfile,
		setMyPhoto,
		type HostKind,
		type Socials
	} from '#lib/data/index.ts';
	import { refreshSession, session } from '#lib/session.svelte.ts';

	const me = $derived(session.me);

	let editing = $state(false);
	let name = $state('');
	let bio = $state('');
	let kind = $state<HostKind>('person');
	let tagline = $state('');
	let causeTags = $state<string[]>([]);
	let socials = $state<Socials>({ instagram: '', facebook: '', tiktok: '', website: '' });

	function toggleCause(id: string) {
		if (causeTags.includes(id)) causeTags = causeTags.filter((t) => t !== id);
		else if (causeTags.length < CAUSE_TAGS_MAX) causeTags = [...causeTags, id];
	}
	let saving = $state(false);
	let photoBusy = $state(false);
	let error = $state('');
	let notice = $state('');
	let fileInput = $state<HTMLInputElement | null>(null);

	function startEditing() {
		if (!me) return;
		name = me.displayName;
		bio = me.bio;
		kind = me.kind;
		tagline = me.tagline;
		causeTags = [...me.causeTags];
		socials = { ...me.socials };
		error = '';
		notice = '';
		editing = true;
	}

	async function save(event: SubmitEvent) {
		event.preventDefault();
		if (saving) return;
		saving = true;
		error = await saveMyProfile({
			displayName: name,
			bio,
			kind,
			tagline,
			causeTags,
			socials: {
				instagram: cleanHandle('instagram', socials.instagram),
				facebook: cleanHandle('facebook', socials.facebook),
				tiktok: cleanHandle('tiktok', socials.tiktok),
				website: cleanHandle('website', socials.website)
			}
		});
		saving = false;
		if (error) return;
		await refreshSession();
		editing = false;
		notice = 'Profile saved.';
	}

	async function onPhoto(event: Event) {
		const input = event.currentTarget as HTMLInputElement;
		const file = input.files?.[0];
		input.value = '';
		if (!file || !me) return;
		photoBusy = true;
		error = '';
		notice = '';
		error = await setMyPhoto(file, me.avatarPath);
		photoBusy = false;
		if (error) return;
		await refreshSession();
		notice = 'Photo updated.';
	}

	async function clearPhoto() {
		if (!me || photoBusy) return;
		photoBusy = true;
		error = await removeMyPhoto(me.avatarPath);
		photoBusy = false;
		if (error) return;
		await refreshSession();
		notice = 'Photo removed. Donors will see your initials.';
	}
</script>

{#if me}
	<section class="card profile" id="profile" aria-labelledby="profile-heading">
		<div class="who">
			<div class="face">
				<Avatar
					name={me.displayName}
					src={me.avatarUrl}
					kind={me.kind}
					verified={me.verified}
					surface="var(--surface)"
					size={88}
				/>
				<button
					type="button"
					class="camera"
					onclick={() => fileInput?.click()}
					disabled={photoBusy}
				>
					<svg viewBox="0 0 24 24" aria-hidden="true"
						><path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.5" /></svg
					>
					<span class="visually-hidden">{me.avatarUrl ? 'Change photo' : 'Add a photo'}</span>
				</button>
			</div>
			<div class="text">
				<p class="eyebrow">Your profile</p>
				<h2 id="profile-heading">{me.displayName}</h2>
				<p class="sub">
					{me.kind === 'organisation' ? 'Community group' : 'Person'}
					{#if me.verified}· <strong class="ok">Verified host</strong>{/if}
				</p>
				{#if me.bio}
					<p class="bio">{me.bio}</p>
				{:else if !editing}
					<p class="bio empty">
						Add two lines about who you are. Donors give more readily when they know who is asking.
					</p>
				{/if}
			</div>
		</div>

		<input
			bind:this={fileInput}
			class="visually-hidden"
			type="file"
			accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
			onchange={onPhoto}
			tabindex="-1"
			aria-hidden="true"
		/>

		<div class="photo-actions">
			<button
				type="button"
				class="ghost small"
				onclick={() => fileInput?.click()}
				disabled={photoBusy}
			>
				{photoBusy ? 'Working…' : me.avatarUrl ? 'Change photo' : 'Add a photo'}
			</button>
			{#if me.avatarUrl}
				<button type="button" class="text-button" onclick={clearPhoto} disabled={photoBusy}
					>Use initials instead</button
				>
			{/if}
			{#if !editing}
				<button type="button" class="text-button" onclick={startEditing}>Edit details</button>
			{/if}
			{#if me.liveCampaigns > 0}
				<a class="text-button" href={resolve('/h/[id]', { id: me.id })}>See your public profile</a>
			{/if}
		</div>

		{#if editing}
			<form class="edit" onsubmit={save}>
				<Field label="Name donors see">
					<input type="text" bind:value={name} maxlength="80" required autocomplete="name" />
				</Field>
				<fieldset class="kind">
					<legend>You are</legend>
					<label class:on={kind === 'person'}>
						<input type="radio" bind:group={kind} value="person" /> A person
					</label>
					<label class:on={kind === 'organisation'}>
						<input type="radio" bind:group={kind} value="organisation" /> A church, school or group
					</label>
				</fieldset>
				<Field label="About you" hint={`${bio.trim().length} of ${BIO_MAX} characters`}>
					<textarea
						bind:value={bio}
						rows="3"
						maxlength={BIO_MAX}
						placeholder="We’re neighbours in Bain Town running a Saturday reading circle for children."
					></textarea>
				</Field>
				<Field
					label="What you care about"
					hint={`One line under your name. ${tagline.trim().length} of ${TAGLINE_MAX}`}
				>
					<input
						type="text"
						bind:value={tagline}
						maxlength={TAGLINE_MAX}
						placeholder="Books for every child in Bain Town."
					/>
				</Field>
				<fieldset class="causes">
					<legend>Your causes <span>(pick up to {CAUSE_TAGS_MAX})</span></legend>
					<div class="chips">
						{#each CATEGORIES as c (c.id)}
							<button
								type="button"
								class="chip"
								class:on={causeTags.includes(c.id)}
								aria-pressed={causeTags.includes(c.id)}
								disabled={!causeTags.includes(c.id) && causeTags.length >= CAUSE_TAGS_MAX}
								onclick={() => toggleCause(c.id)}>{c.label}</button
							>
						{/each}
					</div>
				</fieldset>
				<fieldset class="socials">
					<legend>Where people can find you <span>(optional)</span></legend>
					<p class="hint">
						Links help donors check you are who you say. Paste a link or type your name.
					</p>
					<div class="social-grid">
						<Field label="Instagram">
							<input type="text" bind:value={socials.instagram} placeholder="@yourname" />
						</Field>
						<Field label="Facebook page">
							<input type="text" bind:value={socials.facebook} placeholder="YourPageName" />
						</Field>
						<Field label="TikTok">
							<input type="text" bind:value={socials.tiktok} placeholder="@yourname" />
						</Field>
						<Field label="Website">
							<input
								type="url"
								bind:value={socials.website}
								placeholder="https://example.com"
								inputmode="url"
							/>
						</Field>
					</div>
				</fieldset>
				<div class="edit-actions">
					<button type="submit" class="primary" disabled={saving}
						>{saving ? 'Saving…' : 'Save profile'}</button
					>
					<button type="button" class="ghost" onclick={() => (editing = false)}>Cancel</button>
				</div>
			</form>
		{/if}

		{#if error}<p class="error" role="alert">{error}</p>{/if}
		{#if notice}<p class="notice" role="status">{notice}</p>{/if}
		<p class="fine">
			Photos are shrunk and stripped of location data before upload. Anyone can see your profile
			once a campaign of yours is live.
		</p>
	</section>
{/if}

<style>
	.profile {
		display: grid;
		gap: var(--space-4);
		padding: var(--space-5);
		border-radius: var(--radius-lg);
	}

	.who {
		display: flex;
		align-items: center;
		gap: var(--space-5);
	}

	.face {
		position: relative;
		flex: none;
	}

	.camera {
		position: absolute;
		right: -6px;
		bottom: -4px;
		display: grid;
		width: 36px;
		height: 36px;
		place-items: center;
		border: 2px solid var(--surface);
		border-radius: 50%;
		background: var(--aqua-deep);
		cursor: pointer;
		transition: background-color var(--dur-fast) var(--ease);
	}

	.camera:hover:not(:disabled) {
		background: var(--aqua-press);
	}

	.camera svg {
		width: 18px;
		height: 18px;
		fill: none;
		stroke: white;
		stroke-linejoin: round;
		stroke-width: 1.8;
	}

	.text {
		min-width: 0;
	}

	h2 {
		margin: 0;
		overflow-wrap: anywhere;
	}

	.sub {
		margin: 2px 0 0;
		color: var(--ink-60);
		font-size: var(--text-sm);
	}

	.ok {
		color: var(--aqua-deep);
	}

	.causes,
	.socials {
		display: grid;
		gap: var(--space-2);
		margin: 0;
		padding: 0;
		border: 0;
	}

	.causes legend,
	.socials legend {
		margin-bottom: var(--space-2);
		font-size: var(--text-sm);
		font-weight: 700;
	}

	.causes legend span,
	.socials legend span,
	.hint {
		color: var(--ink-60);
		font-weight: 500;
	}

	.hint {
		margin: 0;
		font-size: var(--text-sm);
	}

	.chips {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}

	.chip {
		min-height: 38px;
		padding: 0 14px;
		border: 1.5px solid var(--line);
		border-radius: var(--radius-full);
		color: var(--ink);
		background: var(--surface);
		font: inherit;
		font-size: var(--text-sm);
		font-weight: 600;
		cursor: pointer;
		transition:
			border-color var(--dur-fast) var(--ease),
			background-color var(--dur-fast) var(--ease);
	}

	.chip:hover:not(:disabled) {
		border-color: var(--aqua-deep);
		background: var(--aqua-tint);
	}

	.chip.on {
		border-color: var(--aqua-deep);
		color: var(--aqua-deep);
		background: var(--aqua-tint);
		font-weight: 800;
	}

	.chip:disabled {
		opacity: 0.45;
		cursor: not-allowed;
	}

	.social-grid {
		display: grid;
		gap: var(--space-3);
	}

	@media (min-width: 640px) {
		.social-grid {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}

	.bio {
		margin: var(--space-2) 0 0;
		white-space: pre-line;
	}

	.bio.empty {
		color: var(--ink-60);
		font-size: var(--text-sm);
	}

	.photo-actions {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2) var(--space-4);
	}

	.small {
		min-height: var(--control-md);
		padding-inline: var(--space-4);
		font-size: var(--text-sm);
	}

	.text-button {
		display: inline-flex;
		min-height: var(--control-md);
		align-items: center;
		padding: 0;
		border: 0;
		color: var(--aqua-deep);
		background: none;
		font-size: var(--text-sm);
		font-weight: 600;
		text-decoration: underline;
		text-decoration-color: transparent;
		text-decoration-thickness: 2px;
		cursor: pointer;
	}

	.text-button:hover:not(:disabled) {
		color: var(--ink);
		text-decoration-color: var(--gold);
	}

	.edit {
		display: grid;
		gap: var(--space-4);
		padding-top: var(--space-4);
		border-top: 1px solid var(--line);
	}

	.kind {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
		margin: 0;
		padding: 0;
		border: 0;
	}

	.kind legend {
		margin-bottom: var(--space-2);
		font-size: var(--text-sm);
		font-weight: 600;
	}

	.kind label {
		display: inline-flex;
		min-height: var(--control-md);
		align-items: center;
		gap: var(--space-2);
		padding: 0 var(--space-4);
		border: 1.5px solid var(--line);
		border-radius: var(--radius-full);
		font-size: var(--text-sm);
		font-weight: 600;
		cursor: pointer;
		transition:
			border-color var(--dur-fast) var(--ease),
			background-color var(--dur-fast) var(--ease);
	}

	.kind label:hover {
		border-color: var(--aqua-deep);
	}

	.kind label.on {
		border-color: var(--aqua-deep);
		color: var(--aqua-deep);
		background: var(--aqua-tint);
	}

	.kind input {
		accent-color: var(--aqua-deep);
	}

	.edit-actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-3);
	}

	.error {
		margin: 0;
		color: var(--status-dispute);
		font-size: var(--text-sm);
	}

	.notice {
		margin: 0;
		color: var(--status-received);
		font-size: var(--text-sm);
		font-weight: 600;
	}

	.fine {
		margin: 0;
		color: var(--ink-60);
		font-size: var(--text-xs);
	}

	@media (max-width: 480px) {
		.who {
			align-items: flex-start;
		}
	}
</style>
