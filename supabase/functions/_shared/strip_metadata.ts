/**
 * Image sniffing and metadata stripping for donor payment screenshots.
 *
 * A screenshot from a phone can carry GPS coordinates, the device model and
 * editing-software tags in its metadata. None of that helps a host match a
 * transfer, and all of it is personal data ChipIn would then be holding. So
 * every uploaded screenshot is rewritten without it before a host ever sees it.
 *
 * Works on raw bytes with no image library: the pixel data is copied untouched,
 * only metadata blocks are dropped. Pure functions, no Deno or Node APIs, so the
 * same file runs in the Edge Function and in the vitest suite.
 */

export type ImageMime = 'image/jpeg' | 'image/png' | 'image/webp';

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

/** Identify the file by its first bytes, never by its name or declared type. */
export function sniffImage(bytes: Uint8Array): ImageMime | null {
	if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
		return 'image/jpeg';
	}
	if (bytes.length >= 8 && PNG_SIGNATURE.every((b, i) => bytes[i] === b)) {
		return 'image/png';
	}
	if (bytes.length >= 12 && ascii(bytes, 0, 4) === 'RIFF' && ascii(bytes, 8, 4) === 'WEBP') {
		return 'image/webp';
	}
	return null;
}

export function stripMetadata(bytes: Uint8Array, mime: ImageMime): Uint8Array {
	switch (mime) {
		case 'image/jpeg':
			return stripJpeg(bytes);
		case 'image/png':
			return stripPng(bytes);
		case 'image/webp':
			return stripWebp(bytes);
	}
}

function ascii(bytes: Uint8Array, offset: number, length: number): string {
	return String.fromCharCode(...bytes.subarray(offset, offset + length));
}

function concat(parts: Uint8Array[]): Uint8Array {
	const total = parts.reduce((n, p) => n + p.length, 0);
	const out = new Uint8Array(total);
	let at = 0;
	for (const p of parts) {
		out.set(p, at);
		at += p.length;
	}
	return out;
}

/**
 * JPEG: keep APP0 (JFIF), APP2 (ICC colour profile) and APP14 (Adobe colour
 * transform), because dropping those changes how the image looks. Drop every
 * other APPn segment (APP1 = EXIF/XMP, APP13 = IPTC, ...) and comments.
 * Everything from start-of-scan onward is image data and is copied verbatim.
 */
function stripJpeg(bytes: Uint8Array): Uint8Array {
	const KEEP_APP = new Set([0xe0, 0xe2, 0xee]);
	const parts: Uint8Array[] = [bytes.subarray(0, 2)];
	let i = 2;
	while (i < bytes.length) {
		if (bytes[i] !== 0xff) throw new Error('jpeg: expected marker');
		// Fill bytes: any number of 0xFF before the marker code.
		let j = i;
		while (j < bytes.length && bytes[j] === 0xff) j++;
		if (j >= bytes.length) throw new Error('jpeg: truncated');
		const marker = bytes[j];
		const segStart = j - 1;

		// Start of scan: the rest is entropy-coded image data.
		if (marker === 0xda) {
			parts.push(bytes.subarray(segStart));
			return concat(parts);
		}
		// Markers with no length field.
		if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
			parts.push(bytes.subarray(segStart, j + 1));
			i = j + 1;
			continue;
		}
		if (marker === 0xd9) {
			parts.push(bytes.subarray(segStart, j + 1));
			return concat(parts);
		}
		if (j + 2 >= bytes.length) throw new Error('jpeg: truncated length');
		const length = (bytes[j + 1] << 8) | bytes[j + 2];
		if (length < 2) throw new Error('jpeg: bad segment length');
		const segEnd = j + 1 + length;
		if (segEnd > bytes.length) throw new Error('jpeg: segment overruns file');

		const isApp = marker >= 0xe0 && marker <= 0xef;
		const drop = (isApp && !KEEP_APP.has(marker)) || marker === 0xfe;
		if (!drop) parts.push(bytes.subarray(segStart, segEnd));
		i = segEnd;
	}
	throw new Error('jpeg: no image data');
}

/** PNG: drop text, EXIF and timestamp chunks. CRCs of kept chunks are untouched. */
function stripPng(bytes: Uint8Array): Uint8Array {
	const DROP = new Set(['tEXt', 'zTXt', 'iTXt', 'eXIf', 'tIME']);
	const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
	const parts: Uint8Array[] = [bytes.subarray(0, 8)];
	let i = 8;
	let sawEnd = false;
	while (i + 8 <= bytes.length) {
		const length = view.getUint32(i);
		const type = ascii(bytes, i + 4, 4);
		const end = i + 12 + length;
		if (end > bytes.length) throw new Error('png: chunk overruns file');
		if (!DROP.has(type)) parts.push(bytes.subarray(i, end));
		i = end;
		if (type === 'IEND') {
			sawEnd = true;
			break;
		}
	}
	if (!sawEnd) throw new Error('png: no IEND');
	return concat(parts);
}

/**
 * WebP: drop EXIF and XMP chunks, clear their flags in VP8X, and rewrite the
 * RIFF size so the file stays valid.
 */
function stripWebp(bytes: Uint8Array): Uint8Array {
	const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
	const declared = view.getUint32(4, true) + 8;
	const limit = Math.min(declared, bytes.length);
	const kept: Uint8Array[] = [];
	let i = 12;
	while (i + 8 <= limit) {
		const fourcc = ascii(bytes, i, 4);
		const size = view.getUint32(i + 4, true);
		const end = i + 8 + size + (size % 2);
		if (i + 8 + size > limit) throw new Error('webp: chunk overruns file');
		if (fourcc !== 'EXIF' && fourcc !== 'XMP ') {
			const chunk = bytes.slice(i, Math.min(end, limit));
			if (fourcc === 'VP8X' && chunk.length > 8) {
				chunk[8] &= ~(0x08 | 0x04);
			}
			kept.push(chunk);
		}
		i = end;
	}
	if (kept.length === 0) throw new Error('webp: no chunks');
	const body = concat(kept);
	const header = new Uint8Array(12);
	header.set(bytes.subarray(0, 12));
	new DataView(header.buffer).setUint32(4, body.length + 4, true);
	return concat([header, body]);
}

export async function sha256Hex(bytes: Uint8Array): Promise<string> {
	const digest = await crypto.subtle.digest('SHA-256', new Uint8Array(bytes));
	return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}
