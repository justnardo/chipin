/**
 * Read a bank screenshot in the current browser. Used by the donor form and by
 * the host review screen so the stored image is read again on the host's phone.
 *
 * Extraction pre-fills or cross-checks. It never confirms a transfer.
 */
import { extractReceipt, type ExtractedReceipt } from '#lib/prototype/receipt.ts';

export async function readReceiptFromBlob(blob: Blob): Promise<ExtractedReceipt> {
	const { createWorker } = await import('tesseract.js');
	const ocr = `${import.meta.env.BASE_URL}ocr`;
	const worker = await createWorker('eng', undefined, {
		workerPath: `${ocr}/worker.min.js`,
		corePath: ocr,
		langPath: ocr
	});
	const url = URL.createObjectURL(blob);
	try {
		const result = await worker.recognize(url);
		return extractReceipt(result.data.text);
	} finally {
		URL.revokeObjectURL(url);
		await worker.terminate().catch(() => {});
	}
}
