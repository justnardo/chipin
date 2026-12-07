import { describe, expect, it } from 'vitest';
import { mapNotification, safeLink } from './notifications';

describe('safeLink', () => {
	it('keeps site paths and drops everything else', () => {
		expect(safeLink('/c/choir-trip/host')).toBe('/c/choir-trip/host');
		expect(safeLink('/host#notifications')).toBe('/host#notifications');
		expect(safeLink('https://evil.example')).toBe('');
		expect(safeLink('//evil.example')).toBe('');
		expect(safeLink('javascript:alert(1)')).toBe('');
		expect(safeLink('')).toBe('');
	});
});

describe('mapNotification', () => {
	it('reads read_at as read', () => {
		const base = { id: 1, kind: 'gift_reported', title: 'T', body: '', link: '', created_at: 'x' };
		expect(mapNotification({ ...base, read_at: null }).read).toBe(false);
		expect(mapNotification({ ...base, read_at: '2026-12-06' }).read).toBe(true);
	});
});
