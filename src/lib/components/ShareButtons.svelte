<script lang="ts">
	/**
	 * Share on WhatsApp and Facebook, the two places Bahamians pass a
	 * fundraiser around, plus a quiet "Copy link" for everywhere else.
	 *
	 * The logos come from Simple Icons (CC0) and are used only to name the
	 * service the button opens, in each brand's own colour. The buttons keep
	 * ChipIn's shape and hover, so they belong to the page rather than to the
	 * two apps.
	 */
	import { browser } from '$app/env';
	import { siFacebook, siWhatsapp } from 'simple-icons';
	import { absoluteUrl, facebookHref, whatsappHref } from '#lib/share.ts';

	let {
		/** A site path ("/c/choir-trip") or a full URL. */
		url,
		/** What goes before the link in the WhatsApp message. */
		message = '',
		/** Fill the WhatsApp button, for screens where sharing is the main action. */
		emphasis = false,
		showCopy = true,
		/** 'inline' places WhatsApp, Facebook, and Copy link on one aligned row. */
		layout = 'stacked',
		/** Optional callback fired when the visitor clicks a share option or copies the link. */
		onshare
	}: {
		url: string;
		message?: string;
		emphasis?: boolean;
		showCopy?: boolean;
		layout?: 'stacked' | 'inline';
		onshare?: () => void;
	} = $props();

	const full = $derived(browser ? absoluteUrl(url, window.location.origin) : url);
	const wa = $derived(whatsappHref(message, full));
	const fb = $derived(facebookHref(full));

	let copied = $state(false);
	let copyNote = $state('');

	async function copy() {
		onshare?.();
		try {
			await navigator.clipboard.writeText(full);
			copied = true;
			copyNote = 'Link copied.';
			setTimeout(() => (copied = false), 2000);
		} catch {
			copyNote = full;
		}
	}
</script>

<div class="share" class:inline={layout === 'inline'}>
	<div class="pair" class:emphasis>
		<!-- eslint-disable svelte/no-navigation-without-resolve -- external share links -->

		<a
			class="btn whatsapp"
			href={wa}
			target="_blank"
			rel="noopener noreferrer"
			onclick={() => onshare?.()}
		>
			<svg viewBox="0 0 24 24" aria-hidden="true"><path d={siWhatsapp.path}></path></svg>
			<span>WhatsApp</span>
			<span class="visually-hidden">(opens WhatsApp)</span>
		</a>

		<a
			class="btn facebook"
			href={fb}
			target="_blank"
			rel="noopener noreferrer"
			onclick={() => onshare?.()}
		>
			<svg viewBox="0 0 24 24" aria-hidden="true"><path d={siFacebook.path}></path></svg>
			<span>Facebook</span>
			<span class="visually-hidden">(opens Facebook)</span>
		</a>
		<!-- eslint-enable svelte/no-navigation-without-resolve -->

		{#if layout === 'inline' && showCopy}
			<button type="button" class="btn copy-btn" onclick={copy}>
				<svg class="link-icon" viewBox="0 0 24 24" aria-hidden="true">
					<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
					<path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
				</svg>
				<span>{copied ? 'Copied!' : 'Copy link'}</span>
			</button>
		{/if}
	</div>
	{#if showCopy && layout === 'stacked'}
		<button type="button" class="copy" onclick={copy}>{copied ? 'Copied' : 'Copy link'}</button>
	{/if}
	{#if showCopy}
		{#if copyNote && !copied}<p class="note" role="status">{copyNote}</p>{/if}
		{#if copied}<span class="visually-hidden" role="status">{copyNote}</span>{/if}
	{/if}
</div>

<style>
	.share {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		justify-items: center;
		gap: var(--space-1);
		min-width: 0;
	}

	.share.inline {
		justify-items: stretch;
	}

	.pair {
		display: grid;
		width: 100%;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: var(--space-2);
	}

	.share.inline .pair {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}

	.share.inline .btn {
		flex: 1 1 auto;
		border-radius: var(--radius-full);
		padding: 0 16px;
	}

	.btn {
		display: inline-flex;
		min-width: 0;
		min-height: var(--control-md);
		align-items: center;
		justify-content: center;
		gap: 6px;
		padding: 0 var(--space-3);
		border: 1px solid var(--border-strong);
		border-radius: var(--radius-md);
		color: var(--ink);
		background: var(--surface);
		font: inherit;
		font-size: var(--text-sm);
		font-weight: 700;
		text-decoration: none;
		white-space: nowrap;
		cursor: pointer;
		transition:
			background-color var(--dur-fast) var(--ease),
			border-color var(--dur-fast) var(--ease),
			transform var(--dur-fast) var(--ease);
	}

	/* ChipIn's own hover, the same as every secondary button on the site. */
	.btn:hover {
		border-color: var(--ink-60);
		background: var(--paper-2);
	}

	.btn:active {
		transform: translateY(1px);
	}

	svg {
		width: 18px;
		height: 18px;
		flex: none;
	}

	.whatsapp svg {
		fill: #25d366;
	}

	.facebook svg {
		fill: #0866ff;
	}

	.link-icon {
		fill: none;
		stroke: var(--aqua-deep);
		stroke-width: 2;
		stroke-linecap: round;
		stroke-linejoin: round;
	}

	/* Where sharing is the point (the thank-you screen), WhatsApp leads. */
	.emphasis .whatsapp {
		border-color: var(--aqua-deep);
		color: white;
		background: var(--aqua-deep);
	}

	.emphasis .whatsapp svg {
		fill: white;
	}

	.emphasis .whatsapp:hover {
		border-color: var(--aqua-press);
		background: var(--aqua-press);
	}

	.emphasis .btn {
		min-height: var(--control-lg);
		font-size: var(--text-base);
	}

	.copy {
		min-height: var(--control-md);
		padding: 0 var(--space-2);
		border: 0;
		color: var(--aqua-deep);
		background: none;
		font-size: var(--text-sm);
		font-weight: 600;
		cursor: pointer;
	}

	.copy:hover {
		color: var(--ink);
		text-decoration: underline;
		text-decoration-color: var(--gold);
		text-decoration-thickness: 2px;
	}

	.note {
		margin: 0;
		color: var(--ink-60);
		font-size: var(--text-xs);
		overflow-wrap: anywhere;
		text-align: center;
	}
</style>
