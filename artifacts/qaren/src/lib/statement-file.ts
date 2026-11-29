// The PDF reader's worker script, as a file of its own that only loads when a PDF is picked.
import workerUrl from "../../node_modules/pdf-parse/dist/worker/pdf.worker.mjs?url";
import { textGrid, type Grid } from "./statement";
import { decodeText, fileKind, htmlGrid, pdfGrid, xlsxGrid, type FileKind, type PdfItem } from "./statement-grid";

/**
 * A statement's file, opened in his browser («ارفع كشف حسابك» on «محفظتي», 28 Nov 2026). The file never leaves the
 * device: it is read here, turned into a table (lib/statement-grid.ts), and let go. The PDF reader (pdf.js, through
 * the pdf-parse package the server already uses) is only fetched when he picks a PDF.
 */
export const FILE_MAX_BYTES = 15 * 1024 * 1024;
const PDF_MAX_PAGES = 80;

/** Why a file gave no table, for the page to say in his words. */
export type FileProblem =
  | "too-large"
  /** The old Excel format (.xls). */
  | "old-excel"
  /** A PDF that opens with a password. We never ask for one. */
  | "locked"
  /** A PDF of pictures (a scan): no text in it to read. */
  | "no-text"
  /** This browser cannot open the file (an old phone). */
  | "old-browser"
  | "failed";

export class FileError extends Error {
  constructor(public problem: FileProblem) {
    super(problem);
  }
}

interface PdfPage {
  getTextContent(opts?: { disableNormalization?: boolean }): Promise<{ items: { str?: string; transform?: number[]; width?: number; height?: number; dir?: string }[] }>;
}
interface PdfDoc {
  numPages: number;
  getPage(n: number): Promise<PdfPage>;
}

async function pdfPages(bytes: Uint8Array): Promise<PdfItem[][]> {
  let lib: typeof import("pdf-parse");
  try {
    lib = await import("pdf-parse");
  } catch {
    throw new FileError("old-browser");
  }
  lib.PDFParse.setWorker(workerUrl);
  const parser = new lib.PDFParse({ data: bytes, isEvalSupported: false });
  try {
    await parser.getInfo();
    // The opened document, for each piece of text with its place on the page (the package's own text has no places).
    const doc = (parser as unknown as { doc?: PdfDoc }).doc;
    if (!doc) throw new FileError("failed");
    const pages: PdfItem[][] = [];
    for (let n = 1; n <= Math.min(doc.numPages, PDF_MAX_PAGES); n++) {
      const content = await (await doc.getPage(n)).getTextContent({ disableNormalization: true });
      pages.push(
        content.items.flatMap((i) =>
          typeof i.str === "string" && i.transform ? [{ s: i.str, x: i.transform[4], y: i.transform[5], w: i.width ?? 0, h: i.height || Math.abs(i.transform[3]) || 10, ...(i.dir === "rtl" ? { rtl: true } : {}) }] : [],
        ),
      );
    }
    if (!pages.some((p) => p.some((i) => i.s.trim().length > 0))) throw new FileError("no-text");
    return pages;
  } catch (err) {
    if (err instanceof FileError) throw err;
    throw new FileError(/password/i.test(`${(err as Error)?.name} ${(err as Error)?.message}`) ? "locked" : "failed");
  } finally {
    await parser.destroy().catch(() => undefined);
  }
}

/** The file as a table, and what kind of file it was. Throws a FileError that says why when it cannot. */
export async function fileGrid(file: File): Promise<{ grid: Grid; kind: FileKind }> {
  if (file.size > FILE_MAX_BYTES) throw new FileError("too-large");
  let bytes: Uint8Array;
  try {
    bytes = new Uint8Array(await file.arrayBuffer());
  } catch {
    throw new FileError("failed");
  }
  const kind = fileKind(bytes);
  if (kind === "xls") throw new FileError("old-excel");
  if (kind === "pdf") return { grid: pdfGrid(await pdfPages(bytes)), kind };
  if (kind === "xlsx") {
    try {
      return { grid: await xlsxGrid(bytes), kind };
    } catch (err) {
      throw new FileError((err as Error).message === "no-unpack" ? "old-browser" : (err as Error).message === "too-large" ? "too-large" : "failed");
    }
  }
  const text = decodeText(bytes);
  return kind === "html" ? { grid: htmlGrid(text), kind } : { grid: textGrid(text), kind };
}
