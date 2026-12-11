/**
 * Printable A4 community flyer (1240 × 1754) with a scannable QR code for
 * church bulletins, barbershops, fish-fry boards, offices, and WhatsApp.
 *
 * Rendered entirely in the browser on an HTML5 canvas using `qrcode`, so hosts
 * can download or share an up-to-date poster in one tap.
 */
import QRCode from 'qrcode';
import { wrapLines } from '#lib/statusImage.ts';

export const FLYER_W = 1240;
export const FLYER_H = 1754;

const INK = '#0c1b1a';
const PAPER = '#fbf7ee';
const SURFACE = '#fffdfa';
const AQUA = '#05a39b';
const AQUA_DEEP = '#036d67';
const GOLD = '#f2b01e';
const MUTED = '#5a6b69';
const LINE = '#e2d8c4';

export type FlyerInput = {
	title: string;
	hostName: string;
	location?: string;
	coverImage: string;
	goalCents: number;
	/** Full campaign URL encoded into the QR code and printed underneath. */
	link: string;
};

function shortLink(url: string): string {
	return url.replace(/^https?:\/\//i, '').replace(/\/$/, '');
}

function formatGoalShort(cents: number): string {
	const dollars = Math.max(0, Math.round(cents / 100));
	return `BSD $${dollars.toLocaleString('en-US')}`;
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
	if (!src) return Promise.resolve(null);
	return new Promise((resolve) => {
		const img = new Image();
		img.crossOrigin = 'anonymous';
		img.onload = () => resolve(img);
		img.onerror = () => resolve(null);
		img.src = src;
	});
}

function roundRect(
	ctx: CanvasRenderingContext2D,
	x: number,
	y: number,
	w: number,
	h: number,
	r: number
) {
	ctx.beginPath();
	ctx.roundRect(x, y, w, h, r);
}

export async function makeCampaignFlyer(input: FlyerInput): Promise<Blob> {
	const canvas = document.createElement('canvas');
	canvas.width = FLYER_W;
	canvas.height = FLYER_H;
	const ctx = canvas.getContext('2d');
	if (!ctx) throw new Error('Canvas unavailable');

	// Warm paper background
	ctx.fillStyle = PAPER;
	ctx.fillRect(0, 0, FLYER_W, FLYER_H);

	// Top aqua-to-gold brand ribbon
	const grad = ctx.createLinearGradient(0, 0, FLYER_W, 0);
	grad.addColorStop(0, AQUA_DEEP);
	grad.addColorStop(0.65, AQUA);
	grad.addColorStop(1, GOLD);
	ctx.fillStyle = grad;
	ctx.fillRect(0, 0, FLYER_W, 18);

	// Header brand row
	const padX = 88;
	ctx.font = '800 54px "Bricolage Grotesque Variable", system-ui, sans-serif';
	ctx.fillStyle = INK;
	ctx.fillText('Chip', padX, 110);
	const chipW = ctx.measureText('Chip').width;
	ctx.fillStyle = AQUA;
	ctx.fillText('In', padX + chipW, 110);
	ctx.fillStyle = GOLD;
	ctx.beginPath();
	ctx.arc(padX + chipW + 10, 62, 8, 0, Math.PI * 2);
	ctx.fill();

	// Top-right 0% fee badge
	ctx.font = '700 24px "Figtree Variable", system-ui, sans-serif';
	const pillText = '0% platform fee · Direct to host';
	const pillW = ctx.measureText(pillText).width + 48;
	roundRect(ctx, FLYER_W - padX - pillW, 66, pillW, 54, 27);
	ctx.fillStyle = '#e3f4f2';
	ctx.fill();
	ctx.fillStyle = AQUA_DEEP;
	ctx.fillText(pillText, FLYER_W - padX - pillW + 24, 101);

	// Cover photo card
	const photoX = padX;
	const photoY = 160;
	const photoW = FLYER_W - padX * 2;
	const photoH = 580;

	const img = await loadImage(input.coverImage);
	ctx.save();
	roundRect(ctx, photoX, photoY, photoW, photoH, 32);
	ctx.clip();
	if (img) {
		const scale = Math.max(photoW / img.width, photoH / img.height);
		const dw = img.width * scale;
		const dh = img.height * scale;
		ctx.drawImage(img, photoX + (photoW - dw) / 2, photoY + (photoH - dh) / 2, dw, dh);
	} else {
		ctx.fillStyle = INK;
		ctx.fillRect(photoX, photoY, photoW, photoH);
	}
	ctx.restore();

	// Subtle photo border
	roundRect(ctx, photoX, photoY, photoW, photoH, 32);
	ctx.strokeStyle = LINE;
	ctx.lineWidth = 3;
	ctx.stroke();

	// Title + host + goal block
	let cursorY = photoY + photoH + 74;
	ctx.fillStyle = AQUA_DEEP;
	ctx.font = '800 24px "Figtree Variable", system-ui, sans-serif';
	ctx.fillText('COMMUNITY FUNDRAISER', padX, cursorY);
	cursorY += 56;

	ctx.fillStyle = INK;
	ctx.font = '800 58px "Bricolage Grotesque Variable", system-ui, sans-serif';
	const titleLines = wrapLines(input.title, FLYER_W - padX * 2, (s) => ctx.measureText(s).width, 3);
	for (const line of titleLines) {
		ctx.fillText(line, padX, cursorY);
		cursorY += 68;
	}

	cursorY += 8;
	ctx.fillStyle = MUTED;
	ctx.font = '600 28px "Figtree Variable", system-ui, sans-serif';
	const byLine = input.location
		? `Organised by ${input.hostName} · ${input.location}`
		: `Organised by ${input.hostName}`;
	ctx.fillText(byLine, padX, cursorY);

	if (input.goalCents > 0) {
		cursorY += 46;
		ctx.fillStyle = AQUA_DEEP;
		ctx.font = '800 30px "Figtree Variable", system-ui, sans-serif';
		ctx.fillText(`Goal: ${formatGoalShort(input.goalCents)}`, padX, cursorY);
	}

	// Bottom QR scan card (deep ink editorial callout)
	const qrCardY = FLYER_H - 470;
	const qrCardH = 380;
	roundRect(ctx, padX, qrCardY, FLYER_W - padX * 2, qrCardH, 36);
	ctx.fillStyle = INK;
	ctx.fill();

	// Render scannable QR code on white rounded plate
	const qrSize = 276;
	const qrPlateX = padX + 52;
	const qrPlateY = qrCardY + (qrCardH - qrSize - 24) / 2;
	roundRect(ctx, qrPlateX, qrPlateY, qrSize + 24, qrSize + 24, 24);
	ctx.fillStyle = SURFACE;
	ctx.fill();

	const qrCanvas = document.createElement('canvas');
	await QRCode.toCanvas(qrCanvas, input.link, {
		width: qrSize,
		margin: 1,
		color: { dark: INK, light: '#ffffff' }
	});
	ctx.drawImage(qrCanvas, qrPlateX + 12, qrPlateY + 12, qrSize, qrSize);

	// QR instructions on right side of dark card
	const textX = qrPlateX + qrSize + 72;
	const textMaxW = FLYER_W - padX - textX - 40;
	ctx.fillStyle = GOLD;
	ctx.font = '800 24px "Figtree Variable", system-ui, sans-serif';
	ctx.fillText('SCAN TO CHIP IN', textX, qrCardY + 104);

	ctx.fillStyle = '#ffffff';
	ctx.font = '800 42px "Bricolage Grotesque Variable", system-ui, sans-serif';
	const ctaLines = wrapLines(
		'Point your phone camera here to support directly.',
		textMaxW,
		(s) => ctx.measureText(s).width,
		2
	);
	let ty = qrCardY + 162;
	for (const line of ctaLines) {
		ctx.fillText(line, textX, ty);
		ty += 52;
	}

	ctx.fillStyle = '#c8d6d4';
	ctx.font = '600 24px "Figtree Variable", system-ui, sans-serif';
	const linkLines = wrapLines(shortLink(input.link), textMaxW, (s) => ctx.measureText(s).width, 2);
	ty += 24;
	for (const line of linkLines) {
		ctx.fillText(line, textX, ty);
		ty += 34;
	}

	// Footer whisper
	ctx.fillStyle = MUTED;
	ctx.font = '600 22px "Figtree Variable", system-ui, sans-serif';
	ctx.fillText(
		'Every dollar transfers straight from your Bahamian bank to the organiser — ChipIn never holds funds.',
		padX,
		FLYER_H - 38
	);

	return new Promise((resolve, reject) => {
		canvas.toBlob(
			(blob) => (blob ? resolve(blob) : reject(new Error('Export failed'))),
			'image/png'
		);
	});
}
