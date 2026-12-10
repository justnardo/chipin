/**
 * Host-uploaded campaign cover photos: validation, client-side resize/crop
 * (which also strips camera EXIF/GPS metadata), and Supabase Storage upload.
 */

import type { SupabaseClient } from '@supabase/supabase-js';
import { backendConfig } from '#lib/backend/config.ts';
import { toChipInError } from '#lib/backend/errors.ts';

export const COVER_BUCKET = 'covers';
export const COVER_MAX_BYTES = 15 * 1024 * 1024;
/** Target 16:10 canvas dimensions — sharp on desktop hero & cards, compact for storage. */
export const COVER_WIDTH = 1200;
export const COVER_HEIGHT = 750;
const COVER_ASPECT = COVER_WIDTH / COVER_HEIGHT;

export type PreparedCover = {
	blob: Blob;
	dataUrl: string;
	width: number;
	height: number;
	fileName: string;
};

/** Empty string when the file is acceptable as a campaign cover photo. */
export function checkCoverFile(file: File | null): string {
	if (!file) return 'Upload a cover photo for your fundraiser.';
	const typeOk =
		/^image\/(jpeg|png|webp|heic|heif)$/i.test(file.type) ||
		(file.type === '' && /\.(jpe?g|png|webp|heic|heif)$/i.test(file.name));
	if (!typeOk) return 'Use a JPG, PNG, or WebP photo.';
	if (file.size === 0) return 'That photo appears to be empty. Choose another file.';
	if (file.size > COVER_MAX_BYTES) return 'That photo is too large. Try one under 15 MB.';
	return '';
}

function randomHex(): string {
	const bytes = new Uint8Array(8);
	crypto.getRandomValues(bytes);
	return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

/** A random storage path inside the host's folder so updates never collide with cached files. */
export function newCoverPath(
	userId: string,
	mime = 'image/webp',
	random: () => string = randomHex
): string {
	const ext = mime === 'image/jpeg' ? 'jpg' : mime === 'image/png' ? 'png' : 'webp';
	return `${userId}/${random()}.${ext}`;
}

/** Build the public URL for a cover object stored in Supabase Storage. */
export function coverPublicUrl(path: string, baseUrl: string = backendConfig.url): string {
	if (!path || !baseUrl) return '';
	return `${baseUrl.replace(/\/+$/, '')}/storage/v1/object/public/${COVER_BUCKET}/${path}`;
}

/**
 * Compute a centered 16:10 crop rectangle inside a source image without upscaling.
 */
export function computeCoverCrop(
	srcWidth: number,
	srcHeight: number,
	maxWidth = COVER_WIDTH,
	maxHeight = COVER_HEIGHT
): { sx: number; sy: number; sw: number; sh: number; outW: number; outH: number } {
	const srcAspect = srcWidth / srcHeight;
	let sx = 0;
	let sy = 0;
	let sw = srcWidth;
	let sh = srcHeight;

	if (srcAspect > COVER_ASPECT) {
		sw = Math.round(srcHeight * COVER_ASPECT);
		sx = Math.round((srcWidth - sw) / 2);
	} else if (srcAspect < COVER_ASPECT) {
		sh = Math.round(srcWidth / COVER_ASPECT);
		sy = Math.round((srcHeight - sh) / 2);
	}

	const scale = Math.min(1, maxWidth / sw, maxHeight / sh);
	const outW = Math.max(1, Math.round(sw * scale));
	const outH = Math.max(1, Math.round(sh * scale));
	return { sx, sy, sw, sh, outW, outH };
}

function blobToDataUrl(blob: Blob): Promise<string> {
	return new Promise((resolve, reject) => {
		const reader = new FileReader();
		reader.onload = () => {
			if (typeof reader.result === 'string') resolve(reader.result);
			else reject(new Error('Could not read the image preview.'));
		};
		reader.onerror = () => reject(new Error('Could not read the image preview.'));
		reader.readAsDataURL(blob);
	});
}

function decodeWithImage(file: File): Promise<{
	source: CanvasImageSource;
	width: number;
	height: number;
	cleanup: () => void;
}> {
	return new Promise((resolve, reject) => {
		const url = URL.createObjectURL(file);
		const img = new Image();
		img.onload = () =>
			resolve({
				source: img,
				width: img.naturalWidth,
				height: img.naturalHeight,
				cleanup: () => URL.revokeObjectURL(url)
			});
		img.onerror = () => {
			URL.revokeObjectURL(url);
			reject(new Error('Could not open that photo. Try a JPG, PNG, or WebP image.'));
		};
		img.src = url;
	});
}

async function decodeImage(file: File): Promise<{
	source: CanvasImageSource;
	width: number;
	height: number;
	cleanup: () => void;
}> {
	if (typeof createImageBitmap === 'function') {
		try {
			const bitmap = await createImageBitmap(file);
			return {
				source: bitmap,
				width: bitmap.width,
				height: bitmap.height,
				cleanup: () => bitmap.close()
			};
		} catch {
			// Fall back to HTMLImageElement for formats createImageBitmap rejects.
		}
	}
	return decodeWithImage(file);
}

/**
 * Center-crop to 16:10, resize down to at most 1200x750, and re-encode via
 * canvas. Re-encoding shrinks multi-megabyte phone photos and strips embedded
 * EXIF/GPS location metadata before anything leaves the browser.
 */
export async function prepareCoverImage(file: File): Promise<PreparedCover> {
	const problem = checkCoverFile(file);
	if (problem) throw new Error(problem);

	const decoded = await decodeImage(file);
	try {
		const { sx, sy, sw, sh, outW, outH } = computeCoverCrop(decoded.width, decoded.height);
		const canvas = document.createElement('canvas');
		canvas.width = outW;
		canvas.height = outH;
		const ctx = canvas.getContext('2d');
		if (!ctx) throw new Error('Could not process that photo in this browser.');
		ctx.drawImage(decoded.source, sx, sy, sw, sh, 0, 0, outW, outH);

		const encode = (type: string, quality: number) =>
			new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));

		const blob = (await encode('image/webp', 0.82)) ?? (await encode('image/jpeg', 0.84));
		if (!blob) throw new Error('Could not process that photo. Try another image.');

		const dataUrl = await blobToDataUrl(blob);
		return { blob, dataUrl, width: outW, height: outH, fileName: file.name };
	} finally {
		decoded.cleanup();
	}
}

/**
 * Upload a prepared cover blob to the public `covers` bucket under the host's
 * folder and return its public URL.
 */
export async function uploadCover(
	db: SupabaseClient,
	userId: string,
	photo: Blob
): Promise<string> {
	const mime =
		photo.type === 'image/jpeg' || photo.type === 'image/png' ? photo.type : 'image/webp';
	const path = newCoverPath(userId, mime);
	const up = await db.storage
		.from(COVER_BUCKET)
		.upload(path, photo, { contentType: mime, cacheControl: '31536000', upsert: false });
	if (up.error) throw toChipInError(up.error);
	return coverPublicUrl(path);
}
