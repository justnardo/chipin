import { describe, expect, it } from 'vitest';
import { AVATAR_PALETTE, initials, isAnonymous, paletteFor, paletteIndex } from './avatar';

describe('initials', () => {
	it('takes first and last name for a person', () => {
		expect(initials('Keisha M.')).toBe('KM');
		expect(initials('Marcus Anthony Taylor')).toBe('MT');
	});

	it('skips small words', () => {
		expect(initials('The Rolle family')).toBe('RF');
	});

	it('uses up to three letters for an organisation', () => {
		expect(initials('St. John’s Anglican Church', 'organisation')).toBe('SJA');
		expect(initials('Rainbow Community Centre', 'organisation')).toBe('RCC');
	});

	it('gives one letter for a single word and nothing for blank', () => {
		expect(initials('Nardo')).toBe('N');
		expect(initials('   ')).toBe('');
	});

	it('handles accents and non-Latin letters', () => {
		expect(initials('élodie durand')).toBe('ÉD');
	});
});

describe('palette', () => {
	it('is stable for the same name regardless of case and spacing', () => {
		expect(paletteIndex('Keisha M.')).toBe(paletteIndex('  keisha m. '));
	});

	it('always lands inside the palette', () => {
		for (const n of ['a', 'Tanya J.', 'Bain Town Reading Circle', '🙂', '']) {
			const i = paletteIndex(n);
			expect(i).toBeGreaterThanOrEqual(0);
			expect(i).toBeLessThan(AVATAR_PALETTE.length);
		}
		expect(paletteFor('x')).toHaveProperty('bg');
	});

	it('spreads names across more than one colour', () => {
		const names = ['Keisha M.', 'Tanya J.', 'Marcus T.', 'Dion R.', 'Ava S.', 'Leon B.'];
		expect(new Set(names.map(paletteIndex)).size).toBeGreaterThan(2);
	});
});

describe('isAnonymous', () => {
	it('treats blank and "Anonymous" as anonymous', () => {
		expect(isAnonymous('')).toBe(true);
		expect(isAnonymous(' Anonymous ')).toBe(true);
		expect(isAnonymous(undefined)).toBe(true);
		expect(isAnonymous('Keisha')).toBe(false);
	});
});
