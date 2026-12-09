import { describe, expect, it } from 'vitest';
import { STATUS_H, STATUS_LAYOUT, displayLink, percentOf, wrapLines } from './statusImage';

const measure = (s: string) => s.length * 10;

describe('wrapLines', () => {
	it('wraps by width', () => {
		expect(wrapLines('Send the choir to Kingston', 120, measure, 3)).toEqual([
			'Send the',
			'choir to',
			'Kingston'
		]);
	});

	it('caps the number of lines with an ellipsis', () => {
		const lines = wrapLines('one two three four five six seven eight', 90, measure, 2);
		expect(lines).toHaveLength(2);
		expect(lines[1].endsWith('…')).toBe(true);
		expect(measure(lines[1])).toBeLessThanOrEqual(90);
	});

	it('keeps a single long word rather than an empty line', () => {
		expect(wrapLines('Supercalifragilistic', 50, measure, 1)[0]).toMatch(/…$/);
	});
});

describe('percentOf', () => {
	it('rounds and clamps', () => {
		expect(percentOf(318000, 600000)).toBe(53);
		expect(percentOf(900, 600)).toBe(100);
		expect(percentOf(5, 0)).toBe(0);
	});
});

describe('displayLink', () => {
	it('drops the scheme and trailing slash', () => {
		expect(displayLink('https://chipin242.com/c/choir-trip/')).toBe('chipin242.com/c/choir-trip');
	});
});

describe('status image layout', () => {
	it('keeps the button and the link inside the image', () => {
		const { cardY, cardH, ctaGap, ctaH, linkOffset } = STATUS_LAYOUT;
		const ctaY = cardY + cardH + ctaGap;
		expect(ctaY + ctaH).toBeLessThan(STATUS_H);
		// Baseline plus room for descenders.
		expect(ctaY + linkOffset + 12).toBeLessThan(STATUS_H - 24);
	});
});
