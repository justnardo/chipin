/**
 * A WhatsApp Status image for a campaign: 1080 × 1920, the campaign photo on
 * top, then the title, who is hosting, a progress bar and where to give.
 *
 * Drawn in the browser on a canvas, so it costs nothing to make and always
 * shows today's total. The layout maths lives in pure functions so it can be
 * tested without a canvas.
 */

import QRCode from 'qrcode';

export const STATUS_W = 1080;
export const STATUS_H = 1920;

/**
 * Where the card, the gold button and the link sit. The link has to land
 * inside the 1920px canvas: an earlier layout put it at y=1990, so the image
 * went out with no address on it.
 */
export const STATUS_LAYOUT = {
	cardY: 680,
	cardH: 900,
	ctaGap: 50,
	ctaH: 120,
	/** Link baseline, measured from the top of the gold button. */
	linkOffset: 205
} as const;

const INK = '#0c1b1a';
const PAPER = '#fbf7ee';
const SURFACE = '#fffdfa';
const AQUA = '#05a39b';
const AQUA_DEEP = '#036d67';
const GOLD = '#f2b01e';
const GOLD_DEEP = '#d9971a';
const MUTED = '#5a6b69';
const TRACK = '#e9e1d1';
const LINE = '#e2d8c4';

export type StatusInput = {
	title: string;
	hostName: string;
	location?: string;
	coverImage: string;
	raisedCents: number;
	goalCents: number;
	/** "12 days left", or '' */
	deadline: string;
	/** Shown in full at the bottom, e.g. chipin242.com/c/choir-trip */
	link: string;
	/** "Ava is fundraising for", when made from a team page. */
	kicker?: string;
};

export function percentOf(raised: number, goal: number): number {
	if (!(goal > 0)) return 0;
	return Math.max(0, Math.min(100, Math.round((raised / goal) * 100)));
}

/** Greedy word wrap by a width-measuring function, capped at maxLines with an ellipsis. */
export function wrapLines(
	text: string,
	maxWidth: number,
	measure: (s: string) => number,
	maxLines: number
): string[] {
	const words = text.trim().split(/\s+/).filter(Boolean);
	const lines: string[] = [];
	let line = '';
	for (const word of words) {
		const next = line ? `${line} ${word}` : word;
		if (measure(next) <= maxWidth || !line) {
			line = next;
		} else {
			lines.push(line);
			line = word;
		}
	}
	if (line) lines.push(line);
	const fit = (l: string) => {
		let out = l;
		while (out.length > 1 && measure(`${out}…`) > maxWidth) out = out.slice(0, -1).trimEnd();
		return `${out}…`;
	};
	const kept = lines.slice(0, maxLines).map((l) => (measure(l) > maxWidth ? fit(l) : l));
	if (lines.length > maxLines && !kept[maxLines - 1].endsWith('…')) {
		kept[maxLines - 1] = fit(kept[maxLines - 1]);
	}
	return kept;
}

/** "chipin242.com/c/choir-trip" from a full URL. */
export function displayLink(url: string): string {
	return url.replace(/^https?:\/\//, '').replace(/\/$/, '');
}

function money(cents: number): string {
	return new Intl.NumberFormat('en-BS', {
		style: 'currency',
		currency: 'BSD',
		maximumFractionDigits: 0
	}).format(cents / 100);
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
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
	ctx.moveTo(x + r, y);
	ctx.arcTo(x + w, y, x + w, y + h, r);
	ctx.arcTo(x + w, y + h, x, y + h, r);
	ctx.arcTo(x, y + h, x, y, r);
	ctx.arcTo(x, y, x + w, y, r);
	ctx.closePath();
}

const DISPLAY = "'Bricolage Grotesque Variable', 'Arial Rounded MT Bold', sans-serif";
const BODY = "'Figtree Variable', Arial, sans-serif";

/** Draws the image and returns it as a PNG blob. Browser only. */
export async function makeStatusImage(input: StatusInput): Promise<Blob> {
	if (document.fonts) {
		await Promise.all([
			document.fonts.load(`700 80px ${DISPLAY}`),
			document.fonts.load(`600 40px ${BODY}`)
		]).catch(() => undefined);
	}
	const canvas = document.createElement('canvas');
	canvas.width = STATUS_W;
	canvas.height = STATUS_H;
	const ctx = canvas.getContext('2d');
	if (!ctx) throw new Error('This browser cannot make images.');

	// Rich deep-teal night backdrop.
	const bgGrad = ctx.createLinearGradient(0, 0, 0, STATUS_H);
	bgGrad.addColorStop(0, '#091f1e');
	bgGrad.addColorStop(0.55, INK);
	bgGrad.addColorStop(1, '#072a28');
	ctx.fillStyle = bgGrad;
	ctx.fillRect(0, 0, STATUS_W, STATUS_H);

	// Photo, cropped to fill the top 880px.
	const photoH = 880;
	const img = await loadImage(input.coverImage);
	if (img) {
		const scale = Math.max(STATUS_W / img.width, photoH / img.height);
		const w = img.width * scale;
		const h = img.height * scale;
		ctx.drawImage(img, (STATUS_W - w) / 2, (photoH - h) * 0.4, w, h);
	}
	// Top subtle legibility scrim.
	const topFade = ctx.createLinearGradient(0, 0, 0, 220);
	topFade.addColorStop(0, 'rgba(9,31,30,0.55)');
	topFade.addColorStop(1, 'rgba(9,31,30,0)');
	ctx.fillStyle = topFade;
	ctx.fillRect(0, 0, STATUS_W, 220);

	// Bottom fade into the deep-teal background.
	const fade = ctx.createLinearGradient(0, photoH - 320, 0, photoH);
	fade.addColorStop(0, 'rgba(12,27,26,0)');
	fade.addColorStop(1, 'rgba(12,27,26,0.96)');
	ctx.fillStyle = fade;
	ctx.fillRect(0, photoH - 320, STATUS_W, 320);

	// Top-left ChipIn pill with the C + gold-chip emblem.
	ctx.font = `800 46px ${DISPLAY}`;
	const chipW = ctx.measureText('Chip').width;
	const inW = ctx.measureText('In').width;
	const pillW = 64 + 18 + chipW + inW + 46;
	ctx.fillStyle = 'rgba(251,247,238,0.95)';
	roundRect(ctx, 56, 56, pillW, 88, 44);
	ctx.fill();

	// Mini C + gold chip emblem inside pill.
	const iconX = 72;
	const iconY = 70;
	const iconSize = 60;
	const iconGrad = ctx.createLinearGradient(iconX, iconY, iconX + iconSize, iconY + iconSize);
	iconGrad.addColorStop(0, AQUA);
	iconGrad.addColorStop(1, AQUA_DEEP);
	ctx.fillStyle = iconGrad;
	roundRect(ctx, iconX, iconY, iconSize, iconSize, 18);
	ctx.fill();
	ctx.beginPath();
	ctx.arc(iconX + 30, iconY + 30, 15, 0.25 * Math.PI, 1.75 * Math.PI);
	ctx.strokeStyle = SURFACE;
	ctx.lineWidth = 7.5;
	ctx.lineCap = 'round';
	ctx.stroke();
	ctx.beginPath();
	ctx.arc(iconX + 41, iconY + 30, 5.5, 0, Math.PI * 2);
	ctx.fillStyle = GOLD;
	ctx.fill();

	ctx.fillStyle = INK;
	ctx.fillText('Chip', iconX + iconSize + 16, 116);
	ctx.fillStyle = AQUA_DEEP;
	ctx.fillText('In', iconX + iconSize + 16 + chipW, 116);

	// Top-right Island / Location pill (if provided).
	if (input.location?.trim()) {
		ctx.font = `700 30px ${BODY}`;
		const locText = wrapLines(input.location.trim(), 360, (s) => ctx.measureText(s).width, 1)[0];
		const locW = ctx.measureText(locText).width + 52;
		ctx.fillStyle = 'rgba(12,27,26,0.72)';
		roundRect(ctx, STATUS_W - 56 - locW, 64, locW, 72, 36);
		ctx.fill();
		ctx.strokeStyle = 'rgba(251,247,238,0.28)';
		ctx.lineWidth = 2;
		ctx.stroke();
		ctx.fillStyle = PAPER;
		ctx.fillText(locText, STATUS_W - 56 - locW + 26, 110);
	}

	// The floating warm-paper card.
	const cardX = 56;
	const { cardY, cardH, ctaGap, ctaH, linkOffset } = STATUS_LAYOUT;
	const cardW = STATUS_W - 112;
	ctx.save();
	ctx.shadowColor = 'rgba(0,0,0,0.34)';
	ctx.shadowBlur = 44;
	ctx.shadowOffsetY = 18;
	ctx.fillStyle = PAPER;
	roundRect(ctx, cardX, cardY, cardW, cardH, 48);
	ctx.fill();
	ctx.restore();

	// Subtle top brand accent bar inside the card.
	ctx.save();
	roundRect(ctx, cardX, cardY, cardW, cardH, 48);
	ctx.clip();
	const barGrad = ctx.createLinearGradient(cardX, cardY, cardX + cardW, cardY);
	barGrad.addColorStop(0, AQUA_DEEP);
	barGrad.addColorStop(0.65, AQUA);
	barGrad.addColorStop(1, GOLD);
	ctx.fillStyle = barGrad;
	ctx.fillRect(cardX, cardY, cardW, 14);
	ctx.restore();

	const pad = 60;
	const textX = cardX + pad;
	const textW = cardW - pad * 2;
	let y = cardY + pad + 18;

	if (input.kicker) {
		ctx.font = `800 30px ${BODY}`;
		ctx.fillStyle = AQUA_DEEP;
		ctx.fillText(input.kicker.toUpperCase(), textX, y + 24);
		y += 54;
	}

	ctx.font = `700 68px ${DISPLAY}`;
	ctx.fillStyle = INK;
	const titleLines = wrapLines(input.title, textW, (s) => ctx.measureText(s).width, 3);
	for (const line of titleLines) {
		y += 76;
		ctx.fillText(line, textX, y);
	}

	ctx.font = `600 34px ${BODY}`;
	ctx.fillStyle = MUTED;
	y += 58;
	ctx.fillText(
		wrapLines(`Hosted by ${input.hostName}`, textW, (s) => ctx.measureText(s).width, 1)[0],
		textX,
		y
	);

	// Progress block + bottom QR footer anchored cleanly inside the card.
	const pct = percentOf(input.raisedCents, input.goalCents);
	const moneyY = cardY + cardH - 365;
	ctx.font = `700 88px ${DISPLAY}`;
	ctx.fillStyle = INK;
	ctx.fillText(money(input.raisedCents), textX, moneyY);

	// Funded percentage pill on right.
	ctx.font = `800 42px ${DISPLAY}`;
	const pctText = `${pct}%`;
	const pctW = ctx.measureText(pctText).width + 44;
	roundRect(ctx, textX + textW - pctW, moneyY - 64, pctW, 68, 34);
	ctx.fillStyle = '#e3f4f2';
	ctx.fill();
	ctx.fillStyle = AQUA_DEEP;
	ctx.fillText(pctText, textX + textW - pctW + 22, moneyY - 16);

	const goalY = moneyY + 48;
	ctx.font = `600 34px ${BODY}`;
	ctx.fillStyle = MUTED;
	ctx.fillText(`raised of ${money(input.goalCents)} goal`, textX, goalY);

	// Progress bar with the gold coin.
	const barY = goalY + 34;
	const barH = 26;
	ctx.fillStyle = TRACK;
	roundRect(ctx, textX, barY, textW, barH, barH / 2);
	ctx.fill();
	const fillW = Math.max(barH, (textW * pct) / 100);
	const grad = ctx.createLinearGradient(textX, 0, textX + fillW, 0);
	grad.addColorStop(0, AQUA_DEEP);
	grad.addColorStop(1, AQUA);
	ctx.fillStyle = grad;
	roundRect(ctx, textX, barY, fillW, barH, barH / 2);
	ctx.fill();
	const coinX = Math.min(textX + textW - 24, Math.max(textX + 24, textX + fillW));
	ctx.beginPath();
	ctx.arc(coinX, barY + barH / 2, 26, 0, Math.PI * 2);
	ctx.fillStyle = GOLD;
	ctx.fill();
	ctx.lineWidth = 6;
	ctx.strokeStyle = GOLD_DEEP;
	ctx.stroke();

	// Divider line above QR + metadata strip.
	const footerTop = cardY + cardH - 216;
	ctx.strokeStyle = LINE;
	ctx.lineWidth = 2;
	ctx.beginPath();
	ctx.moveTo(textX, footerTop);
	ctx.lineTo(textX + textW, footerTop);
	ctx.stroke();

	// Left side of card footer: 0% platform fee + deadline badge.
	let footY = footerTop + 54;
	ctx.font = `700 32px ${BODY}`;
	ctx.fillStyle = AQUA_DEEP;
	ctx.fillText('0% platform fee · Direct bank transfer', textX, footY);
	footY += 48;
	ctx.font = `600 30px ${BODY}`;
	ctx.fillStyle = INK;
	ctx.fillText(input.deadline || 'Scan the QR code or tap the link below', textX, footY);
	if (input.deadline) {
		footY += 44;
		ctx.font = `500 28px ${BODY}`;
		ctx.fillStyle = MUTED;
		ctx.fillText('Scan the QR code or tap the link below', textX, footY);
	}

	// Right side of card footer: crisp scannable QR code tile.
	const qrSize = 152;
	const qrBox = qrSize + 24;
	const qrX = textX + textW - qrBox;
	const qrY = footerTop + 22;
	ctx.fillStyle = SURFACE;
	roundRect(ctx, qrX, qrY, qrBox, qrBox, 22);
	ctx.fill();
	ctx.strokeStyle = LINE;
	ctx.lineWidth = 2;
	ctx.stroke();
	try {
		const qrCanvas = document.createElement('canvas');
		await QRCode.toCanvas(qrCanvas, input.link, {
			width: qrSize,
			margin: 1,
			color: { dark: INK, light: SURFACE }
		});
		ctx.drawImage(qrCanvas, qrX + 12, qrY + 12, qrSize, qrSize);
	} catch {
		// If QR generation fails, the printed link below still works.
	}

	// Call to action pill below the card.
	const ctaY = cardY + cardH + ctaGap;
	ctx.fillStyle = GOLD;
	roundRect(ctx, cardX, ctaY, cardW, ctaH, ctaH / 2);
	ctx.fill();
	ctx.font = `800 44px ${BODY}`;
	ctx.fillStyle = INK;
	const cta = 'Chip in from your own bank';
	ctx.fillText(cta, (STATUS_W - ctx.measureText(cta).width) / 2, ctaY + 75);

	ctx.font = `600 36px ${BODY}`;
	ctx.fillStyle = PAPER;
	const link = displayLink(input.link);
	const linkLine = wrapLines(link, cardW, (s) => ctx.measureText(s).width, 1)[0];
	ctx.fillText(linkLine, (STATUS_W - ctx.measureText(linkLine).width) / 2, ctaY + linkOffset);

	return await new Promise<Blob>((resolve, reject) =>
		canvas.toBlob(
			(b) => (b ? resolve(b) : reject(new Error('Could not make the image.'))),
			'image/png'
		)
	);
}

/**
 * Hand the image to the phone's share sheet (where WhatsApp → Status lives),
 * or download it where sharing files isn't supported.
 */
export async function shareOrDownload(
	blob: Blob,
	fileName: string,
	text: string
): Promise<'shared' | 'downloaded'> {
	const file = new File([blob], fileName, { type: 'image/png' });
	const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
	if (nav.share && nav.canShare?.({ files: [file] })) {
		try {
			await nav.share({ files: [file], text });
			return 'shared';
		} catch (err) {
			if (err instanceof DOMException && err.name === 'AbortError') return 'shared';
		}
	}
	const url = URL.createObjectURL(blob);
	const a = document.createElement('a');
	a.href = url;
	a.download = fileName;
	document.body.appendChild(a);
	a.click();
	a.remove();
	setTimeout(() => URL.revokeObjectURL(url), 2000);
	return 'downloaded';
}
