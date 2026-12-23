import { describe, expect, it } from 'vitest';
import {
	areaPath,
	compactNumber,
	dayLabel,
	groupStatuses,
	linePath,
	niceTicks,
	periodChange,
	stepRate
} from './adminCharts';

describe('niceTicks', () => {
	it('gives a 0–1 axis when there is no data', () => {
		expect(niceTicks(0)).toEqual([0, 1]);
	});
	it('rounds to clean whole steps for small counts', () => {
		expect(niceTicks(3)).toEqual([0, 1, 2, 3]);
		expect(niceTicks(7)).toEqual([0, 2, 4, 6, 8]);
	});
	it('rounds larger numbers to clean steps', () => {
		expect(niceTicks(940)).toEqual([0, 250, 500, 750, 1000]);
	});
});

describe('periodChange', () => {
	it('compares against the previous period', () => {
		expect(periodChange(15, 10)).toEqual({ pct: 50, direction: 'up' });
		expect(periodChange(5, 10)).toEqual({ pct: -50, direction: 'down' });
	});
	it('has no percent when the previous period was empty', () => {
		expect(periodChange(4, 0)).toEqual({ pct: null, direction: 'up' });
		expect(periodChange(0, 0)).toEqual({ pct: null, direction: 'flat' });
	});
});

describe('compactNumber', () => {
	it('keeps numbers in full under ten thousand', () => {
		expect(compactNumber(1284)).toBe('1,284');
		expect(compactNumber(12_900)).toBe('12.9K');
		expect(compactNumber(4_200_000)).toBe('4.2M');
	});
});

describe('paths', () => {
	it('draws a line from left to right inside the box', () => {
		expect(linePath([0, 5, 10], 100, 50, 10)).toBe('M0.0,50.0 L50.0,25.0 L100.0,0.0');
	});
	it('closes the area down to the baseline', () => {
		expect(areaPath([0, 10], 100, 50, 10)).toBe('M0.0,50.0 L100.0,0.0 L100.0,50 L0.0,50 Z');
	});
	it('handles a flat zero series without dividing by zero', () => {
		expect(linePath([0, 0], 10, 10, 0)).toBe('M0.0,10.0 L10.0,10.0');
	});
});

describe('groupStatuses', () => {
	it('folds raw statuses into the fixed groups, in order', () => {
		const groups = groupStatuses([
			{ status: 'active', count: 3 },
			{ status: 'submitted', count: 1 },
			{ status: 'under_review', count: 2 },
			{ status: 'closed', count: 1 },
			{ status: 'mystery', count: 1 }
		]);
		expect(groups.map((g) => [g.key, g.count])).toEqual([
			['live', 3],
			['review', 3],
			['draft', 0],
			['finished', 1],
			['stopped', 1]
		]);
	});
});

describe('stepRate and dayLabel', () => {
	it('gives the share that reached the next step', () => {
		expect(stepRate(25, 100)).toBe(25);
		expect(stepRate(1, 0)).toBeNull();
	});
	it('labels ISO days without shifting time zones', () => {
		expect(dayLabel('2026-12-23')).toBe('Dec 23');
	});
});
