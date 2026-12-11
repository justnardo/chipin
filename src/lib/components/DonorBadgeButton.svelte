<script lang="ts">
	/**
	 * One-tap "Share that you chipped in" Story/Status badge button for donors.
	 */
	import { makeDonorBadgeImage, type DonorBadgeInput } from '#lib/donorBadge.ts';
	import { shareOrDownload } from '#lib/statusImage.ts';

	let {
		input,
		fileName = 'i-chipped-in.png'
	}: {
		input: () => DonorBadgeInput;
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
			const blob = await makeDonorBadgeImage(data);
			if (preview) URL.revokeObjectURL(preview);
			preview = URL.createObjectURL(blob);
			const how = await shareOrDownload(
				blob,
				fileName,
				`I just chipped in for ${data.title}! Join me: ${data.link}`
			);
			note =
				how === 'downloaded'
					? 'Badge saved! Post it to your WhatsApp Status or Story (your gift amount stays private).'
					: 'Pick WhatsApp Status or your Story to share!';
		} catch {
			note = 'Could not create the badge on this device.';
		} finally {
			busy = false;
		}
	}

	$effect(() => () => {
		if (preview) URL.revokeObjectURL(preview);
	});
</script>

<div class="badge-wrap">
	<button type="button" class="badge-btn" onclick={make} disabled={busy}>
		<svg viewBox="0 0 24 24" aria-hidden="true">
			<path d="M12 3l2.4 5.2 5.6.7-4.2 3.8 1.1 5.6L12 15.6 7.1 18.3l1.1-5.6L4 8.9l5.6-.7L12 3Z" />
		</svg>
		{busy ? 'Creating your badge…' : 'Share “I just chipped in” badge'}
	</button>
	<p class="privacy-hint">Your gift amount is never shown on the image.</p>
	{#if preview}
		<img src={preview} alt="Preview of your I just chipped in badge" width="108" height="192" />
	{/if}
	{#if note}<p class="note" role="status">{note}</p>{/if}
</div>

<style>
	.badge-wrap {
		display: grid;
		justify-items: center;
		gap: 8px;
		margin-top: var(--space-3);
	}

	.badge-btn {
		display: inline-flex;
		min-height: 46px;
		align-items: center;
		justify-content: center;
		gap: 8px;
		padding: 0 22px;
		border: 1.5px solid var(--aqua);
		border-radius: var(--radius-full);
		background: var(--aqua-tint);
		color: var(--aqua-deep);
		font: inherit;
		font-size: var(--text-sm);
		font-weight: 800;
		cursor: pointer;
		transition:
			background-color var(--dur-fast) var(--ease),
			color var(--dur-fast) var(--ease);
	}

	.badge-btn:hover:not(:disabled) {
		background: var(--aqua-deep);
		color: #fff;
	}

	.badge-btn:disabled {
		opacity: 0.6;
		cursor: default;
	}

	svg {
		width: 18px;
		height: 18px;
		fill: none;
		stroke: currentColor;
		stroke-width: 2;
		stroke-linejoin: round;
	}

	.privacy-hint {
		margin: 0;
		color: var(--ink-60);
		font-size: var(--text-xs);
	}

	img {
		width: 108px;
		height: 192px;
		border: 1px solid var(--line);
		border-radius: var(--radius-sm);
		object-fit: cover;
		box-shadow: var(--shadow-md);
	}

	.note {
		margin: 0;
		color: var(--status-received);
		font-size: var(--text-xs);
		font-weight: 600;
		text-align: center;
	}
</style>
