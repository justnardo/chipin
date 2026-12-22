<script lang="ts">
	/**
	 * "Make a WhatsApp Status / IG Story card": draws today's progress + QR code
	 * into a 9:16 phone-sized image and hands it to the share sheet (WhatsApp →
	 * My status / Instagram Story) or downloads it directly.
	 */
	import { makeStatusImage, shareOrDownload, type StatusInput } from '#lib/statusImage.ts';

	let {
		input,
		label = 'Share Status / Story card',
		fileName = 'chipin-status.png',
		variant = 'ghost'
	}: {
		/** Built when pressed, so the numbers are current. */
		input: () => StatusInput;
		label?: string;
		fileName?: string;
		variant?: 'ghost' | 'link';
	} = $props();

	let busy = $state(false);
	let note = $state('');
	let preview = $state('');
	let lastBlob = $state<Blob | null>(null);

	async function generate(action: 'share' | 'download' | 'preview') {
		if (busy) return;
		busy = true;
		note = '';
		try {
			const data = input();
			const blob = await makeStatusImage(data);
			if (preview) URL.revokeObjectURL(preview);
			preview = URL.createObjectURL(blob);
			lastBlob = blob;

			if (action === 'preview') {
				note = 'Ready! Share directly to WhatsApp Status or Instagram Story, or save the PNG.';
			} else if (action === 'download') {
				const url = URL.createObjectURL(blob);
				const a = document.createElement('a');
				a.href = url;
				a.download = fileName;
				document.body.appendChild(a);
				a.click();
				a.remove();
				setTimeout(() => URL.revokeObjectURL(url), 2000);
				note = 'Saved PNG. Post it to your WhatsApp Status or Instagram Story from your photos.';
			} else {
				const how = await shareOrDownload(blob, fileName, `Chip in: ${data.link}`);
				note =
					how === 'downloaded'
						? 'Saved PNG. Post it to your WhatsApp Status or Instagram Story from your photos.'
						: 'Pick WhatsApp (My status) or Instagram Story.';
			}
		} catch {
			note = 'Could not make the image on this device.';
		} finally {
			busy = false;
		}
	}

	function downloadSaved() {
		if (!lastBlob) {
			void generate('download');
			return;
		}
		const url = URL.createObjectURL(lastBlob);
		const a = document.createElement('a');
		a.href = url;
		a.download = fileName;
		document.body.appendChild(a);
		a.click();
		a.remove();
		setTimeout(() => URL.revokeObjectURL(url), 2000);
		note = 'Saved PNG to your device.';
	}

	$effect(() => () => {
		if (preview) URL.revokeObjectURL(preview);
	});
</script>

<div class="status" class:compact={variant === 'link'}>
	{#if variant === 'link'}
		<button type="button" class="link" onclick={() => generate('share')} disabled={busy}>
			<svg viewBox="0 0 24 24" aria-hidden="true"
				><circle cx="12" cy="12" r="8.5" stroke-dasharray="4 2.6" /><circle
					cx="12"
					cy="12"
					r="3.2"
				/></svg
			>
			{busy ? 'Creating card…' : label}
		</button>
	{:else}
		<div class="studio">
			{#if preview}
				<div class="phone-frame">
					<img src={preview} alt="Preview of your 9:16 WhatsApp Status and Story card" />
				</div>
			{/if}
			<div class="studio-controls">
				<div class="btn-row">
					<button type="button" class="primary" onclick={() => generate('share')} disabled={busy}>
						<svg viewBox="0 0 24 24" aria-hidden="true"
							><circle cx="12" cy="12" r="8.5" stroke-dasharray="4 2.6" /><circle
								cx="12"
								cy="12"
								r="3.2"
							/></svg
						>
						{busy ? 'Creating card…' : label}
					</button>
					<button type="button" class="ghost" onclick={downloadSaved} disabled={busy}>
						Download PNG
					</button>
					{#if !preview}
						<button
							type="button"
							class="text-preview"
							onclick={() => generate('preview')}
							disabled={busy}
						>
							Preview card
						</button>
					{/if}
				</div>
				<p class="specs">9:16 vertical · Live progress bar · Scannable QR code</p>
			</div>
		</div>
	{/if}
	{#if preview && variant === 'link'}
		<div class="phone-frame mini">
			<img src={preview} alt="What your Status will look like" />
		</div>
	{/if}
	{#if note}<p class="note" role="status">{note}</p>{/if}
</div>

<style>
	.status {
		display: grid;
		justify-items: start;
		gap: var(--space-2);
	}

	.studio {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-4);
		width: 100%;
	}

	.studio-controls {
		display: grid;
		gap: var(--space-2);
		flex: 1 1 220px;
	}

	.btn-row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2);
	}

	.phone-frame {
		flex: none;
		width: 132px;
		aspect-ratio: 9 / 16;
		padding: 5px;
		border: 1.5px solid var(--border-strong);
		border-radius: 20px;
		background: var(--ink);
		box-shadow: var(--shadow-md);
	}

	.phone-frame.mini {
		width: 108px;
		border-radius: 16px;
	}

	.phone-frame img {
		display: block;
		width: 100%;
		height: 100%;
		border-radius: 14px;
		object-fit: cover;
	}

	button {
		display: inline-flex;
		align-items: center;
		gap: var(--space-2);
	}

	.text-preview {
		min-height: 40px;
		padding: 0 10px;
		border: 0;
		background: none;
		color: var(--aqua-deep);
		font-size: var(--text-sm);
		font-weight: 700;
		cursor: pointer;
	}

	.text-preview:hover:not(:disabled) {
		color: var(--ink);
		text-decoration: underline;
		text-underline-offset: 3px;
	}

	.specs {
		margin: 0;
		color: var(--ink-60);
		font-size: var(--text-xs);
		font-weight: 600;
	}

	button.link {
		min-height: var(--control-md);
		padding: 0;
		border: 0;
		color: var(--aqua-deep);
		background: none;
		font-size: var(--text-sm);
		font-weight: 700;
		cursor: pointer;
	}

	button.link:hover:not(:disabled) {
		color: var(--ink);
		text-decoration: underline;
		text-decoration-color: var(--gold);
		text-decoration-thickness: 2px;
	}

	svg {
		width: 20px;
		height: 20px;
		fill: none;
		stroke: currentColor;
		stroke-linecap: round;
		stroke-width: 1.8;
	}

	.note {
		margin: 0;
		color: var(--aqua-deep);
		font-size: var(--text-xs);
		font-weight: 600;
	}
</style>
