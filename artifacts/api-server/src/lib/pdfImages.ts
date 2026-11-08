/**
 * Embedded-image extraction for PDF imports.
 *
 * Text extraction lives in the importer's parse step; this module only pulls
 * raster images (card artwork, logos) out of a PDF so the admin can review
 * them in the preview and attach them to the right record. Nothing here is
 * allowed to break an import: every failure degrades to "no images" and is
 * logged, because a PDF without pictures is still a perfectly valid import.
 */
import { logger } from "./logger";

export interface ExtractedPdfImage {
  data: Buffer;
  extension: "png" | "jpg";
  contentType: "image/png" | "image/jpeg";
  name: string;
  pageNumber: number;
  width: number;
  height: number;
}

export const PDF_IMAGE_LIMITS = {
  /** PDFs above this size are skipped; decoding every bitmap would hold too much memory. */
  maxPdfBytes: 25 * 1024 * 1024,
  /** Only the first N pages are scanned for images. */
  maxPages: 40,
  /** Hard cap on the number of images staged per import. */
  maxImages: 40,
  /** Icons, rules and tracking pixels below this edge size are ignored. */
  minSide: 80,
  /** Individual decoded image size guard. */
  maxBytesPerImage: 8 * 1024 * 1024,
} as const;

export type PdfImageExtractionOptions = Partial<Record<keyof typeof PDF_IMAGE_LIMITS, number>>;

function sniffImage(data: Uint8Array): { extension: "png" | "jpg"; contentType: "image/png" | "image/jpeg" } | null {
  if (data.length > 8 && data[0] === 0x89 && data[1] === 0x50 && data[2] === 0x4e && data[3] === 0x47) {
    return { extension: "png", contentType: "image/png" };
  }
  if (data.length > 3 && data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff) {
    return { extension: "jpg", contentType: "image/jpeg" };
  }
  return null;
}

export async function extractPdfImages(
  data: Buffer,
  options: PdfImageExtractionOptions = {},
): Promise<ExtractedPdfImage[]> {
  const limits = {
    ...PDF_IMAGE_LIMITS,
    ...options,
    maxPdfBytes: Math.min(options.maxPdfBytes ?? PDF_IMAGE_LIMITS.maxPdfBytes, PDF_IMAGE_LIMITS.maxPdfBytes),
    maxPages: Math.min(options.maxPages ?? PDF_IMAGE_LIMITS.maxPages, PDF_IMAGE_LIMITS.maxPages),
    maxImages: Math.min(options.maxImages ?? PDF_IMAGE_LIMITS.maxImages, PDF_IMAGE_LIMITS.maxImages),
    maxBytesPerImage: Math.min(
      options.maxBytesPerImage ?? PDF_IMAGE_LIMITS.maxBytesPerImage,
      PDF_IMAGE_LIMITS.maxBytesPerImage,
    ),
  };
  if (data.byteLength > limits.maxPdfBytes) {
    logger.info({ bytes: data.byteLength }, "pdf image extraction skipped: file too large");
    return [];
  }
  let parser: InstanceType<typeof import("pdf-parse").PDFParse>;
  try {
    const { PDFParse } = await import("pdf-parse");
    parser = new PDFParse({ data: new Uint8Array(data) });
  } catch (error) {
    logger.warn({ err: error }, "pdf image extraction unavailable: pdf-parse failed to load");
    return [];
  }
  try {
    const result = await parser.getImage({
      first: limits.maxPages,
      imageThreshold: limits.minSide,
      imageDataUrl: false,
      imageBuffer: true,
    });
    const images: ExtractedPdfImage[] = [];
    for (const page of result.pages) {
      let index = 0;
      for (const image of page.images) {
        if (!image.data?.length || image.data.length > limits.maxBytesPerImage) continue;
        if (image.width < limits.minSide || image.height < limits.minSide) continue;
        const kind = sniffImage(image.data);
        if (!kind) continue;
        index += 1;
        images.push({
          data: Buffer.from(image.data),
          extension: kind.extension,
          contentType: kind.contentType,
          name: `pdf-page-${page.pageNumber}-image-${index}.${kind.extension}`,
          pageNumber: page.pageNumber,
          width: image.width,
          height: image.height,
        });
        if (images.length >= limits.maxImages) return images;
      }
    }
    return images;
  } catch (error) {
    logger.warn({ err: error }, "pdf image extraction failed; continuing without images");
    return [];
  } finally {
    await parser.destroy().catch(() => undefined);
  }
}

/**
 * Presentation Forms-B glyphs (U+FE76–U+FEFC) that connect to the following
 * letter: the initial and medial shapes. The block lists each letter's shapes
 * as [isolated, final, initial, medial] (or [isolated, final] for letters that
 * never join leftwards), so the set is derived from that layout instead of
 * being typed by hand.
 */
const LEFT_JOINING_FORMS: ReadonlySet<number> = (() => {
  const groups = new Map<string, number[]>();
  for (let codePoint = 0xfe76; codePoint <= 0xfefc; codePoint++) {
    const base = String.fromCodePoint(codePoint).normalize("NFKD");
    const group = groups.get(base) ?? [];
    group.push(codePoint);
    groups.set(base, group);
  }
  const forms = new Set<number>();
  for (const group of groups.values()) {
    if (group.length === 4) {
      forms.add(group[2]);
      forms.add(group[3]);
    }
  }
  return forms;
})();

const ARABIC_LETTER = /[\u0621-\u064A\u0671-\u06D3\uFB50-\uFDFF\uFE70-\uFEFF]/;
/** A word never consists of a lone alef, so a tab after an unconnected alef sits inside a word. */
const WORD_INITIAL_ALEF = /[\u0622\u0623\u0625\u0627\uFE81\uFE83\uFE87\uFE8D]/;

/**
 * Some PDF generators position every shaped Arabic glyph separately, and the
 * text extractor then reports the gaps between glyphs as tabs, e.g.
 * "ﺑ\tﻄ\tﺎ\tﻗ\tﺔ" for "بطاقة". The glyph shapes still say where words
 * continue: an initial or medial form always connects to the next letter, so
 * a tab after it is never a word boundary. Tabs after final/isolated forms are
 * ambiguous and become spaces. Must run before NFKC, which erases the shapes.
 */
function joinShapedGlyphRuns(text: string): string {
  const chars = [...text];
  let out = "";
  let previous = "";
  let previousStartsWord = true;
  for (let index = 0; index < chars.length; index++) {
    const char = chars[index];
    if (char !== "\t") {
      previousStartsWord = /\s/.test(previous) || previous === "";
      previous = char;
      out += char;
      continue;
    }
    let end = index;
    while (chars[end] === "\t") end++;
    const next = chars[end] ?? "";
    const insideWord =
      ARABIC_LETTER.test(previous) &&
      ARABIC_LETTER.test(next) &&
      (LEFT_JOINING_FORMS.has(previous.codePointAt(0) ?? -1) ||
        (previousStartsWord && WORD_INITIAL_ALEF.test(previous)));
    if (!insideWord) {
      out += " ";
      previous = " ";
    }
    index = end - 1;
  }
  return out;
}

/**
 * Arabic PDF text is frequently encoded as presentation forms (ﺑ ﻄ ﺎ ﻗ ﺔ)
 * rather than ordinary letters, often with glyph gaps reported as tabs.
 * Rejoin the glyph runs that are provably one word, then NFKC folds the
 * shapes back to plain letters so matching against catalog names and the
 * reviewer's reading both work on real words.
 * Idempotent: running it twice yields the same output.
 */
export function cleanPdfText(text: string): string {
  return joinShapedGlyphRuns(text).normalize("NFKC");
}
