/**
 * Pure helpers for ChipIn's Bahamian celebration bursts (campaign launch & donor thank-you).
 */

export type CelebrationVariant = 'launch' | 'donate';

export type ConfettiShape = 'ribbon' | 'circle' | 'diamond';

export type ConfettiParticle = {
	x: number;
	y: number;
	vx: number;
	vy: number;
	size: number;
	color: string;
	shape: ConfettiShape;
	rotation: number;
	vRot: number;
	wobble: number;
	wobbleSpeed: number;
	life: number;
	maxLife: number;
};

/** Bahamian sunlight, aquamarine, coral, and seafoam celebration palette. */
export const CELEBRATION_COLORS = [
	'#00abc9', // aquamarine
	'#036d67', // deep ocean aqua
	'#f5b700', // sunlit gold
	'#ffd454', // warm gold glint
	'#f26a4f', // sunset coral
	'#5ee0c4' // shallow seafoam
] as const;

const FIRST_LAUNCH_KEY = 'chipin:first_campaign_launched';
const SHAPES: readonly ConfettiShape[] = ['ribbon', 'ribbon', 'circle', 'diamond'];

/** Extract a clean first name for warm personalised thank-you headings. */
export function firstNameOf(fullName: string): string {
	const trimmed = fullName.trim();
	if (!trimmed) return '';
	return trimmed.split(/\s+/)[0] ?? '';
}

function safeLocalStorage(): Pick<Storage, 'getItem' | 'setItem'> | null {
	try {
		return typeof globalThis !== 'undefined' && 'localStorage' in globalThis
			? globalThis.localStorage
			: null;
	} catch {
		return null;
	}
}

/**
 * Record a campaign launch and return whether it is the host's first recorded launch
 * in this browser (and no existing draft campaigns were already stored).
 */
export function markFirstCampaignLaunch(
	existingCount = 0,
	storage?: Pick<Storage, 'getItem' | 'setItem'> | null
): boolean {
	const store = storage === undefined ? safeLocalStorage() : storage;
	if (existingCount > 0) {
		try {
			store?.setItem(FIRST_LAUNCH_KEY, '1');
		} catch {
			// Ignore storage errors (private browsing / quota / blocked cookies).
		}
		return false;
	}
	try {
		const seen = store?.getItem(FIRST_LAUNCH_KEY) === '1';
		store?.setItem(FIRST_LAUNCH_KEY, '1');
		return !seen;
	} catch {
		return true;
	}
}

/**
 * Create a joyful twin-cannon + center shimmer burst of confetti particles sized to the viewport.
 */
export function createConfettiParticles(
	width: number,
	height: number,
	variant: CelebrationVariant = 'launch',
	rand: () => number = Math.random
): ConfettiParticle[] {
	const count = variant === 'launch' ? 78 : 64;
	const particles: ConfettiParticle[] = [];
	const safeW = Math.max(320, width);
	const safeH = Math.max(480, height);
	const speedScale = Math.min(1.15, Math.max(0.75, safeH / 840));

	for (let i = 0; i < count; i++) {
		const group = i % 3; // 0 = left cannon, 1 = right cannon, 2 = top center shower
		let x: number;
		let y: number;
		let vx: number;
		let vy: number;

		if (group === 0) {
			x = safeW * (0.04 + rand() * 0.14);
			y = safeH * (0.58 + rand() * 0.22);
			vx = (2.6 + rand() * 6.2) * (safeW / 900);
			vy = -(9.5 + rand() * 7.5) * speedScale;
		} else if (group === 1) {
			x = safeW * (0.82 + rand() * 0.14);
			y = safeH * (0.58 + rand() * 0.22);
			vx = -(2.6 + rand() * 6.2) * (safeW / 900);
			vy = -(9.5 + rand() * 7.5) * speedScale;
		} else {
			x = safeW * (0.22 + rand() * 0.56);
			y = safeH * (0.06 + rand() * 0.16);
			vx = (rand() - 0.5) * 4.4;
			vy = -(3.2 + rand() * 4.5) * speedScale;
		}

		const maxLife = 135 + Math.floor(rand() * 75);
		particles.push({
			x,
			y,
			vx,
			vy,
			size: 6 + rand() * 6,
			color: CELEBRATION_COLORS[Math.floor(rand() * CELEBRATION_COLORS.length)],
			shape: SHAPES[Math.floor(rand() * SHAPES.length)],
			rotation: rand() * Math.PI * 2,
			vRot: (rand() - 0.5) * 0.22,
			wobble: rand() * Math.PI * 2,
			wobbleSpeed: 0.08 + rand() * 0.1,
			life: 0,
			maxLife
		});
	}

	return particles;
}
