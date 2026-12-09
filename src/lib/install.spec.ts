import { describe, expect, it } from 'vitest';
import { isIos } from './install.svelte';

describe('isIos', () => {
	it('spots an iPhone', () => {
		expect(
			isIos('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15', 5)
		).toBe(true);
	});

	it('spots an iPad that reports itself as a Mac', () => {
		expect(isIos('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15', 5)).toBe(
			true
		);
	});

	it('leaves a real Mac and Android alone', () => {
		expect(isIos('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 0)).toBe(false);
		expect(isIos('Mozilla/5.0 (Linux; Android 15; Pixel 9) Chrome/140', 5)).toBe(false);
	});
});
