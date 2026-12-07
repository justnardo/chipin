import { describe, expect, it } from 'vitest';
import { daysLeft, deadlineLabel, endOfDayInNassau, nassauDay, timeAgo } from './deadline';

describe('endOfDayInNassau', () => {
	it('ends at the last second of the day in Nassau, in winter and summer', () => {
		expect(endOfDayInNassau('2026-12-24')).toBe('2026-12-25T04:59:59.000Z');
		expect(endOfDayInNassau('2026-07-04')).toBe('2026-07-05T03:59:59.000Z');
	});

	it('refuses anything that is not a date', () => {
		expect(() => endOfDayInNassau('next week')).toThrow();
	});
});

describe('deadlineLabel', () => {
	const now = new Date('2026-12-06T15:00:00Z'); // 10am in Nassau

	it('says nothing without an end date', () => {
		expect(deadlineLabel(null, now)).toBe('');
		expect(deadlineLabel('', now)).toBe('');
	});

	it('counts days left', () => {
		expect(deadlineLabel(endOfDayInNassau('2026-12-24'), now)).toBe('19 days left');
		expect(deadlineLabel(endOfDayInNassau('2026-12-07'), now)).toBe('2 days left');
	});

	it('calls today the last day, and a past date ended', () => {
		expect(deadlineLabel(endOfDayInNassau('2026-12-06'), now)).toBe('Last day');
		expect(deadlineLabel(endOfDayInNassau('2026-12-05'), now)).toBe('Ended');
		expect(daysLeft(endOfDayInNassau('2026-12-05'), now)).toBe(0);
	});
});

describe('nassauDay', () => {
	it('uses the Nassau calendar, not UTC', () => {
		// 02:00 UTC on the 7th is still the 6th in Nassau.
		expect(nassauDay(0, new Date('2026-12-07T02:00:00Z'))).toBe('2026-12-06');
		expect(nassauDay(1, new Date('2026-12-07T02:00:00Z'))).toBe('2026-12-07');
	});
});

describe('timeAgo', () => {
	const now = new Date('2026-12-06T15:00:00Z');
	it('reads like a person would say it', () => {
		expect(timeAgo('2026-12-06T14:59:30Z', now)).toBe('just now');
		expect(timeAgo('2026-12-06T14:55:00Z', now)).toBe('5 minutes ago');
		expect(timeAgo('2026-12-06T13:00:00Z', now)).toBe('2 hours ago');
		expect(timeAgo('2026-12-05T13:00:00Z', now)).toBe('yesterday');
		expect(timeAgo('2026-12-03T13:00:00Z', now)).toBe('3 days ago');
		expect(timeAgo('2026-11-12T13:00:00Z', now)).toBe('12 Nov');
	});
});
