<script lang="ts">
	/**
	 * "Make a WhatsApp Status image": draws today's progress into a phone-sized
	 * picture and hands it to the share sheet (WhatsApp → My status), or
	 * downloads it on a computer.
	 */
	import { makeStatusImage, shareOrDownload, type StatusInput } from '#lib/statusImage.ts';

	let {
		input,
		label = 'Make a WhatsApp Status image',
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

	async function make() {
		if (busy) return;
		busy = true;
		note = '';
		try {
			const data = input();
			const blob = await makeStatusImage(data);
			if (preview) URL.revokeObjectURL(preview);
			preview = URL.createObjectURL(blob);
			const how = await shareOrDownload(blob, fileName, `Chip in: ${data.link}`);
			note =
				how === 'downloaded'
					? 'Saved. Post it to your WhatsApp Status from your phone’s photos.'
					: 'Pick WhatsApp, then My status.';
		} catch {
			note = 'Could not make the image on this device.';
		} finally {
			busy = false;
		}
	}

	$effect(() => () => {
		if (preview) URL.revokeObjectURL(preview);
	});
</script>

<div class="status">
	<button type="button" class={variant} onclick={make} disabled={busy}>
		<svg viewBox="0 0 24 24" aria-hidden="true"
			><circle cx="12" cy="12" r="8.5" stroke-dasharray="4 2.6" /><circle
				cx="12"
				cy="12"
				r="3.2"
			/></svg
		>
		{busy ? 'Making your image…' : label}
	</button>
	{#if preview}
		<img src={preview} alt="What your Status will look like" width="108" height="192" />
	{/if}
	{#if note}<p class="note" role="status">{note}</p>{/if}
</div>

<style>
	.status {
		display: grid;
		justify-items: start;
		gap: var(--space-2);
	}

	button {
		display: inline-flex;
		align-items: center;
		gap: var(--space-2);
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
		color: var(--ink-60);
		font-size: var(--text-sm);
	}
</style>
