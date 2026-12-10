/**
 * Pure calendar grid math for ChipIn's bespoke DatePicker component.
 * Operates strictly on YYYY-MM-DD calendar strings so timezone offsets
 * west of UTC (like Nassau UTC-5) never shift a picked day backward.
 */

export type CalendarDay = {
	iso: string;
	day: number;
	inMonth: boolean;
	disabled: boolean;
	isToday: boolean;
	label: string;
};

const MONTH_FORMAT = new Intl.DateTimeFormat('en-BS', { month: 'long', year: 'numeric' });
const DAY_LABEL_FORMAT = new Intl.DateTimeFormat('en-BS', {
	weekday: 'long',
	day: 'numeric',
	month: 'long',
	year: 'numeric'
});
const SHORT_DATE_FORMAT = new Intl.DateTimeFormat('en-BS', {
	weekday: 'short',
	day: 'numeric',
	month: 'short',
	year: 'numeric'
});

/** Parse a valid YYYY-MM-DD string into numeric year/month (0-indexed)/day. */
export function parseIsoDate(iso: string): { year: number; month: number; day: number } | null {
	const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
	if (!match) return null;
	const year = Number(match[1]);
	const month = Number(match[2]) - 1;
	const day = Number(match[3]);
	const check = new Date(year, month, day);
	if (check.getFullYear() !== year || check.getMonth() !== month || check.getDate() !== day) {
		return null;
	}
	return { year, month, day };
}

/** Format numeric year/month (0-indexed)/day into YYYY-MM-DD. */
export function toIsoDate(year: number, month: number, day: number): string {
	const d = new Date(year, month, day);
	const y = String(d.getFullYear()).padStart(4, '0');
	const m = String(d.getMonth() + 1).padStart(2, '0');
	const dd = String(d.getDate()).padStart(2, '0');
	return `${y}-${m}-${dd}`;
}

/** Human-readable date string like "Thu, 24 Dec 2026". */
export function formatDisplayDate(iso: string): string {
	const parts = parseIsoDate(iso);
	if (!parts) return '';
	return SHORT_DATE_FORMAT.format(new Date(parts.year, parts.month, parts.day));
}

/** Month heading like "December 2026". */
export function formatMonthHeading(year: number, month: number): string {
	return MONTH_FORMAT.format(new Date(year, month, 1));
}

/** Shift a (year, month) pair by delta months. */
export function shiftMonth(
	year: number,
	month: number,
	delta: number
): { year: number; month: number } {
	const d = new Date(year, month + delta, 1);
	return { year: d.getFullYear(), month: d.getMonth() };
}

/** Format today +/- offsetDays on the browser's local calendar as YYYY-MM-DD. */
export function localIsoDay(offsetDays = 0, now: Date = new Date()): string {
	return toIsoDate(now.getFullYear(), now.getMonth(), now.getDate() + offsetDays);
}

/** Whether iso is a valid calendar date within the optional inclusive [min, max] bounds. */
export function isDateInRange(iso: string, min = '', max = ''): boolean {
	if (!parseIsoDate(iso)) return false;
	if (min && iso < min) return false;
	if (max && iso > max) return false;
	return true;
}

/** Whether any day in (year, month) falls within the optional [min, max] bounds. */
export function monthInBounds(year: number, month: number, min = '', max = ''): boolean {
	const first = toIsoDate(year, month, 1);
	const last = toIsoDate(year, month + 1, 0);
	if (min && last < min) return false;
	if (max && first > max) return false;
	return true;
}

/**
 * Build a 42-cell (6-week, Sun–Sat) calendar grid for the given year & 0-indexed month.
 */
export function buildMonthGrid(
	year: number,
	month: number,
	opts: { min?: string; max?: string; today?: string } = {}
): CalendarDay[] {
	const { min = '', max = '', today = '' } = opts;
	const firstWeekday = new Date(year, month, 1).getDay(); // 0 = Sunday
	const cells: CalendarDay[] = [];

	for (let i = 0; i < 42; i++) {
		const date = new Date(year, month, 1 - firstWeekday + i);
		const iso = toIsoDate(date.getFullYear(), date.getMonth(), date.getDate());
		const inMonth = date.getMonth() === month && date.getFullYear() === year;
		const disabled = Boolean((min && iso < min) || (max && iso > max));
		cells.push({
			iso,
			day: date.getDate(),
			inMonth,
			disabled,
			isToday: Boolean(today && iso === today),
			label: DAY_LABEL_FORMAT.format(date)
		});
	}

	return cells;
}
