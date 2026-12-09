/**
 * Putting ChipIn on the home screen.
 *
 * Android and desktop Chrome or Edge fire `beforeinstallprompt`; we keep it and
 * show our own button, which calls the browser's install sheet. iPhone and iPad
 * have no such event: Safari only installs from Share, then Add to Home Screen,
 * so there we show those two steps instead.
 *
 * The event fires once, early, so `startInstallWatch` runs from the root layout
 * rather than from the menu, which may not be open yet.
 */
import { browser } from '$app/environment';

type InstallEvent = Event & {
	prompt: () => Promise<void>;
	userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
};

export const install = $state<{
	/** The browser can show its own install sheet right now. */
	canPrompt: boolean;
	/** iPhone or iPad Safari, where the steps are manual. */
	ios: boolean;
	/** Already opened from the home screen, or just installed. */
	installed: boolean;
}>({ canPrompt: false, ios: false, installed: false });

let deferred: InstallEvent | null = null;
let started = false;

/** True when this device is an iPhone or iPad (iPadOS reports as a Mac with touch). */
export function isIos(userAgent: string, maxTouchPoints: number): boolean {
	if (/iPhone|iPad|iPod/.test(userAgent)) return true;
	return /Macintosh/.test(userAgent) && maxTouchPoints > 1;
}

export function startInstallWatch(): void {
	if (!browser || started) return;
	started = true;

	const standalone =
		window.matchMedia?.('(display-mode: standalone)').matches ||
		(navigator as Navigator & { standalone?: boolean }).standalone === true;
	install.installed = Boolean(standalone);
	install.ios = isIos(navigator.userAgent, navigator.maxTouchPoints ?? 0);

	window.addEventListener('beforeinstallprompt', (event) => {
		event.preventDefault();
		deferred = event as InstallEvent;
		install.canPrompt = true;
	});

	window.addEventListener('appinstalled', () => {
		deferred = null;
		install.canPrompt = false;
		install.installed = true;
	});
}

/** Whether to offer the app at all on this device. */
export function installOffered(): boolean {
	return !install.installed && (install.canPrompt || install.ios);
}

/**
 * Show the browser's install sheet. Returns 'ios' when the caller should show
 * the Share steps instead.
 */
export async function promptInstall(): Promise<'accepted' | 'dismissed' | 'ios' | 'unavailable'> {
	if (deferred) {
		const event = deferred;
		deferred = null;
		install.canPrompt = false;
		await event.prompt();
		const { outcome } = await event.userChoice;
		if (outcome === 'accepted') install.installed = true;
		return outcome;
	}
	return install.ios ? 'ios' : 'unavailable';
}
