import { describe, expect, it } from 'vitest';
import { extractReceipt } from '#lib/prototype/receipt.ts';

describe('host re-read comparison helpers', () => {
	it('reads the same amount a donor would have reported', () => {
		const parsed = extractReceipt('RBC Royal Bank\nAmount BSD 95.00\nTo ****5678');
		expect(parsed.amountCents?.value).toBe(9500);
	});
});
