/**
 * A WhatsApp Status image for a campaign: 1080 × 1920, the campaign photo on
 * top, then the title, who is hosting, a progress bar and where to give.
 *
 * Drawn in the browser on a canvas, so it costs nothing to make and always
 * shows today's total. The layout maths lives in pure functions so it can be
 * tested without a canvas.
 */

export const STATUS_W = 1080;
export const STATUS_H = 1920;

/**
 * Where the card, the gold button and the link sit. The link has to land
 * inside the 1920px canvas: an earlier layout put it at y=1990, so the image
 * went out with no address on it.
 */
export const STATUS_LAYOUT = {
	cardY: 700,
	cardH: 880,
	ctaGap: 50,
	ctaH: 120,
	/** Link baseline, measured from the top of the gold button. */
	linkOffset: 205
} as const;

const INK = '#0c1b1a';
const PAPER = '#fbf7ee';
const AQUA = '#05a39b';
const AQUA_DEEP = '#036d67';
const GOLD = '#f2b01e';
const GOLD_DEEP = '#d9971a';
const MUTED = '#5a6b69';
const TRACK = '#e9e1d1';

export type StatusInput = {
	title: string;
	hostName: string;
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

	// Background.
	ctx.fillStyle = INK;
	ctx.fillRect(0, 0, STATUS_W, STATUS_H);

	// Photo, cropped to fill the top 900px.
	const photoH = 900;
	const img = await loadImage(input.coverImage);
	if (img) {
		const scale = Math.max(STATUS_W / img.width, photoH / img.height);
		const w = img.width * scale;
		const h = img.height * scale;
		ctx.drawImage(img, (STATUS_W - w) / 2, (photoH - h) * 0.42, w, h);
	}
	const fade = ctx.createLinearGradient(0, photoH - 260, 0, photoH);
	fade.addColorStop(0, 'rgba(12,27,26,0)');
	fade.addColorStop(1, 'rgba(12,27,26,0.85)');
	ctx.fillStyle = fade;
	ctx.fillRect(0, photoH - 260, STATUS_W, 260);

	// Wordmark, top left, on a soft pill so it reads on any photo.
	ctx.font = `800 56px ${DISPLAY}`;
	const markW = ctx.measureText('ChipIn').width;
	ctx.fillStyle = 'rgba(251,247,238,0.92)';
	roundRect(ctx, 56, 56, markW + 64, 92, 46);
	ctx.fill();
	ctx.fillStyle = INK;
	ctx.fillText('Chip', 88, 120);
	ctx.fillStyle = AQUA;
	ctx.fillText('In', 88 + ctx.measureText('Chip').width, 120);

	// The card.
	const cardX = 56;
	const { cardY, cardH, ctaGap, ctaH, linkOffset } = STATUS_LAYOUT;
	const cardW = STATUS_W - 112;
	ctx.fillStyle = PAPER;
	roundRect(ctx, cardX, cardY, cardW, cardH, 48);
	ctx.fill();

	const pad = 64;
	const textX = cardX + pad;
	const textW = cardW - pad * 2;
	let y = cardY + pad + 8;

	if (input.kicker) {
		ctx.font = `700 34px ${BODY}`;
		ctx.fillStyle = AQUA_DEEP;
		ctx.fillText(input.kicker.toUpperCase(), textX, y + 28);
		y += 64;
	}

	ctx.font = `700 76px ${DISPLAY}`;
	ctx.fillStyle = INK;
	const titleLines = wrapLines(input.title, textW, (s) => ctx.measureText(s).width, 3);
	for (const line of titleLines) {
		y += 84;
		ctx.fillText(line, textX, y);
	}

	ctx.font = `500 38px ${BODY}`;
	ctx.fillStyle = MUTED;
	y += 70;
	ctx.fillText(
		wrapLines(`Hosted by ${input.hostName}`, textW, (s) => ctx.measureText(s).width, 1)[0],
		textX,
		y
	);

	// Money.
	const pct = percentOf(input.raisedCents, input.goalCents);
	y += 110;
	ctx.font = `700 96px ${DISPLAY}`;
	ctx.fillStyle = INK;
	ctx.fillText(money(input.raisedCents), textX, y);
	ctx.font = `700 64px ${DISPLAY}`;
	ctx.fillStyle = AQUA_DEEP;
	const pctText = `${pct}%`;
	ctx.fillText(pctText, textX + textW - ctx.measureText(pctText).width, y);
	y += 54;
	ctx.font = `500 36px ${BODY}`;
	ctx.fillStyle = MUTED;
	ctx.fillText(`of ${money(input.goalCents)} goal`, textX, y);

	// Bar with the gold coin.
	y += 50;
	const barH = 28;
	ctx.fillStyle = TRACK;
	roundRect(ctx, textX, y, textW, barH, barH / 2);
	ctx.fill();
	const fillW = Math.max(barH, (textW * pct) / 100);
	const grad = ctx.createLinearGradient(textX, 0, textX + fillW, 0);
	grad.addColorStop(0, AQUA_DEEP);
	grad.addColorStop(1, AQUA);
	ctx.fillStyle = grad;
	roundRect(ctx, textX, y, fillW, barH, barH / 2);
	ctx.fill();
	const coinX = Math.min(textX + textW - 26, Math.max(textX + 26, textX + fillW));
	ctx.beginPath();
	ctx.arc(coinX, y + barH / 2, 30, 0, Math.PI * 2);
	ctx.fillStyle = GOLD;
	ctx.fill();
	ctx.lineWidth = 6;
	ctx.strokeStyle = GOLD_DEEP;
	ctx.stroke();

	if (input.deadline) {
		y += barH + 70;
		ctx.font = `700 38px ${BODY}`;
		ctx.fillStyle = INK;
		ctx.fillText(input.deadline, textX, y);
	}

	// Call to action, below the card.
	const ctaY = cardY + cardH + ctaGap;
	ctx.fillStyle = GOLD;
	roundRect(ctx, cardX, ctaY, cardW, ctaH, ctaH / 2);
	ctx.fill();
	ctx.font = `800 46px ${BODY}`;
	ctx.fillStyle = INK;
	const cta = 'Chip in from your own bank';
	ctx.fillText(cta, (STATUS_W - ctx.measureText(cta).width) / 2, ctaY + 76);

	ctx.font = `600 38px ${BODY}`;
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
