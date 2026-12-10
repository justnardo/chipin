import { describe, expect, it } from 'vitest';
import {
	buildMonthGrid,
	formatDisplayDate,
	isDateInRange,
	localIsoDay,
	monthInBounds,
	parseIsoDate,
	shiftMonth,
	toIsoDate
} from './calendar';

describe('calendar helpers', () => {
	it('parses valid ISO dates and rejects invalid calendar dates', () => {
		expect(parseIsoDate('2026-12-24')).toEqual({ year: 2026, month: 11, day: 24 });
		expect(parseIsoDate('2026-02-30')).toBeNull();
		expect(parseIsoDate('not-a-date')).toBeNull();
	});

	it('normalizes overflow days when formatting to ISO', () => {
		expect(toIsoDate(2026, 11, 32)).toBe('2027-01-01');
		expect(shiftMonth(2026, 11, 1)).toEqual({ year: 2027, month: 0 });
		expect(shiftMonth(2026, 0, -1)).toEqual({ year: 2025, month: 11 });
	});

	it('builds a 42-day grid with min/max bounds and today flag', () => {
		const cells = buildMonthGrid(2026, 11, {
			min: '2026-12-11',
			max: '2026-12-31',
			today: '2026-12-10'
		});
		expect(cells).toHaveLength(42);
		expect(cells[0].iso).toBe('2026-11-29'); // Sunday before Dec 1, 2026 (Tuesday)
		const dec10 = cells.find((c) => c.iso === '2026-12-10');
		const dec11 = cells.find((c) => c.iso === '2026-12-11');
		const jan1 = cells.find((c) => c.iso === '2027-01-01');
		expect(dec10?.isToday).toBe(true);
		expect(dec10?.disabled).toBe(true);
		expect(dec11?.disabled).toBe(false);
		expect(jan1?.disabled).toBe(true);
	});

	it('checks whether a month overlaps min/max bounds', () => {
		expect(monthInBounds(2026, 10, '2026-12-11', '2027-12-10')).toBe(false);
		expect(monthInBounds(2026, 11, '2026-12-11', '2027-12-10')).toBe(true);
		expect(monthInBounds(2028, 0, '2026-12-11', '2027-12-10')).toBe(false);
	});

	it('validates dates against inclusive min/max bounds', () => {
		expect(isDateInRange('2026-12-10', '', '2026-12-10')).toBe(true);
		expect(isDateInRange('2026-12-11', '', '2026-12-10')).toBe(false);
		expect(isDateInRange('2031-05-01', '', '2026-12-10')).toBe(false);
		expect(isDateInRange('2026-12-10', '2026-12-11', '2027-12-10')).toBe(false);
		expect(isDateInRange('2026-12-11', '2026-12-11', '2027-12-10')).toBe(true);
		expect(isDateInRange('2026-02-30', '', '2026-12-10')).toBe(false);
	});

	it('computes offset local calendar days cleanly across month boundaries', () => {
		const jan1 = new Date(2027, 0, 1, 22, 30, 0);
		expect(localIsoDay(0, jan1)).toBe('2027-01-01');
		expect(localIsoDay(-1, jan1)).toBe('2026-12-31');
		expect(localIsoDay(1, jan1)).toBe('2027-01-02');
	});

	it('formats a readable display date', () => {
		expect(formatDisplayDate('2026-12-24')).toMatch(/24.*Dec.*2026|Dec.*24.*2026/);
		expect(formatDisplayDate('')).toBe('');
	});
});
