<script lang="ts">
	/**
	 * A face for anyone on ChipIn. See $lib/avatar for the rules.
	 *
	 * - `src` set: the photo, cropped to a circle. If it fails to load, the
	 *   initials take over rather than a broken-image icon.
	 * - `kind="organisation"`: a rounded square, so a church never looks like a
	 *   person.
	 * - anonymous (by kind or by a blank/"Anonymous" name): a clean minimal
	 *   person outline icon in ChipIn's calm aqua/neutral palette.
	 * - `uniform`: locks initials to ChipIn's unified aqua tint so dense lists
	 *   (like Recent Gifts) read as one calm, cohesive system.
	 * - `verified`: the gold ring. Only ID-checked hosts get it, which is why the
	 *   ring is drawn here and never left to a photo someone uploads.
	 *
	 * Decorative by default (`alt=""`): the name is almost always printed beside
	 * it. Pass `label` when the avatar stands alone.
	 */
	import { initials, isAnonymous, paletteFor, type AvatarKind } from '#lib/avatar.ts';

	let {
		name = '',
		src = '',
		kind = 'person',
		size = 40,
		verified = false,
		uniform = false,
		/**
		 * Colour of the gap between face and ring, i.e. whatever it sits on. The
		 * internal properties are prefixed (--av-*) so passing "var(--surface)"
		 * here cannot become a self-referencing custom property.
		 */
		surface = 'var(--paper)',
		label = ''
	}: {
		name?: string;
		src?: string | null;
		kind?: AvatarKind;
		size?: number;
		verified?: boolean;
		uniform?: boolean;
		surface?: string;
		label?: string;
	} = $props();

	let failed = $state(false);
	$effect(() => {
		// A new photo gets a fresh chance to load.
		void src;
		failed = false;
	});

	let anonymous = $derived(kind === 'anonymous' || (kind === 'person' && isAnonymous(name)));
	// Three letters only fit from 36px up; a small group avatar takes two.
	let letters = $derived(
		anonymous
			? ''
			: initials(name, kind === 'organisation' && size >= 36 ? 'organisation' : 'person')
	);
	let colours = $derived(uniform ? { bg: '#e6f4f2', fg: '#036d67' } : paletteFor(name));
	let showPhoto = $derived(!!src && !failed && !anonymous);
	let ring = $derived(Math.max(2, Math.round(size / 26)));
</script>

<span
	class="avatar"
	class:org={kind === 'organisation'}
	class:anon={anonymous}
	class:verified
	style:--av-size="{size}px"
	style:--av-ring="{ring}px"
	style:--av-surface={surface}
	style:--av-bg={colours.bg}
	style:--av-fg={colours.fg}
	role={label ? 'img' : undefined}
	aria-label={label || undefined}
	aria-hidden={label ? undefined : 'true'}
>
	{#if showPhoto}
		<img src={src ?? ''} alt="" loading="lazy" decoding="async" onerror={() => (failed = true)} />
	{:else if anonymous}
		<svg class="anon-icon" viewBox="0 0 24 24" aria-hidden="true">
			<circle cx="12" cy="8.5" r="3.5" />
			<path d="M5.5 19.5c.8-3.2 3.3-5 6.5-5s5.7 1.8 6.5 5" />
		</svg>
	{:else}
		<span class="letters">{letters}</span>
	{/if}
</span>

<style>
	.avatar {
		display: inline-grid;
		flex: none;
		width: var(--av-size);
		height: var(--av-size);
		place-items: center;
		overflow: hidden;
		border-radius: 50%;
		color: var(--av-fg);
		background: var(--av-bg);
		font-family: var(--font-body);
		font-size: calc(var(--av-size) * 0.36);
		font-weight: 800;
		line-height: 1;
		letter-spacing: 0.01em;
		user-select: none;
	}

	.avatar.org {
		border-radius: calc(var(--av-size) * 0.25);
		font-family: var(--font-display);
		font-size: calc(var(--av-size) * 0.3);
	}

	.avatar.verified {
		overflow: visible;
		box-shadow:
			0 0 0 var(--av-ring) var(--av-surface),
			0 0 0 calc(var(--av-ring) * 2) var(--gold);
	}

	img {
		width: 100%;
		height: 100%;
		border-radius: inherit;
		object-fit: cover;
	}

	.anon {
		border: 1px solid rgb(5 163 155 / 16%);
		background: #eef5f4;
		color: var(--aqua-deep);
	}

	.anon-icon {
		width: 52%;
		height: 52%;
		fill: none;
		stroke: currentColor;
		stroke-width: 1.9;
		stroke-linecap: round;
		stroke-linejoin: round;
	}
</style>
