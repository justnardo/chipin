<script lang="ts">
	/**
	 * "When did you send it?"
	 *
	 * This was a bare <input type="date">, which is three problems at once: it
	 * renders differently on every platform, it exposes ISO format nobody chose,
	 * and it asks the wrong question. Someone reporting a bank transfer sent it
	 * today or yesterday in almost every case — making them open an OS date wheel
	 * to find today is friction on the one screen that must not have any.
	 *
	 * Quick-picks first, ChipIn's branded calendar behind "Another day" so the
	 * picker looks and behaves identically on desktop and mobile browsers.
	 */
	import { localIsoDay } from '#lib/calendar.ts';
	import DatePicker from '#lib/components/DatePicker.svelte';

	let { value = $bindable(''), id = 'transfer-date' }: { value?: string; id?: string } = $props();

	const today = $derived(localIsoDay(0));
	const yesterday = $derived(localIsoDay(-1));
	const isOther = $derived(value !== today && value !== yesterday);

	let showPicker = $state(false);

	/** Human-readable echo, so the donor can confirm without decoding an ISO string. */
	const readable = $derived.by(() => {
		if (!value) return '';
		const d = new Date(`${value}T00:00:00`);
		if (Number.isNaN(d.getTime())) return '';
		return new Intl.DateTimeFormat('en-BS', {
			weekday: 'short',
			day: 'numeric',
			month: 'short',
			year: 'numeric'
		}).format(d);
	});

	function pick(next: string) {
		value = next;
		showPicker = false;
	}
</script>

<fieldset class="field">
	<legend>Date sent</legend>

	<div class="options" role="group" aria-label="Date sent">
		<button
			type="button"
			class="option"
			class:selected={value === today}
			aria-pressed={value === today}
			onclick={() => pick(today)}
		>
			Today
		</button>
		<button
			type="button"
			class="option"
			class:selected={value === yesterday}
			aria-pressed={value === yesterday}
			onclick={() => pick(yesterday)}
		>
			Yesterday
		</button>
		<button
			type="button"
			class="option"
			class:selected={isOther && value !== ''}
			aria-pressed={showPicker || (isOther && value !== '')}
			onclick={() => (showPicker = !showPicker)}
		>
			Another day
		</button>
	</div>

	{#if showPicker || (isOther && value !== '')}
		<div class="picker">
			<!-- max=today: you cannot have already sent a transfer in the future.
			     The old field was unbounded and accepted 2031. -->
			<DatePicker
				{id}
				bind:value
				max={today}
				{today}
				placeholder="Choose transfer date"
				ariaLabel="Choose the date you sent the transfer"
			/>
		</div>
	{/if}

	{#if readable}
		<p class="echo" aria-live="polite">{readable}</p>
	{/if}
</fieldset>

<style>
	.field {
		min-width: 0;
		margin: 0;
		padding: 0;
		border: 0;
	}

	legend {
		padding: 0;
		margin-bottom: var(--space-2);
		font-size: var(--text-sm);
		font-weight: 600;
	}

	.options {
		display: grid;
		gap: var(--space-2);
		grid-template-columns: repeat(3, 1fr);
	}

	.option {
		min-height: var(--control-lg);
		padding: 0 var(--space-2);
		border: 1px solid var(--border);
		border-radius: var(--radius-md);
		background: var(--surface);
		color: var(--ink);
		font-size: var(--text-sm);
		font-weight: 600;
		cursor: pointer;
		transition:
			border-color var(--dur-fast) var(--ease),
			background-color var(--dur-fast) var(--ease);
	}

	.option:hover {
		border-color: var(--border-strong);
		background: var(--paper-2);
	}

	/* Matches the amount chips one step earlier in the same flow — a real 2px
	   border rather than the inset box-shadow trick that was compensating for
	   the border not being 2px to begin with. */
	.option.selected {
		border: 2px solid var(--aqua-deep);
		background: var(--aqua-tint);
		color: var(--aqua-deep);
	}

	.picker {
		display: block;
		margin-top: var(--space-3);
	}

	.echo {
		margin: var(--space-2) 0 0;
		color: var(--ink-60);
		font-size: var(--text-sm);
	}
</style>
