// Loaded only for a selected receipt. Reuse the local worker from the bank
// statement reader and extract text without rendering, following links or OCR.
import { PDFParse } from "pdf-parse";
import workerUrl from "../../node_modules/pdf-parse/dist/worker/pdf.worker.mjs?url";

export async function readReceiptPdf(bytes: Uint8Array, signal: AbortSignal): Promise<string> {
  signal.throwIfAborted();
  PDFParse.setWorker(workerUrl);
  const parser = new PDFParse({
    data: bytes, isEvalSupported: false, useWorkerFetch: false,
    disableFontFace: true, maxImageSize: 0, verbosity: 0,
  });
  const close = () => parser.destroy().catch(() => undefined);
  signal.addEventListener("abort", close, { once: true });
  try {
    const result = await parser.getText({ first: 2, pageJoiner: "", parseHyperlinks: false });
    signal.throwIfAborted();
    return result.text.slice(0, 16000);
  } finally {
    signal.removeEventListener("abort", close);
    await close();
  }
}
