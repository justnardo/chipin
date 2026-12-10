import { describe, expect, it } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
	COVER_HEIGHT,
	COVER_MAX_BYTES,
	COVER_WIDTH,
	checkCoverFile,
	computeCoverCrop,
	coverPublicUrl,
	newCoverPath,
	uploadCover
} from './cover';

describe('checkCoverFile', () => {
	it('requires a file', () => {
		expect(checkCoverFile(null)).toMatch(/Upload a cover photo/i);
	});

	it('accepts JPG, PNG, and WebP photos within the size limit', () => {
		const jpg = new File([new Uint8Array(128)], 'family.jpg', { type: 'image/jpeg' });
		const png = new File([new Uint8Array(128)], 'church.png', { type: 'image/png' });
		const webp = new File([new Uint8Array(128)], 'roof.webp', { type: 'image/webp' });
		expect(checkCoverFile(jpg)).toBe('');
		expect(checkCoverFile(png)).toBe('');
		expect(checkCoverFile(webp)).toBe('');
	});

	it('rejects unsupported file types, empty files, and oversized files', () => {
		const pdf = new File([new Uint8Array(128)], 'doc.pdf', { type: 'application/pdf' });
		const empty = new File([], 'empty.jpg', { type: 'image/jpeg' });
		const huge = new File([new Uint8Array(16)], 'huge.jpg', { type: 'image/jpeg' });
		Object.defineProperty(huge, 'size', { value: COVER_MAX_BYTES + 1 });

		expect(checkCoverFile(pdf)).toMatch(/JPG, PNG, or WebP/i);
		expect(checkCoverFile(empty)).toMatch(/empty/i);
		expect(checkCoverFile(huge)).toMatch(/15 MB/i);
	});
});

describe('computeCoverCrop', () => {
	it('center-crops wide landscapes to 16:10 and caps at 1200x750', () => {
		const crop = computeCoverCrop(4000, 2000);
		expect(crop).toEqual({
			sx: 400,
			sy: 0,
			sw: 3200,
			sh: 2000,
			outW: COVER_WIDTH,
			outH: COVER_HEIGHT
		});
	});

	it('center-crops tall portraits to 16:10 without upscaling small photos', () => {
		const crop = computeCoverCrop(800, 1200);
		expect(crop).toEqual({
			sx: 0,
			sy: 350,
			sw: 800,
			sh: 500,
			outW: 800,
			outH: 500
		});
	});
});

describe('newCoverPath & coverPublicUrl', () => {
	it('scopes paths to the user folder and builds a public bucket URL', () => {
		const path = newCoverPath('user-123', 'image/webp', () => 'deadbeef');
		expect(path).toBe('user-123/deadbeef.webp');
		expect(coverPublicUrl(path, 'https://demo.supabase.co/')).toBe(
			'https://demo.supabase.co/storage/v1/object/public/covers/user-123/deadbeef.webp'
		);
	});
});

describe('uploadCover', () => {
	it('uploads to the covers bucket under the user folder', async () => {
		const calls: string[] = [];
		const db = {
			storage: {
				from: (bucket: string) => ({
					upload: async (path: string) => {
						calls.push(`${bucket}:${path}`);
						return { error: null };
					}
				})
			}
		} as unknown as SupabaseClient;

		await uploadCover(db, 'user-abc', new Blob(['img'], { type: 'image/webp' }));
		expect(calls).toHaveLength(1);
		expect(calls[0]).toMatch(/^covers:user-abc\/[0-9a-f]{16}\.webp$/);
	});
});
