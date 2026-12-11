<script lang="ts">
	/**
	 * One-tap printable QR code community flyer button for hosts.
	 */
	import { makeCampaignFlyer, type FlyerInput } from '#lib/flyer.ts';
	import { shareOrDownload } from '#lib/statusImage.ts';

	let {
		input,
		label = 'Download QR flyer',
		fileName = 'chipin-flyer.png'
	}: {
		input: () => FlyerInput;
		label?: string;
		fileName?: string;
	} = $props();

	let busy = $state(false);
	let note = $state('');
	let preview = $state('');

	async function make() {
		if (busy) return;
		busy = true;
		note = '';
		try {
			const data = input();
			const blob = await makeCampaignFlyer(data);
			if (preview) URL.revokeObjectURL(preview);
			preview = URL.createObjectURL(blob);
			const how = await shareOrDownload(
				blob,
				fileName,
				`${data.title} — scan to chip in: ${data.link}`
			);
			note =
				how === 'downloaded'
					? 'Flyer saved! Ready to print for community boards or share on WhatsApp.'
					: 'Ready to share or print.';
		} catch {
			note = 'Could not generate the flyer on this device.';
		} finally {
			busy = false;
		}
	}

	$effect(() => () => {
		if (preview) URL.revokeObjectURL(preview);
	});
</script>

<div class="flyer-wrap">
	<button type="button" class="flyer-btn" onclick={make} disabled={busy}>
		<svg viewBox="0 0 24 24" aria-hidden="true">
			<rect x="3" y="3" width="7" height="7" rx="1" />
			<rect x="14" y="3" width="7" height="7" rx="1" />
			<rect x="3" y="14" width="7" height="7" rx="1" />
			<path d="M14 14h3v3h-3zM19 14h2v2M14 19h2v2M19 19h2v2" />
		</svg>
		{busy ? 'Creating QR flyer…' : label}
	</button>
	{#if preview}
		<img src={preview} alt="Printable QR code flyer preview" width="124" height="175" />
	{/if}
	{#if note}<p class="note" role="status">{note}</p>{/if}
</div>

<style>
	.flyer-wrap {
		display: grid;
		justify-items: start;
		gap: var(--space-2);
	}

	.flyer-btn {
		display: inline-flex;
		min-height: var(--control-md);
		align-items: center;
		gap: 8px;
		padding: 0 18px;
		border: 1px solid var(--border-strong);
		border-radius: var(--radius-full);
		background: var(--surface);
		color: var(--ink);
		font: inherit;
		font-size: var(--text-sm);
		font-weight: 700;
		cursor: pointer;
		transition:
			border-color var(--dur-fast) var(--ease),
			background-color var(--dur-fast) var(--ease);
	}

	.flyer-btn:hover:not(:disabled) {
		border-color: var(--aqua);
		background: var(--aqua-tint);
		color: var(--aqua-deep);
	}

	.flyer-btn:disabled {
		opacity: 0.6;
		cursor: default;
	}

	svg {
		width: 18px;
		height: 18px;
		fill: none;
		stroke: currentColor;
		stroke-width: 1.8;
		stroke-linecap: round;
		stroke-linejoin: round;
	}

	img {
		width: 124px;
		height: 175px;
		border: 1px solid var(--line);
		border-radius: var(--radius-sm);
		object-fit: cover;
		box-shadow: var(--shadow-md);
	}

	.note {
		margin: 0;
		color: var(--ink-60);
		font-size: var(--text-xs);
		line-height: 1.45;
	}
</style>
