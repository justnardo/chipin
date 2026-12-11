/**
 * Shareable 9:16 vertical "I just chipped in!" celebration card (1080 × 1920)
 * for WhatsApp Status and Instagram/Facebook Stories.
 *
 * Never displays the donor's gift amount — purely celebrates supporting the
 * campaign so supporters feel comfortable posting it publicly.
 */
import { wrapLines } from '#lib/statusImage.ts';

export const BADGE_W = 1080;
export const BADGE_H = 1920;

const INK = '#0c1b1a';
const SURFACE = '#fffdfa';
const AQUA = '#05a39b';
const AQUA_BRIGHT = '#14beb2';
const AQUA_DEEP = '#036d67';
const GOLD = '#f2b01e';
const MUTED = '#5a6b69';

export type DonorBadgeInput = {
	title: string;
	hostName: string;
	coverImage: string;
	link: string;
};

function shortLink(url: string): string {
	return url.replace(/^https?:\/\//i, '').replace(/\/$/, '');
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

export async function makeDonorBadgeImage(input: DonorBadgeInput): Promise<Blob> {
	const canvas = document.createElement('canvas');
	canvas.width = BADGE_W;
	canvas.height = BADGE_H;
	const ctx = canvas.getContext('2d');
	if (!ctx) throw new Error('Canvas unavailable');

	// Deep ink editorial backdrop with aqua + gold radial glow
	ctx.fillStyle = INK;
	ctx.fillRect(0, 0, BADGE_W, BADGE_H);

	const aquaGlow = ctx.createRadialGradient(220, 320, 40, 220, 320, 680);
	aquaGlow.addColorStop(0, 'rgba(5, 163, 155, 0.34)');
	aquaGlow.addColorStop(1, 'rgba(5, 163, 155, 0)');
	ctx.fillStyle = aquaGlow;
	ctx.fillRect(0, 0, BADGE_W, BADGE_H);

	const goldGlow = ctx.createRadialGradient(880, 1520, 40, 880, 1520, 620);
	goldGlow.addColorStop(0, 'rgba(242, 176, 30, 0.24)');
	goldGlow.addColorStop(1, 'rgba(242, 176, 30, 0)');
	ctx.fillStyle = goldGlow;
	ctx.fillRect(0, 0, BADGE_W, BADGE_H);

	// Top brand wordmark centered
	ctx.font = '800 56px "Bricolage Grotesque Variable", system-ui, sans-serif';
	const chipW = ctx.measureText('Chip').width;
	const inW = ctx.measureText('In').width;
	const startX = (BADGE_W - (chipW + inW)) / 2;
	ctx.fillStyle = '#ffffff';
	ctx.fillText('Chip', startX, 160);
	ctx.fillStyle = AQUA_BRIGHT;
	ctx.fillText('In', startX + chipW, 160);
	ctx.fillStyle = GOLD;
	ctx.beginPath();
	ctx.arc(startX + chipW + 10, 110, 8, 0, Math.PI * 2);
	ctx.fill();

	// Celebratory pill + headline
	ctx.font = '800 26px "Figtree Variable", system-ui, sans-serif';
	const badgeLabel = 'NEIGHBOURS HELPING NEIGHBOURS';
	const pillW = ctx.measureText(badgeLabel).width + 56;
	roundRect(ctx, (BADGE_W - pillW) / 2, 224, pillW, 56, 28);
	ctx.fillStyle = 'rgba(20, 190, 178, 0.16)';
	ctx.fill();
	ctx.strokeStyle = 'rgba(20, 190, 178, 0.5)';
	ctx.lineWidth = 2;
	ctx.stroke();
	ctx.fillStyle = AQUA_BRIGHT;
	ctx.textAlign = 'center';
	ctx.fillText(badgeLabel, BADGE_W / 2, 261);

	ctx.fillStyle = '#ffffff';
	ctx.font = '800 84px "Bricolage Grotesque Variable", system-ui, sans-serif';
	ctx.fillText('I just chipped in!', BADGE_W / 2, 384);

	ctx.fillStyle = '#c8d6d4';
	ctx.font = '500 32px "Figtree Variable", system-ui, sans-serif';
	ctx.fillText('Join me in supporting this Bahamian fundraiser.', BADGE_W / 2, 444);

	// Center campaign card
	const cardX = 92;
	const cardY = 520;
	const cardW = BADGE_W - cardX * 2;
	const cardH = 960;
	roundRect(ctx, cardX, cardY, cardW, cardH, 40);
	ctx.fillStyle = SURFACE;
	ctx.fill();

	// Photo inside top of card
	const photoH = 540;
	const img = await loadImage(input.coverImage);
	ctx.save();
	ctx.beginPath();
	ctx.roundRect(cardX, cardY, cardW, photoH, [40, 40, 0, 0]);
	ctx.clip();
	if (img) {
		const scale = Math.max(cardW / img.width, photoH / img.height);
		const dw = img.width * scale;
		const dh = img.height * scale;
		ctx.drawImage(img, cardX + (cardW - dw) / 2, cardY + (photoH - dh) / 2, dw, dh);
	} else {
		ctx.fillStyle = AQUA_DEEP;
		ctx.fillRect(cardX, cardY, cardW, photoH);
	}
	ctx.restore();

	// Card copy
	ctx.textAlign = 'left';
	const innerX = cardX + 54;
	const innerW = cardW - 108;
	let ty = cardY + photoH + 74;

	ctx.fillStyle = INK;
	ctx.font = '800 48px "Bricolage Grotesque Variable", system-ui, sans-serif';
	const titleLines = wrapLines(input.title, innerW, (s) => ctx.measureText(s).width, 3);
	for (const line of titleLines) {
		ctx.fillText(line, innerX, ty);
		ty += 58;
	}

	ty += 16;
	ctx.fillStyle = MUTED;
	ctx.font = '600 28px "Figtree Variable", system-ui, sans-serif';
	ctx.fillText(`Organised by ${input.hostName}`, innerX, ty);

	// Bottom pill inside card
	const cardPillY = cardY + cardH - 96;
	roundRect(ctx, innerX, cardPillY, 440, 56, 28);
	ctx.fillStyle = '#e3f4f2';
	ctx.fill();
	ctx.fillStyle = AQUA_DEEP;
	ctx.font = '700 24px "Figtree Variable", system-ui, sans-serif';
	ctx.fillText('0% platform fee · Direct to host', innerX + 26, cardPillY + 36);

	// Bottom CTA + link
	ctx.textAlign = 'center';
	const ctaY = 1560;
	roundRect(ctx, 180, ctaY, BADGE_W - 360, 108, 54);
	ctx.fillStyle = AQUA;
	ctx.fill();
	ctx.fillStyle = '#ffffff';
	ctx.font = '800 38px "Bricolage Grotesque Variable", system-ui, sans-serif';
	ctx.fillText('Chip in too →', BADGE_W / 2, ctaY + 67);

	ctx.fillStyle = '#c8d6d4';
	ctx.font = '600 28px "Figtree Variable", system-ui, sans-serif';
	ctx.fillText(shortLink(input.link), BADGE_W / 2, 1756);

	return new Promise((resolve, reject) => {
		canvas.toBlob(
			(blob) => (blob ? resolve(blob) : reject(new Error('Export failed'))),
			'image/png'
		);
	});
}
