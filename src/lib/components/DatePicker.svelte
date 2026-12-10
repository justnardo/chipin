<script lang="ts">
	/**
	 * ChipIn's branded date picker.
	 *
	 * Replaces the inconsistent OS-native <input type="date"> popup with a calm,
	 * Warm Paper / Aquamarine / Gold calendar grid, optional one-tap presets
	 * (e.g. "In 30 days"), and clear human-readable formatting ("Thu, 24 Dec 2026").
	 */
	import {
		buildMonthGrid,
		formatDisplayDate,
		formatMonthHeading,
		isDateInRange,
		monthInBounds,
		parseIsoDate,
		shiftMonth
	} from '#lib/calendar.ts';
	import { nassauDay } from '#lib/deadline.ts';

	export type DatePreset = { label: string; value: string };

	let {
		value = $bindable(''),
		id = undefined,
		min = '',
		max = '',
		today = '',
		placeholder = 'Select a date',
		clearable = false,
		presets = [],
		align = 'left',
		ariaLabel = 'Choose a date'
	}: {
		value?: string;
		id?: string;
		min?: string;
		max?: string;
		today?: string;
		placeholder?: string;
		clearable?: boolean;
		presets?: DatePreset[];
		align?: 'left' | 'right';
		ariaLabel?: string;
	} = $props();

	const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'] as const;

	const todayIso = $derived(today || nassauDay(0));

	function anchorMonth(): { year: number; month: number } {
		const validValue = value && isDateInRange(value, min, max) ? parseIsoDate(value) : null;
		const anchor = validValue ?? parseIsoDate(min) ?? parseIsoDate(max) ?? parseIsoDate(todayIso);
		if (anchor) return { year: anchor.year, month: anchor.month };
		const now = new Date();
		return { year: now.getFullYear(), month: now.getMonth() };
	}

	let open = $state(false);
	let viewYear = $state(anchorMonth().year);
	let viewMonth = $state(anchorMonth().month);
	let rootEl = $state<HTMLDivElement | null>(null);
	let triggerEl = $state<HTMLButtonElement | null>(null);
	let popoverEl = $state<HTMLDivElement | null>(null);

	const outOfRange = $derived(Boolean(value && !isDateInRange(value, min, max)));
	const displayText = $derived(formatDisplayDate(value));
	const monthTitle = $derived(formatMonthHeading(viewYear, viewMonth));
	const cells = $derived(buildMonthGrid(viewYear, viewMonth, { min, max, today: todayIso }));

	const prevTarget = $derived(shiftMonth(viewYear, viewMonth, -1));
	const nextTarget = $derived(shiftMonth(viewYear, viewMonth, 1));
	const canPrev = $derived(monthInBounds(prevTarget.year, prevTarget.month, min, max));
	const canNext = $derived(monthInBounds(nextTarget.year, nextTarget.month, min, max));

	function openPicker() {
		const anchor = anchorMonth();
		viewYear = anchor.year;
		viewMonth = anchor.month;
		open = true;
		requestAnimationFrame(() => {
			popoverEl?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
		});
	}

	function togglePicker() {
		if (open) open = false;
		else openPicker();
	}

	function selectDate(iso: string) {
		value = iso;
		open = false;
		triggerEl?.focus();
	}

	function clearDate(event?: MouseEvent) {
		event?.stopPropagation();
		value = '';
		open = false;
		triggerEl?.focus();
	}

	function stepMonth(delta: number) {
		const next = shiftMonth(viewYear, viewMonth, delta);
		if (!monthInBounds(next.year, next.month, min, max)) return;
		viewYear = next.year;
		viewMonth = next.month;
	}

	function handleWindowPointerDown(event: PointerEvent) {
		if (!open || !rootEl) return;
		if (!rootEl.contains(event.target as Node)) {
			open = false;
		}
	}

	function handleKeydown(event: KeyboardEvent) {
		if (!open) return;
		if (event.key === 'Escape') {
			event.preventDefault();
			open = false;
			triggerEl?.focus();
		}
	}

	function isPresetDisabled(presetVal: string): boolean {
		return Boolean((min && presetVal < min) || (max && presetVal > max));
	}

	const usablePresets = $derived(presets.filter((p) => !isPresetDisabled(p.value)));

	function jumpToToday() {
		const parsed = parseIsoDate(todayIso);
		if (!parsed) return;
		viewYear = parsed.year;
		viewMonth = parsed.month;
		if (!(min && todayIso < min) && !(max && todayIso > max)) {
			selectDate(todayIso);
		}
	}

	const canPickToday = $derived(!(min && todayIso < min) && !(max && todayIso > max));
</script>

<svelte:window onpointerdown={handleWindowPointerDown} onkeydown={handleKeydown} />

<div class="date-picker" bind:this={rootEl}>
	<div
		class="trigger-wrap"
		class:is-open={open}
		class:is-invalid={outOfRange}
		class:has-value={Boolean(value)}
	>
		<button
			bind:this={triggerEl}
			{id}
			type="button"
			class="trigger"
			aria-haspopup="dialog"
			aria-expanded={open}
			aria-invalid={outOfRange ? 'true' : undefined}
			aria-label={displayText ? `${ariaLabel}: ${displayText}` : ariaLabel}
			onclick={togglePicker}
		>
			<span class="trigger-text" class:placeholder={!displayText}>
				{displayText || placeholder}
			</span>
			<span class="cal-icon" aria-hidden="true">
				<svg viewBox="0 0 24 24">
					<rect x="3.5" y="5" width="17" height="15.5" rx="3" />
					<path d="M8 3.2V6.5M16 3.2V6.5M3.5 10h17" />
				</svg>
			</span>
		</button>

		{#if clearable && value}
			<button
				type="button"
				class="inline-clear"
				aria-label="Clear selected date"
				onclick={clearDate}
			>
				×
			</button>
		{/if}
	</div>

	{#if open}
		<div
			bind:this={popoverEl}
			class="popover"
			class:align-right={align === 'right'}
			role="dialog"
			aria-modal="false"
			aria-label={ariaLabel}
		>
			{#if usablePresets.length > 0}
				<div class="presets" role="group" aria-label="Quick date options">
					{#each usablePresets as preset (preset.value)}
						<button
							type="button"
							class="preset-chip"
							class:active={value === preset.value}
							onclick={() => selectDate(preset.value)}
						>
							{preset.label}
						</button>
					{/each}
				</div>
			{/if}

			<div class="cal-head">
				<button
					type="button"
					class="nav-btn"
					aria-label="Previous month"
					disabled={!canPrev}
					onclick={() => stepMonth(-1)}
				>
					<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M12.5 5 7.5 10l5 5" /></svg>
				</button>
				<p class="month-title" aria-live="polite">{monthTitle}</p>
				<button
					type="button"
					class="nav-btn"
					aria-label="Next month"
					disabled={!canNext}
					onclick={() => stepMonth(1)}
				>
					<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M7.5 5 12.5 10l-5 5" /></svg>
				</button>
			</div>

			<div class="weekdays" aria-hidden="true">
				{#each WEEKDAYS as day (day)}
					<span>{day}</span>
				{/each}
			</div>

			<div class="days" role="group" aria-label={monthTitle}>
				{#each cells as cell (cell.iso)}
					<button
						type="button"
						class="day-cell tabular"
						class:outside={!cell.inMonth}
						class:today={cell.isToday}
						class:selected={value === cell.iso}
						disabled={cell.disabled}
						aria-label={cell.label}
						aria-current={cell.isToday ? 'date' : undefined}
						aria-pressed={value === cell.iso}
						onclick={() => selectDate(cell.iso)}
					>
						<span>{cell.day}</span>
						{#if cell.isToday}
							<span class="today-dot" aria-hidden="true"></span>
						{/if}
					</button>
				{/each}
			</div>

			<div class="cal-foot">
				{#if clearable && value}
					<button type="button" class="foot-link" onclick={clearDate}>Clear date</button>
				{:else if canPickToday}
					<button type="button" class="foot-link" onclick={jumpToToday}>Today</button>
				{:else}
					<span class="foot-hint">Nassau time</span>
				{/if}
				<button type="button" class="foot-done" onclick={() => (open = false)}>Done</button>
			</div>
		</div>
	{/if}
</div>

<style>
	.date-picker {
		position: relative;
		width: 100%;
		min-width: 0;
	}

	.trigger-wrap {
		position: relative;
		display: flex;
		align-items: center;
		width: 100%;
		min-height: 48px;
		border: 1px solid var(--border);
		border-radius: var(--radius-md);
		background: var(--surface);
		transition:
			border-color var(--dur-fast) var(--ease),
			box-shadow var(--dur-fast) var(--ease);
	}

	.trigger-wrap:hover {
		border-color: var(--border-strong);
	}

	.trigger-wrap.is-open,
	.trigger-wrap:focus-within {
		border-color: var(--aqua-deep);
		box-shadow: 0 0 0 3px var(--aqua-tint);
	}

	.trigger-wrap.is-invalid {
		border-color: var(--status-dispute);
		box-shadow: 0 0 0 3px var(--dispute-tint);
	}

	.trigger {
		display: flex;
		flex: 1;
		min-width: 0;
		min-height: 46px;
		align-items: center;
		justify-content: space-between;
		gap: 10px;
		padding: 0 12px 0 14px;
		border: 0;
		border-radius: var(--radius-md);
		background: transparent;
		color: var(--ink);
		font-family: var(--font-body);
		font-size: var(--text-base);
		text-align: left;
		cursor: pointer;
	}

	.trigger:focus {
		outline: none;
	}

	.trigger-text {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		font-weight: 600;
	}

	.trigger-text.placeholder {
		color: var(--ink-60);
		font-weight: 400;
	}

	.cal-icon {
		display: grid;
		place-items: center;
		flex: none;
		color: var(--ink-60);
		transition: color var(--dur-fast) var(--ease);
	}

	.trigger-wrap.is-open .cal-icon,
	.trigger-wrap.has-value .cal-icon {
		color: var(--aqua-deep);
	}

	.cal-icon svg {
		width: 19px;
		height: 19px;
		fill: none;
		stroke: currentColor;
		stroke-linecap: round;
		stroke-linejoin: round;
		stroke-width: 1.9;
	}

	.inline-clear {
		display: grid;
		width: 30px;
		height: 30px;
		margin-right: 8px;
		flex: none;
		place-items: center;
		border: 0;
		border-radius: 50%;
		background: var(--paper-2);
		color: var(--ink-60);
		font-size: 17px;
		line-height: 1;
		cursor: pointer;
	}

	.inline-clear:hover {
		background: var(--line);
		color: var(--ink);
	}

	/* ---- Popover Panel ---- */
	.popover {
		position: absolute;
		top: calc(100% + 8px);
		left: 0;
		z-index: 60;
		display: grid;
		gap: 10px;
		width: min(320px, calc(100vw - 32px));
		padding: 14px;
		border: 1px solid var(--line);
		border-radius: var(--radius-lg);
		background: var(--surface);
		box-shadow: 0 18px 42px rgb(12 27 26 / 16%);
	}

	.popover.align-right {
		left: auto;
		right: 0;
	}

	@media (max-width: 600px) {
		.popover,
		.popover.align-right {
			left: 0;
			right: 0;
			width: 100%;
		}
	}

	/* Quick presets */
	.presets {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
		padding-bottom: 10px;
		border-bottom: 1px solid var(--line);
	}

	.preset-chip {
		min-height: 30px;
		padding: 0 11px;
		border: 1px solid var(--border);
		border-radius: var(--radius-full);
		background: var(--paper);
		color: var(--ink);
		font-family: var(--font-body);
		font-size: var(--text-xs);
		font-weight: 700;
		cursor: pointer;
		transition:
			background-color var(--dur-fast) var(--ease),
			border-color var(--dur-fast) var(--ease);
	}

	.preset-chip:hover {
		border-color: var(--aqua-deep);
		background: var(--aqua-tint);
		color: var(--aqua-deep);
	}

	.preset-chip.active {
		border-color: var(--ink);
		background: var(--ink);
		color: var(--paper);
	}

	/* Month Header */
	.cal-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
	}

	.month-title {
		margin: 0;
		font-family: var(--font-display);
		font-size: var(--text-base);
		font-weight: 800;
		color: var(--ink);
	}

	.nav-btn {
		display: grid;
		width: 34px;
		height: 34px;
		place-items: center;
		border: 1px solid var(--line);
		border-radius: 50%;
		background: var(--paper);
		color: var(--ink);
		cursor: pointer;
		transition:
			background-color var(--dur-fast) var(--ease),
			border-color var(--dur-fast) var(--ease);
	}

	.nav-btn:hover:not(:disabled) {
		border-color: var(--aqua-deep);
		background: var(--aqua-tint);
		color: var(--aqua-deep);
	}

	.nav-btn:disabled {
		background: var(--paper);
		color: var(--ink-40);
		opacity: 0.45;
		cursor: not-allowed;
	}

	.nav-btn svg {
		width: 17px;
		height: 17px;
		fill: none;
		stroke: currentColor;
		stroke-linecap: round;
		stroke-linejoin: round;
		stroke-width: 2.3;
	}

	/* Weekday Row */
	.weekdays {
		display: grid;
		grid-template-columns: repeat(7, minmax(0, 1fr));
		text-align: center;
		color: var(--ink-60);
		font-size: 11px;
		font-weight: 800;
		letter-spacing: 0.04em;
		text-transform: uppercase;
	}

	/* Days Grid */
	.days {
		display: grid;
		grid-template-columns: repeat(7, minmax(0, 1fr));
		row-gap: 2px;
		justify-items: center;
	}

	.day-cell {
		position: relative;
		display: grid;
		place-items: center;
		width: 36px;
		height: 36px;
		padding: 0;
		border: 1.5px solid transparent;
		border-radius: 50%;
		background: transparent;
		color: var(--ink);
		font-family: var(--font-body);
		font-size: var(--text-sm);
		font-weight: 600;
		cursor: pointer;
		transition:
			background-color var(--dur-fast) var(--ease),
			border-color var(--dur-fast) var(--ease),
			color var(--dur-fast) var(--ease);
	}

	.day-cell:hover:not(:disabled):not(.selected) {
		background: var(--aqua-tint);
		color: var(--aqua-deep);
	}

	.day-cell.outside {
		color: var(--ink-60);
		opacity: 0.52;
	}

	.day-cell.today:not(.selected) {
		border-color: var(--gold);
		background: var(--gold-tint);
		color: var(--ink);
		font-weight: 800;
	}

	.day-cell.selected {
		border-color: var(--aqua-deep);
		background: var(--aqua-deep);
		color: white;
		font-weight: 800;
		box-shadow: 0 3px 10px rgb(3 109 103 / 28%);
	}

	.day-cell:disabled {
		background: transparent;
		color: var(--ink-40);
		opacity: 0.45;
		cursor: not-allowed;
	}

	.today-dot {
		position: absolute;
		bottom: 4px;
		width: 4px;
		height: 4px;
		border-radius: 50%;
		background: var(--gold);
	}

	.day-cell.selected .today-dot {
		background: white;
	}

	/* Footer */
	.cal-foot {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
		padding-top: 10px;
		border-top: 1px solid var(--line);
	}

	.foot-hint {
		color: var(--ink-60);
		font-size: var(--text-xs);
		font-weight: 600;
	}

	.foot-link {
		padding: 4px 8px;
		border: 0;
		border-radius: var(--radius-full);
		background: transparent;
		color: var(--aqua-deep);
		font-family: var(--font-body);
		font-size: var(--text-xs);
		font-weight: 700;
		cursor: pointer;
	}

	.foot-link:hover {
		background: var(--aqua-tint);
	}

	.foot-done {
		min-height: 34px;
		padding: 0 14px;
		border: 0;
		border-radius: var(--radius-full);
		background: var(--ink);
		color: var(--paper);
		font-family: var(--font-body);
		font-size: var(--text-xs);
		font-weight: 700;
		cursor: pointer;
	}

	.foot-done:hover {
		background: var(--aqua-deep);
	}
</style>
