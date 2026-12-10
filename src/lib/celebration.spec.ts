import { describe, expect, it } from 'vitest';
import {
	CELEBRATION_COLORS,
	createConfettiParticles,
	firstNameOf,
	markFirstCampaignLaunch
} from './celebration';

describe('celebration helpers', () => {
	it('extracts a clean first name for donor greetings', () => {
		expect(firstNameOf('Devon Rolle')).toBe('Devon');
		expect(firstNameOf('  Shantel   Stubbs ')).toBe('Shantel');
		expect(firstNameOf('')).toBe('');
		expect(firstNameOf('   ')).toBe('');
	});

	it('tracks first campaign launch once per storage instance', () => {
		const map = new Map<string, string>();
		const store = {
			getItem: (k: string) => map.get(k) ?? null,
			setItem: (k: string, v: string) => {
				map.set(k, v);
			}
		};

		expect(markFirstCampaignLaunch(0, store)).toBe(true);
		expect(markFirstCampaignLaunch(0, store)).toBe(false);
		expect(markFirstCampaignLaunch(2, store)).toBe(false);
	});

	it('returns false when existing campaigns already exist even on a fresh flag', () => {
		const map = new Map<string, string>();
		const store = {
			getItem: (k: string) => map.get(k) ?? null,
			setItem: (k: string, v: string) => {
				map.set(k, v);
			}
		};
		expect(markFirstCampaignLaunch(1, store)).toBe(false);
	});

	it('does not throw when localStorage access throws SecurityError', () => {
		const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
		Object.defineProperty(globalThis, 'localStorage', {
			configurable: true,
			get() {
				throw new DOMException('Blocked by site settings', 'SecurityError');
			}
		});
		try {
			expect(markFirstCampaignLaunch(0)).toBe(true);
			expect(markFirstCampaignLaunch(2)).toBe(false);
		} finally {
			if (original) Object.defineProperty(globalThis, 'localStorage', original);
			else delete (globalThis as { localStorage?: unknown }).localStorage;
		}
	});

	it('creates brand-colored confetti bursts sized to viewport for launch and donate', () => {
		let seed = 0.25;
		const deterministicRand = () => {
			seed = (seed * 9301 + 49297) % 233280;
			return seed / 233280;
		};

		const launch = createConfettiParticles(1280, 920, 'launch', deterministicRand);
		const donate = createConfettiParticles(390, 844, 'donate', deterministicRand);

		expect(launch.length).toBeGreaterThan(donate.length);
		for (const p of [...launch, ...donate]) {
			expect(CELEBRATION_COLORS).toContain(p.color);
			expect(Number.isFinite(p.x)).toBe(true);
			expect(Number.isFinite(p.y)).toBe(true);
			expect(p.maxLife).toBeGreaterThan(100);
		}
	});
});
