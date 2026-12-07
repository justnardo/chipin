// @vitest-environment node
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { sha256Hex, sniffImage, stripMetadata } from './strip_metadata';

// Fixtures are tiny images saved by Pillow with a camera maker tag and a GPS
// latitude in EXIF (JPEG, WebP) or a Software text chunk (PNG).
function fixture(name: string): Uint8Array {
	return new Uint8Array(
		readFileSync(fileURLToPath(new URL(`./fixtures/${name}`, import.meta.url)))
	);
}

const MARKER = new TextEncoder().encode('TestPhoneMaker');

function contains(haystack: Uint8Array, needle: Uint8Array): boolean {
	outer: for (let i = 0; i <= haystack.length - needle.length; i++) {
		for (let j = 0; j < needle.length; j++) if (haystack[i + j] !== needle[j]) continue outer;
		return true;
	}
	return false;
}

describe('sniffImage', () => {
	it('identifies files by their bytes', () => {
		expect(sniffImage(fixture('exif.jpg'))).toBe('image/jpeg');
		expect(sniffImage(fixture('text.png'))).toBe('image/png');
		expect(sniffImage(fixture('exif.webp'))).toBe('image/webp');
	});

	it('rejects anything else, whatever it claims to be', () => {
		expect(sniffImage(new TextEncoder().encode('<svg onload="alert(1)"></svg>'))).toBeNull();
		expect(sniffImage(new TextEncoder().encode('%PDF-1.7'))).toBeNull();
		expect(sniffImage(new Uint8Array())).toBeNull();
	});
});

describe('stripMetadata', () => {
	for (const name of ['exif.jpg', 'text.png', 'exif.webp']) {
		it(`removes device and location metadata from ${name}`, () => {
			const original = fixture(name);
			expect(contains(original, MARKER)).toBe(true);
			const cleaned = stripMetadata(original, sniffImage(original)!);
			expect(contains(cleaned, MARKER)).toBe(false);
			expect(cleaned.length).toBeLessThan(original.length);
			expect(sniffImage(cleaned)).toBe(sniffImage(original));
		});
	}

	it('keeps the WebP RIFF size consistent and clears the EXIF flag', () => {
		const cleaned = stripMetadata(fixture('exif.webp'), 'image/webp');
		const view = new DataView(cleaned.buffer, cleaned.byteOffset, cleaned.byteLength);
		expect(view.getUint32(4, true) + 8).toBe(cleaned.length);
		const vp8x = String.fromCharCode(...cleaned.subarray(12, 16));
		if (vp8x === 'VP8X') expect(cleaned[20] & 0x08).toBe(0);
	});

	it('throws on a truncated file instead of passing it through', () => {
		const jpeg = fixture('exif.jpg').subarray(0, 40);
		expect(() => stripMetadata(jpeg, 'image/jpeg')).toThrow();
		const png = fixture('text.png').subarray(0, 30);
		expect(() => stripMetadata(png, 'image/png')).toThrow();
	});
});

describe('sha256Hex', () => {
	it('gives a 64-character lowercase hex digest', async () => {
		const hex = await sha256Hex(new TextEncoder().encode('abc'));
		expect(hex).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
	});
});
