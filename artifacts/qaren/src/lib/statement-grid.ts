import { plainText } from "./bank-sms";
import { amountOf, amountRank, dateOf, headKind, ownLine, wayOf, type Grid, type HeadKind } from "./statement";

/**
 * A statement's file as a table (28 Nov 2026, the owner: «يرفع كشف حساب» on «محفظتي»). Banks hand a statement over as
 * a PDF, an Excel sheet or a CSV; each is turned here into rows of cells, and lib/statement.ts reads the rows.
 *
 * All of it runs in his browser. Nothing in this file talks to a server, and no part of a file is kept.
 *
 * No real statement was at hand when this was written (the same as lib/statement.ts): it goes by what statements
 * share. On a PDF that is a line for each payment with a date and one or more amounts, under a header that names the
 * columns; the amounts are put under the header's columns by where they sit on the page. A file it cannot make a
 * table of gives no rows, and the page says so instead of guessing.
 */

// ------------------------------------------------------------------ which kind of file

export type FileKind = "pdf" | "xlsx" | "xls" | "html" | "text";

export function fileKind(bytes: Uint8Array): FileKind {
  const at = (i: number) => bytes[i] ?? 0;
  const head = String.fromCharCode(...bytes.subarray(0, 1024));
  if (head.includes("%PDF-")) return "pdf";
  if (at(0) === 0x50 && at(1) === 0x4b && (at(2) === 0x03 || at(2) === 0x05)) return "xlsx";
  // The old Excel file (.xls): a different format altogether, which this does not read.
  if (at(0) === 0xd0 && at(1) === 0xcf && at(2) === 0x11 && at(3) === 0xe0) return "xls";
  // A bank's «Excel» export is often a web page's table saved under an Excel name.
  if (/<(?:table|html|!doctype)/i.test(head)) return "html";
  return "text";
}

/** A text file's letters: UTF-8 (with or without its mark), UTF-16, or Arabic Windows when it is not valid UTF-8. */
export function decodeText(bytes: Uint8Array): string {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder("utf-16le").decode(bytes.subarray(2));
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder("utf-16be").decode(bytes.subarray(2));
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    try {
      return new TextDecoder("windows-1256").decode(bytes);
    } catch {
      return new TextDecoder("utf-8").decode(bytes);
    }
  }
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
const unescapeXml = (t: string): string =>
  t
    .replace(/&#x([0-9a-f]+);/gi, (_, h: string) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d: string) => String.fromCodePoint(Number(d)))
    .replace(/&([a-z]+);/gi, (m, n: string) => ENTITIES[n.toLowerCase()] ?? m);

/** A web page's table as rows of cells. */
export function htmlGrid(html: string): Grid {
  const rows: Grid = [];
  for (const tr of html.match(/<tr[\s>][\s\S]*?<\/tr>/gi) ?? []) {
    const row = (tr.match(/<t[dh][\s>][\s\S]*?<\/t[dh]>/gi) ?? []).map((c) =>
      unescapeXml(c.replace(/<br\s*\/?>/gi, " ").replace(/<[^>]+>/g, ""))
        .replace(/\s+/g, " ")
        .trim(),
    );
    if (row.some((c) => c.length > 0)) rows.push(row);
  }
  return rows;
}

// ------------------------------------------------------------------ Excel (.xlsx)

/** Too large to be a statement: a file that unpacks past this is refused. */
const UNPACKED_MAX = 30_000_000;

async function inflate(data: Uint8Array): Promise<Uint8Array> {
  if (typeof DecompressionStream === "undefined") throw new Error("no-unpack");
  const stream = new Blob([data as BlobPart]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  const reader = stream.getReader();
  const parts: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > UNPACKED_MAX) {
      await reader.cancel();
      throw new Error("too-large");
    }
    parts.push(value);
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const p of parts) (out.set(p, at), (at += p.byteLength));
  return out;
}

/** The files inside a zip (an .xlsx is one): name → a way to read it. Only what the directory at its end lists. */
function zipEntries(bytes: Uint8Array): Map<string, () => Promise<Uint8Array>> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const out = new Map<string, () => Promise<Uint8Array>>();
  let end = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 66_000); i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      end = i;
      break;
    }
  }
  if (end < 0) return out;
  const count = view.getUint16(end + 10, true);
  let at = view.getUint32(end + 16, true);
  for (let n = 0; n < count && at + 46 <= bytes.length; n++) {
    if (view.getUint32(at, true) !== 0x02014b50) break;
    const method = view.getUint16(at + 10, true);
    const packed = view.getUint32(at + 20, true);
    const size = view.getUint32(at + 24, true);
    const nameLen = view.getUint16(at + 28, true);
    const extraLen = view.getUint16(at + 30, true);
    const noteLen = view.getUint16(at + 32, true);
    const local = view.getUint32(at + 42, true);
    const name = new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + nameLen));
    at += 46 + nameLen + extraLen + noteLen;
    out.set(name, async () => {
      if (size > UNPACKED_MAX || local + 30 > bytes.length) throw new Error("too-large");
      const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
      const data = bytes.subarray(start, start + packed);
      if (method === 0) return data;
      if (method === 8) return inflate(data);
      throw new Error("no-unpack");
    });
  }
  return out;
}

/** Excel's own date formats, by number; any other is a date when its pattern names a day, a month or a year. */
const DATE_FORMATS = new Set([14, 15, 16, 17, 18, 19, 20, 21, 22, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 45, 46, 47, 50, 51, 52, 53, 54, 55, 56, 57, 58]);
const isDatePattern = (code: string): boolean => /[dmy]/i.test(code.replace(/"[^"]*"/g, "").replace(/\[[^\]]*\]/g, "").replace(/\\./g, ""));

const attr = (tag: string, name: string): string | null => new RegExp(`\\s${name}="([^"]*)"`).exec(tag)?.[1] ?? null;
const texts = (xml: string): string => (xml.match(/<t[\s>][\s\S]*?<\/t>|<t\/>/g) ?? []).map((t) => unescapeXml(t.replace(/<[^>]+>/g, ""))).join("");
const colOf = (ref: string | null): number => {
  if (!ref) return -1;
  let n = 0;
  for (const ch of ref.replace(/\d+/g, "").toUpperCase()) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
};
/** A day's number in Excel's count → «2026-11-26». */
function excelDay(serial: number, from1904: boolean): string | null {
  const ms = (from1904 ? Date.UTC(1904, 0, 1) : Date.UTC(1899, 11, 30)) + Math.floor(serial) * 86_400_000;
  const d = new Date(ms);
  return Number.isFinite(ms) && d.getUTCFullYear() >= 2000 && d.getUTCFullYear() <= 2100 ? d.toISOString().slice(0, 10) : null;
}

/** An Excel workbook's largest sheet as rows of cells. Dates come out as «2026-11-26», numbers as written. */
export async function xlsxGrid(bytes: Uint8Array): Promise<Grid> {
  const zip = zipEntries(bytes);
  const read = async (name: string): Promise<string> => {
    const get = zip.get(name);
    return get ? new TextDecoder().decode(await get()) : "";
  };
  const sheets = [...zip.keys()].filter((n) => /^xl\/worksheets\/[^/]+\.xml$/i.test(n)).sort((a, b) => a.localeCompare(b, "en", { numeric: true }));
  if (sheets.length === 0) return [];
  const shared = ((await read("xl/sharedStrings.xml")).match(/<si[\s>][\s\S]*?<\/si>|<si\/>/g) ?? []).map((si) => texts(si.replace(/<rPh[\s>][\s\S]*?<\/rPh>/g, "")));
  const styles = await read("xl/styles.xml");
  const custom = new Map<number, string>();
  for (const m of styles.match(/<numFmt\s[^>]*>/g) ?? []) custom.set(Number(attr(m, "numFmtId")), unescapeXml(attr(m, "formatCode") ?? ""));
  const xfs = (/<cellXfs[\s>][\s\S]*?<\/cellXfs>/.exec(styles)?.[0].match(/<xf\s[^>]*>/g) ?? []).map((x) => Number(attr(x, "numFmtId") ?? 0));
  const dateStyle = xfs.map((id) => DATE_FORMATS.has(id) || (custom.has(id) && isDatePattern(custom.get(id)!)));
  const from1904 = /date1904="(?:1|true)"/.test(await read("xl/workbook.xml"));

  let best: Grid = [];
  for (const name of sheets.slice(0, 8)) {
    const xml = await read(name);
    const grid: Grid = [];
    for (const row of xml.match(/<row[\s>][\s\S]*?<\/row>/g) ?? []) {
      const out: string[] = [];
      let next = 0;
      for (const c of row.match(/<c\s[^>]*\/>|<c[\s>][\s\S]*?<\/c>/g) ?? []) {
        const open = /^<c[^>]*>/.exec(c)![0];
        const at = colOf(attr(open, "r"));
        const col = at >= 0 ? at : next;
        next = col + 1;
        const type = attr(open, "t");
        const v = /<v[^>]*>([\s\S]*?)<\/v>/.exec(c)?.[1] ?? "";
        let text = "";
        if (type === "s") text = shared[Number(v)] ?? "";
        else if (type === "inlineStr") text = texts(c);
        else if (type === "str" || type === "e" || type === "b") text = unescapeXml(v);
        else if (type === "d") text = v.slice(0, 10);
        else if (v !== "") {
          const n = Number(v);
          const style = Number(attr(open, "s") ?? -1);
          text = dateStyle[style] ? (excelDay(n, from1904) ?? v) : Number.isFinite(n) ? String(Math.round(n * 100) / 100) : v;
        }
        if (col < 200) out[col] = text.replace(/_x000D_/g, " ").trim();
      }
      const filled = Array.from({ length: out.length }, (_, i) => out[i] ?? "");
      if (filled.some((x) => x.length > 0)) grid.push(filled);
    }
    if (grid.length > best.length) best = grid;
  }
  // A date column kept as plain numbers (no date format on its cells): the header says which column it is.
  const headAt = best.slice(0, 40).findIndex((r) => r.some((c) => headKind(c) === "date") && r.some((c) => ["out", "in", "amount", "text"].includes(headKind(c) ?? "")));
  if (headAt >= 0) {
    const dateCol = best[headAt].findIndex((c) => headKind(c) === "date");
    for (const r of best.slice(headAt + 1)) {
      const n = Number(r[dateCol]);
      if (r[dateCol] && /^\d{5}(?:\.\d+)?$/.test(r[dateCol]) && n >= 36526 && n <= 73050) r[dateCol] = excelDay(n, from1904) ?? r[dateCol];
    }
  }
  return best;
}

// ------------------------------------------------------------------ PDF

/**
 * A piece of text on a PDF page: what it says and where it sits (points from the page's left and bottom).
 *
 * The text is asked for as the file holds it (pdf.js's `disableNormalization`), and joined letters are opened here
 * (NFKC): pdf.js opens a pair of Arabic letters drawn as one shape and then turns the pair round with the rest of
 * the line, which leaves «شر» reading «رش».
 */
export interface PdfItem {
  s: string;
  x: number;
  y: number;
  w: number;
  h: number;
  /** The PDF reader took it for right-to-left writing. */
  rtl?: boolean;
}

export interface Cell {
  text: string;
  x0: number;
  x1: number;
}
export interface Line {
  y: number;
  /** The letters' height on this line: how far apart two lines of one description may be is measured in it. */
  h: number;
  cells: Cell[];
}

const ARABIC = /[؀-ۿﭐ-﷿ﹰ-﻿]/;
const isRtl = (it: PdfItem): boolean => ARABIC.test(it.s);
/**
 * A new cell starts where the gap is wider than six tenths of the letters' height: pdf.js itself joins pieces that
 * stand nearer than that, so a wider gap is one the page really has. A space inside a cell is a gap wider than a
 * fifth of the height.
 */
const cellGap = (h: number): number => Math.max(3.5, 0.62 * h);

/** One text chunk that holds a whole line (a statement printed in fixed-width letters): cut at runs of spaces, each part in its place. */
function explode(it: PdfItem): PdfItem[] {
  if (!/\S\s{2,}\S/.test(it.s)) return [it];
  const out: PdfItem[] = [];
  const per = it.w / Math.max(1, it.s.length);
  for (const m of it.s.matchAll(/\S+(?:\s\S+)*/g)) out.push({ ...it, s: m[0], x: it.x + (m.index ?? 0) * per, w: m[0].length * per });
  return out;
}

/**
 * The letters of one cell in reading order: Arabic runs right to left, Latin words and numbers left to right. The
 * runs themselves follow the page: from the right on a right-to-left statement, from the left on the others.
 */
function cellText(items: PdfItem[], base: "rtl" | "ltr"): string {
  const join = (run: PdfItem[], rtl: boolean): string => {
    let text = "";
    run.forEach((it, i) => {
      if (i > 0) {
        const before = run[i - 1];
        const gap = rtl ? before.x - (it.x + it.w) : it.x - (before.x + before.w);
        // Letters of one word stand against each other; a space is a quarter of the letters' height or more.
        if (gap > Math.max(0.4, 0.13 * Math.max(it.h, before.h))) text += " ";
      }
      text += it.s;
    });
    return text;
  };
  if (!items.some(isRtl)) return join(items, false);
  // Runs of one direction. Digits are read left to right; a mark between two Arabic pieces goes with them.
  const runs: { rtl: boolean; items: PdfItem[] }[] = [];
  items.forEach((it, i) => {
    const strong = isRtl(it) ? true : /[A-Za-z0-9]/.test(it.s) ? false : null;
    const rtl = strong ?? (runs.length > 0 ? runs[runs.length - 1].rtl : isRtl(items[i + 1] ?? it));
    if (runs.length > 0 && runs[runs.length - 1].rtl === rtl) runs[runs.length - 1].items.push(it);
    else runs.push({ rtl, items: [it] });
  });
  return (base === "rtl" ? runs.reverse() : runs).map((r) => join(r.rtl ? [...r.items].reverse() : r.items, r.rtl)).join(" ");
}

/**
 * What a PDF's letters need before they are words. Control codes are dropped (a font whose table of letters is
 * broken hands some over as those). And «لا» is put back in order: its two letters are one shape in every Arabic
 * font, and a PDF read right-to-left hands that shape's letters over turned round («اإلنترنت» for «الإنترنت»).
 * Only where an alef stands before the pair is the turn certain, so only there is it undone.
 */
const tidy = (text: string): string =>
  plainText(text.normalize("NFKC"))
    .replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/g, "")
    .replace(/ا([اإأآ])ل/g, "ال$1");

/** An amount inside a longer run of text: two decimals, with or without thousands, its sign, brackets, «CR» or the currency. */
const MONEY_IN = /(?:(?:SAR|SR|CR|DR)\s*)?[-(]?(?:\d{1,3}(?:,\d{3})+|\d+)\.\d{2}\)?-?(?:\s*(?:SAR|SR|CR|DR)\b)?/gi;

/**
 * Two amounts that the PDF reader handed over as one piece («13,222.70 24,036.80», or with no space at all when
 * two columns stand close): one cell each, placed along the piece by where each amount starts in it.
 */
function splitAmounts(cell: Cell): Cell[] {
  const found = [...cell.text.matchAll(MONEY_IN)];
  if (found.length < 2 || cell.text.replace(MONEY_IN, "").trim() !== "") return [cell];
  const per = (cell.x1 - cell.x0) / Math.max(1, cell.text.length);
  return found.map((m) => ({ text: m[0].trim(), x0: cell.x0 + (m.index ?? 0) * per, x1: cell.x0 + ((m.index ?? 0) + m[0].length) * per }));
}

/** A page's text as lines of cells, top to bottom. */
/**
 * Whether a piece belongs to the cell before it, when the two stand near. A report's columns can all but touch
 * (an amount set to the right against words set to the left), and the PDF still hands each cell over as its own
 * piece: so a piece that is a whole amount or a whole date is a cell by itself beside words, and beside another
 * such piece. It keeps the loose digits of a number that came letter by letter, and its currency. «DR» and «CR»
 * are an amount's mark and also a word («DR SULAIMAN ALHABIB»): between an amount and words, they are the words'.
 */
const CURRENCY = /^(?:SAR|SR|ر\.?\s?س\.?|ريال|﷼)$/i;
/** Another country's money beside a number: the purchase's own currency. It stays with its number, and the two are not a payment in riyals. */
const FOREIGN = /^(?:USD|EUR|GBP|AED|KWD|BHD|QAR|OMR|EGP|JOD|TRY|INR|PKR|PHP|IDR|MYR|SGD|CHF|JPY|CNY|CAD|AUD|THB|LKR|BDT|MAD|TND|LBP|SDG|YER|IQD|NPR|ZAR|RUB|KRW|HKD|SEK|NOK|DKK)$/;
const MARK = /^(?:DR|CR)$/i;
type Piece = "sum" | "date" | "currency" | "mark" | "digits" | "words";
const pieceOf = (t: string): Piece => (MONEY.test(t) ? "sum" : WHOLE_DATE.test(t) ? "date" : CURRENCY.test(t) || FOREIGN.test(t) ? "currency" : MARK.test(t) ? "mark" : /\p{L}/u.test(t) ? "words" : "digits");
function joins(cell: PdfItem[], it: PdfItem, next: PdfItem | undefined, near: (a: PdfItem, b: PdfItem) => boolean): boolean {
  const last = cell[cell.length - 1];
  // Digits are part of the number beside them only when they stand against it, as letters of one word do. With a
  // space between, they are another number: a reference at the end of a description, right before the amount.
  const tight = it.x - (last.x + last.w) <= Math.max(0.4, 0.13 * Math.max(it.h, last.h));
  const before = pieceOf(last.s);
  const earlier = cell.length >= 2 ? pieceOf(cell[cell.length - 2].s) : null;
  const me = pieceOf(it.s);
  const after = next && near(it, next) ? pieceOf(next.s) : null;
  const value = (k: Piece | null): boolean => k === "sum" || k === "date";
  if (value(me)) {
    if (before === "digits") return tight;
    // Its currency or its mark stands before it, unless that word closes the words of another cell («… DR» | «22.48»).
    if (before === "currency") return true;
    if (before === "mark") return earlier !== "words";
    return false;
  }
  if (value(before)) {
    if (me === "digits") return tight;
    if (me === "currency") return true;
    // «22.48» | «DR SULAIMAN»: the mark opens the words that follow it.
    if (me === "mark") return after !== "words";
    return false;
  }
  // A currency that opens an amount («مشتريات» | «SAR 38.98») leaves the words before it; words after an amount's
  // currency or mark («38.98 SAR» | «PANDA») start their own cell.
  if (me === "currency" && after === "sum" && before === "words") return false;
  if ((before === "currency" || before === "mark") && value(earlier) && me === "words") return false;
  return true;
}

export function linesOf(page: PdfItem[], base: "rtl" | "ltr" = "rtl"): Line[] {
  const items = page
    .map((it) => ({ ...it, s: tidy(it.s) }))
    .flatMap(explode)
    .map((it) => ({ ...it, s: it.s.trim() }))
    .filter((it) => it.s.length > 0)
    .sort((a, b) => b.y - a.y || a.x - b.x);
  const rows: PdfItem[][] = [];
  for (const it of items) {
    const row = rows[rows.length - 1];
    if (row && Math.abs(row[0].y - it.y) <= 2.5) row.push(it);
    else rows.push([it]);
  }
  return rows.map((row) => {
    row.sort((a, b) => a.x - b.x);
    const groups: PdfItem[][] = [];
    const near = (a: PdfItem, b: PdfItem): boolean => b.x - (a.x + a.w) <= cellGap(Math.max(a.h, b.h));
    row.forEach((it, i) => {
      const g = groups[groups.length - 1];
      if (g && near(g[g.length - 1], it) && joins(g, it, row[i + 1], near)) g.push(it);
      else groups.push([it]);
    });
    const cells = groups.map((g) => ({ text: cellText(g, base).replace(/\s+/g, " ").trim(), x0: g[0].x, x1: Math.max(...g.map((i) => i.x + i.w)) }));
    return { y: row[0].y, h: Math.max(...row.map((i) => i.h)) || 10, cells: cells.flatMap(splitAmounts) };
  });
}

/** Money as a statement prints it: two decimals, with or without thousands, a sign, brackets, «CR» or the currency. */
const MONEY = /^(?:SAR|SR|CR|DR)?\s*[-(]?\s*\d{1,3}(?:,\d{3})*\.\d{2}\s*\)?-?\s*(?:SAR|SR|CR|DR)?$|^(?:SAR|SR|CR|DR)?\s*[-(]?\s*\d+\.\d{2}\s*\)?-?\s*(?:SAR|SR|CR|DR)?$/i;
const isMoney = (c: Cell): boolean => MONEY.test(c.text) && amountOf(c.text) != null;
/** A zero in an amount's place («0.00»): the column is empty on this row. */
const isZero = (c: Cell): boolean => /^(?:SAR|SR)?\s*0+\.0{2}\s*(?:SAR|SR)?$/i.test(c.text);
/** A dash in an amount's place: the same. */
const isDash = (c: Cell): boolean => /^[-–—]+$/.test(c.text);

/** A date in another calendar («1448/03/01» beside the Gregorian one): shaped like a date, and not one we read. */
const otherDate = (c: Cell): boolean => /^(?:\d{4}[-/.]\d{1,2}[-/.]\d{1,2}|\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4})$/.test(c.text) && dateOf(c.text) == null;

interface HeadCol {
  kind: HeadKind;
  text: string;
  x0: number;
  x1: number;
}
interface Heading {
  /** The lines of the page the header stands on. */
  lines: Line[];
  cols: HeadCol[];
}
const validHead = (cols: HeadCol[]): boolean => {
  const has = (k: HeadKind) => cols.some((c) => c.kind === k);
  return has("date") && (has("out") || has("in") || has("amount") || has("balance") || has("text")) && cols.length >= 2;
};
/** A header names its columns; a line of the account's details («Statement Date: 30/11/2026») carries values. */
const kindOfHead = (text: string): HeadKind | null => (/\d/.test(text) ? null : headKind(text));

/**
 * A header that names every column twice, in English at one end of the column and in Arabic at the other («Date …
 * التاريخ | Description … الوصف | Amount … المبلغ | Balance … الرصيد», a large bank's «Transactions History»): each pair
 * is one column, as wide as both names. Left as two, the second «Balance» is taken for a column of its own, and every
 * column of numbers is then read under the wrong name. Only where the header is written that way throughout (two
 * pairs or more): one name in each language, of the same kind, side by side.
 */
function pairUp(cols: HeadCol[]): HeadCol[] {
  const sorted = [...cols].sort((a, b) => a.x0 - b.x0);
  const pairs: [number, number][] = [];
  for (let i = 0; i + 1 < sorted.length; i++) {
    const [a, b] = [sorted[i], sorted[i + 1]];
    if (a.kind === b.kind && ARABIC.test(a.text) !== ARABIC.test(b.text) && !pairs.some(([, j]) => j === i)) pairs.push([i, i + 1]);
  }
  if (pairs.length < 2) return cols;
  const second = new Set(pairs.map(([, j]) => j));
  return sorted.flatMap((c, i) => {
    if (second.has(i)) return [];
    const pair = pairs.find(([a]) => a === i);
    return pair ? [{ ...c, text: `${c.text} ${sorted[pair[1]].text}`, x1: Math.max(c.x1, sorted[pair[1]].x1) }] : [c];
  });
}

/** One line that is a header by itself: the header again on a later page, or part-way down one. */
function headingLine(line: Line): Heading | null {
  const cols = pairUp(
    line.cells.flatMap((c) => {
      const kind = kindOfHead(c.text);
      return kind ? [{ kind, text: c.text, x0: c.x0, x1: c.x1 }] : [];
    }),
  );
  return validHead(cols) ? { lines: [line], cols } : null;
}

/**
 * The header over a page's first payment. A header's cell often runs over two or three lines («Transaction» over
 * «Date», or Arabic over English), each cell broken at its own place, so no single line of the page holds the
 * whole header: the lines just above the first payment are put together, a cell being the pieces that stand one
 * above the other. The fewest lines that name the most columns are the header.
 */
function headingAbove(lines: Line[], at: number): Heading | null {
  const near: Line[] = [];
  let under = lines[at];
  for (let j = at - 1; j >= 0 && near.length < 7; j--) {
    const l = lines[j];
    if (l.y - under.y > 4.5 * Math.max(l.h, under.h)) break;
    // A row of values: an amount, a date.
    if (l.cells.some((c) => isMoney(c) || dateFirst(c.text) != null)) break;
    near.push(l);
    under = l;
  }
  let best: Heading | null = null;
  let kinds = 0;
  let size = Infinity;
  // The first payment's own words can stand above its line (a cell centred up and down), right under the header:
  // up to three lines are passed over, when they stand as close as the lines of one cell do.
  for (let skip = 0; skip <= Math.min(3, near.length - 1); skip++) {
    if (skip > 0 && near[skip - 1].y - lines[at].y > 1.7 * skip * lines[at].h + 0.5) break;
    for (let k = 1; skip + k <= near.length && k <= 4; k++) {
      const block = near.slice(skip, skip + k).reverse();
      // Values, not names: a run of digits. And a header's own lines stand close, one under the other.
      if (block[0].cells.some((c) => /\d{2,}/.test(c.text))) break;
      if (k > 1 && block[0].y - block[1].y > 2.4 * Math.max(block[0].h, block[1].h)) break;
      // Pieces that stand one above the other are one cell, read from the top down.
      const merged: Cell[] = [];
      for (const l of block) {
        for (const c of l.cells) {
          const same = merged.find((m) => overlap(m, c) > 0.3 * Math.min(m.x1 - m.x0, c.x1 - c.x0));
          if (same) (same.text = `${same.text} ${c.text}`), (same.x0 = Math.min(same.x0, c.x0)), (same.x1 = Math.max(same.x1, c.x1));
          else merged.push({ ...c });
        }
      }
      const cols = pairUp(
        merged.flatMap((c) => {
          const kind = kindOfHead(c.text);
          return kind ? [{ kind, text: c.text, x0: c.x0, x1: c.x1 }] : [];
        }),
      );
      const count = new Set(cols.map((c) => c.kind)).size;
      if (validHead(cols) && (count > kinds || (count === kinds && block.length < size))) {
        kinds = count;
        size = block.length;
        // A line that names no column by itself (the first payment's own words, above its line) is not the header's.
        best = { lines: block.filter((l) => l.cells.some((c) => cols.some((h) => overlap(h, c) > 0 && kindOfHead(c.text) != null)) || block.length === 1), cols };
      }
    }
  }
  return best;
}

/** A date as a statement prints it, with its time when it has one. */
const DATE_SHAPE = String.raw`(?:\d{4}[-/.]\d{1,2}[-/.]\d{1,2}|\d{1,2}[-/.]\d{1,2}[-/.]\d{4}|\d{1,2}[-/.]\d{1,2}[-/.]\d{2}(?!\d)|\d{1,2}[-/. ]\s*[A-Za-z؀-ۿ]{3,}[-/. ,]\s*(?:\d{4}|\d{2})(?!\d)|[A-Za-z]{3,}\.?\s+\d{1,2},?\s+\d{4}|[A-Za-z]{3,}[-/. ]\d{4}(?:\s+\d{1,2}:\d{2}(?::\d{2})?)?[-/. ]\d{1,2}(?!\d)|\d{4}[-/. ][A-Za-z]{3,}[-/. ]\d{1,2}(?!\d))`;
const TIME_SHAPE = String.raw`(?:\s+\d{1,2}:\d{2}(?::\d{2})?(?:\s?[AP]M)?)?`;
const WHOLE_DATE = new RegExp(`^${DATE_SHAPE}${TIME_SHAPE}$`, "i");
/** Where a row starts, after a row's number if it has one. */
const DATE_FIRST = new RegExp(`^(?:\\d{1,4}[.)]?\\s+)?(${DATE_SHAPE})${TIME_SHAPE}`, "i");
/** Or further along the cell, when the PDF reader handed the date over joined to the words beside it. */
const DATE_LATER = new RegExp(`(?:^|\\s)(${DATE_SHAPE})${TIME_SHAPE}(?=\\s|$)`, "i");
function dateFirst(whole: string): { date: string; rest: string } | null {
  // «17:4928-11-2026»: a right-to-left cell shows the time before its date, and the two can come joined.
  const text = whole.replace(/^\d{1,2}:\d{2}(?::\d{2})?\s*(?=\d{1,4}[-/.]\d)/, "");
  const first = DATE_FIRST.exec(text);
  const m = first && dateOf(first[1]) ? first : DATE_LATER.exec(text);
  const date = m ? dateOf(m[1]) : null;
  return date ? { date, rest: `${text.slice(0, m!.index)} ${text.slice(m!.index + m![0].length)}`.replace(/\s+/g, " ").trim() } : null;
}

interface Payment {
  page: number;
  y: number;
  h: number;
  /** Where the date sits: the side the row is read from. */
  dateX: number;
  date: string;
  /** The description's pieces, each with how far up the page it sits, to put them back in order («page» when a piece stands on the page after). */
  text: { y: number; s: string; page?: number }[];
  nums: Cell[];
  /** The row's own «DR» or «CR», when it has a cell that says nothing else. */
  way: "out" | "in" | null;
  /** Its line's words without that cell: what it says when the statement does keep a column of «DR» and «CR». */
  bare: string;
  /** The cells of its line that are words: where on the page this statement keeps its descriptions. */
  cells: Cell[];
  /** The money the purchase was made in, when its line has a cell that says nothing else («SAR», «USD»). */
  cur: string | null;
  /** Its line carries a rate of exchange (a number of four decimals or more): a card's statement, which prints the purchase's own amount before the riyals. */
  rate: boolean;
}

/** A rate of exchange as a card's statement prints it beside each purchase: «1.00000», «3.75180». Never an amount. */
const RATE = /^\d{1,3}\.\d{4,6}$/;
/** The statement's period, at the head of a page: «01/10/26 - 31/10/26», with its totals beside it. A line that opens so is no payment. */
const PERIOD = new RegExp(`^${DATE_SHAPE}\\s*(?:-|–|—|to|[إا]لى|حتى)\\s*${DATE_SHAPE}`, "i");

const NUMERIC: HeadKind[] = ["out", "in", "amount", "balance"];
const NAME_OF: Record<string, string> = { out: "Debit", in: "Credit", amount: "Amount", balance: "Balance" };
function overlap(a: { x0: number; x1: number }, b: { x0: number; x1: number }): number {
  return Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0);
}
const mid = (a: { x0: number; x1: number }): number => (a.x0 + a.x1) / 2;

/** Every way to pick `k` of `n` places, in order. Small numbers only (a statement has a handful of columns). */
function picks(n: number, k: number): number[][] {
  if (k === 0) return [[]];
  if (n < k) return [];
  return [...picks(n - 1, k - 1).map((p) => [...p, n - 1]), ...picks(n - 1, k)];
}

/**
 * A header's cell that stands over two columns of numbers: two headers the PDF reader handed over as one piece
 * («Withdrawal Credits»). It is cut between its words where each part names a column, one part for each column
 * of numbers under it, left to right.
 */
function splitHead(col: HeadCol, under: { x0: number; x1: number }[]): HeadCol[] {
  const words = col.text.split(/\s+/);
  if (under.length < 2 || words.length < under.length) return [col];
  const cuts = picks(words.length - 1, under.length - 1).map((p) => p.map((i) => i + 1));
  for (const cut of cuts) {
    const parts = [0, ...cut].map((from, i) => words.slice(from, [...cut, words.length][i]).join(" "));
    const kinds = parts.map(kindOfHead);
    if (kinds.every((k) => k != null) && new Set(kinds).size === kinds.length) return parts.map((text, i) => ({ kind: kinds[i]!, text, x0: under[i].x0, x1: under[i].x1 }));
  }
  return [col];
}

/**
 * A PDF statement as a table: a row for each line that carries a date and an amount, with the amounts under the
 * header's columns («Debit», «Credit», «Amount», «Balance») when the page has a header, and in reading order when
 * it has none. A description that runs over more than one line is put together.
 */
export function pdfGrid(pages: PdfItem[][]): Grid {
  // Which side the statement is read from: its dates stand to the right of its amounts, or to the left.
  let right = 0;
  let left = 0;
  for (const page of pages) {
    const rows = new Map<number, { dates: number[]; sums: number[] }>();
    for (const it of page) {
      const t = it.s.trim();
      const kind = WHOLE_DATE.test(t) && dateOf(t) ? "dates" : MONEY.test(t) ? "sums" : null;
      if (!kind) continue;
      const row = rows.get(Math.round(it.y / 3)) ?? { dates: [], sums: [] };
      row[kind].push(it.x);
      rows.set(Math.round(it.y / 3), row);
    }
    for (const r of rows.values()) if (r.dates.length > 0 && r.sums.length > 0) Math.min(...r.dates) > Math.max(...r.sums) ? right++ : Math.max(...r.dates) < Math.min(...r.sums) ? left++ : 0;
  }
  const base = left > right ? "ltr" : "rtl";
  const all = pages.map((page) => linesOf(page, base));
  // What every page carries in the same place and the same words is the page's own: the card's limit and the
  // statement's dates at its head, its totals at its foot. A payment never stands so on most pages. (A real card
  // statement printed over a form: its head, read as rows, was two payments of tens of thousands on every page.)
  const furniture = new Set<Line>();
  if (all.length >= 3) {
    const seen = new Map<string, Line[]>();
    all.forEach((lines) => {
      const here = new Set<string>();
      for (const l of lines) {
        const key = `${Math.round(l.y)}|${l.cells.map((c) => c.text).join("|")}`;
        if (here.has(key)) continue;
        here.add(key);
        seen.set(key, [...(seen.get(key) ?? []), l]);
      }
    });
    const most = Math.max(3, Math.ceil(0.6 * all.filter((lines) => lines.length > 0).length));
    for (const list of seen.values()) if (list.length >= most) for (const l of list) furniture.add(l);
  }
  // The statement's period at the head of a page («01/10/26 - 31/10/26», with its totals beside it) is no payment either.
  const notRow = (l: Line): boolean => furniture.has(l) || PERIOD.test(l.cells.map((c) => c.text).join(" "));
  // A payment is a line that carries an amount, with a date on it or right beside it: a date over its time, or a
  // cell centred between two lines of another, puts the date a little above or below the amounts' line.
  const paired = all.map((lines) => {
    const dates = lines.flatMap((l, i) => (notRow(l) ? [] : l.cells.filter((c) => dateFirst(c.text) != null).map((cell) => ({ i, cell }))));
    const taken = new Set<Cell>();
    const pairs = new Map<Line, { line: Line; cell: Cell }>();
    // Dates on the amounts' own line first; then the nearest free date within a line and a half.
    for (const reach of [0, 1.7]) {
      lines.forEach((l) => {
        if (pairs.has(l) || notRow(l) || !l.cells.some(isMoney)) return;
        const near = dates
          .filter((d) => !taken.has(d.cell) && Math.abs(lines[d.i].y - l.y) <= reach * l.h + 0.01 && (lines[d.i] === l || !lines[d.i].cells.some(isMoney)))
          .sort((a, b) => Math.abs(lines[a.i].y - l.y) - Math.abs(lines[b.i].y - l.y))[0];
        if (near) (taken.add(near.cell), pairs.set(l, { line: lines[near.i], cell: near.cell }));
      });
    }
    return pairs;
  });
  // The payments' dates stand in one column. A line whose date stands elsewhere on the page is the account's own
  // (a card's limit beside its statement date and its due date), when nearly all the others agree on where dates go.
  {
    const cols: { x0: number; x1: number; n: number }[] = [];
    const every = paired.flatMap((pairs) => [...pairs.values()].map((d) => d.cell));
    for (const c of every) {
      const col = cols.find((k) => overlap(k, c) > 0.5 * Math.min(k.x1 - k.x0, c.x1 - c.x0));
      if (col) (col.x0 = Math.min(col.x0, c.x0)), (col.x1 = Math.max(col.x1, c.x1)), col.n++;
      else cols.push({ x0: c.x0, x1: c.x1, n: 1 });
    }
    const main = cols.sort((a, b) => b.n - a.n)[0];
    if (main && every.length >= 5 && main.n >= 0.7 * every.length) for (const pairs of paired) for (const [line, d] of [...pairs]) if (overlap(main, d.cell) <= 0) pairs.delete(line);
  }
  const isPayment = (line: Line, pageNo: number): boolean => paired[pageNo].has(line);

  // The header: over the first payment of a page, or a line that is one by itself. Rows count from the document's
  // first header on: what stands above it is the account's details, not payments.
  const heads = all.map((lines, pageNo) => {
    // The first lines that look like payments may be the account's details («Statement Date: 30/11/2026», with the
    // opening balance beside it), over the header and not under it: the header is looked for over each of the first few.
    let over: Heading | null = null;
    for (const at of lines.flatMap((l, i) => (isPayment(l, pageNo) ? [i] : [])).slice(0, 6)) {
      // The payment's topmost line: its date may stand a line above its amounts.
      const first = Math.min(at, lines.indexOf(paired[pageNo].get(lines[at])!.line));
      over = first > 0 ? headingAbove(lines, first) : null;
      if (over) break;
    }
    const used = new Set<Line>(over?.lines ?? []);
    for (const l of lines) if (!used.has(l) && !isPayment(l, pageNo) && headingLine(l)) used.add(l);
    // Where the page's first header ends: nothing over it is a payment.
    const top = over ? Math.min(...over.lines.map((l) => l.y)) : used.size > 0 ? Math.max(...[...used].map((l) => l.y)) : Infinity;
    return { over, used, top };
  });
  const firstHead = heads.findIndex((h) => h.over != null || h.used.size > 0);
  let heading: Heading | null = heads.find((h) => h.over != null)?.over ?? null;
  if (!heading) for (const [i, lines] of all.entries()) for (const l of lines) if (!heading && heads[i].used.has(l)) heading = headingLine(l);

  // Numbers that are words of a description: «VAT CHRG: 0.00 Charges: 2.50» inside a purchase's own text. Where the
  // header names the description's column, a number that stands wholly inside that stretch, in a place where few
  // payments carry one, is a word of it and never an amount. (Read as amounts, they made columns of their own, and
  // the real amounts were then filed under the header's next name: a real statement's amounts came out as balances.)
  const stretch = (() => {
    const cols = heading?.cols ?? [];
    const texts = cols.filter((c) => c.kind === "text");
    if (texts.length === 0) return null;
    const others = cols.filter((c) => c.kind !== "text");
    return { x0: Math.max(-Infinity, ...others.filter((c) => c.x1 <= Math.min(...texts.map((t) => t.x0))).map((c) => c.x1)), x1: Math.min(Infinity, ...others.filter((c) => c.x0 >= Math.max(...texts.map((t) => t.x1))).map((c) => c.x0)) };
  })();
  const stray: { x0: number; x1: number }[] = [];
  let sure = false;
  if (stretch) {
    const rows = all.flatMap((lines, pageNo) => lines.filter((l) => isPayment(l, pageNo)));
    const cols: { x0: number; x1: number; n: number }[] = [];
    for (const l of rows) {
      const hit = new Set<object>();
      for (const n of l.cells.filter(isMoney)) {
        const col = cols.find((c) => overlap(c, n) > 0);
        if (col) (col.x0 = Math.min(col.x0, n.x0)), (col.x1 = Math.max(col.x1, n.x1)), hit.has(col) || (col.n++, hit.add(col));
        else {
          const made = { x0: n.x0, x1: n.x1, n: 1 };
          cols.push(made);
          hit.add(made);
        }
      }
    }
    const inside = (c: { x0: number; x1: number }): boolean => c.x0 >= stretch.x0 - 0.5 && c.x1 <= stretch.x1 + 0.5;
    // Only where the statement plainly keeps its amounts elsewhere: a column outside the stretch that nearly every
    // payment fills. (A small statement whose amounts stand right against its words has no such column, and there
    // a number beside the words is the amount.)
    sure = rows.length >= 6 && cols.some((c) => !inside(c) && c.n >= 0.7 * rows.length);
    if (sure) for (const c of cols) if (c.n < 0.3 * rows.length && inside(c)) stray.push(c);
  }
  /** A number that is a word of the description: inside its stretch, and in none of the columns the payments keep their amounts in. */
  const inText = (c: Cell): boolean => sure && stretch != null && c.x0 >= stretch.x0 - 0.5 && c.x1 <= stretch.x1 + 0.5 && (stray.some((k) => overlap(k, c) > 0) || !columnsOfRows().some((k) => overlap(k, c) > 0));
  // The columns the payments' own lines keep numbers in, outside the stray ones (worked out once, on first use).
  let rowColumns: { x0: number; x1: number }[] | null = null;
  const columnsOfRows = (): { x0: number; x1: number }[] => {
    if (rowColumns) return rowColumns;
    const cols: { x0: number; x1: number }[] = [];
    for (const n of all.flatMap((lines, pageNo) => lines.filter((l) => isPayment(l, pageNo)).flatMap((l) => l.cells.filter(isMoney)))) {
      if (stray.some((k) => overlap(k, n) > 0)) continue;
      const col = cols.find((c) => overlap(c, n) > 0);
      if (col) (col.x0 = Math.min(col.x0, n.x0)), (col.x1 = Math.max(col.x1, n.x1));
      else cols.push({ x0: n.x0, x1: n.x1 });
    }
    return (rowColumns = cols);
  };
  const isSum = (c: Cell): boolean => isMoney(c) && !inText(c);
  const isNought = (c: Cell): boolean => isZero(c) && !inText(c);

  const payments: Payment[] = [];
  // Where a row's description wraps: under its date's line (most reports), or around it (a cell centred up and down).
  let around = 0;
  let under = 0;
  const loose: { page: number; y: number; cells: Cell[] }[] = [];
  // Lines that end a description: a total, a balance carried over, the page's number, any amount without a date.
  const stops: { page: number; y: number }[] = [];

  all.forEach((lines, pageNo) => {
    if (firstHead >= 0 && pageNo < firstHead) return;
    const { used, top: headY } = heads[pageNo];
    const dateCells = new Set([...paired[pageNo].values()].map((d) => d.cell));
    let first = true;
    for (const line of lines) {
      if (used.has(line)) {
        stops.push({ page: pageNo, y: line.y });
        continue;
      }
      // Nothing over a page's header is a payment: the bank's name, the account's details, the page's title.
      if (Number.isFinite(headY) && line.y > headY) continue;
      // The page's own lines end a description, and are never part of one.
      if (notRow(line)) {
        stops.push({ page: pageNo, y: line.y });
        continue;
      }
      const pair = paired[pageNo].get(line);
      const nums = line.cells.filter(isSum);
      if (pair) {
        const { date, rest } = dateFirst(pair.cell.text)!;
        const wayCell = line.cells.find((c) => wayOf(c.text) != null) ?? null;
        // The money a purchase was made in and its rate of exchange, each in a cell of its own: neither is a word of the shop's name.
        const curCell = line.cells.find((c) => CURRENCY.test(c.text) || FOREIGN.test(c.text)) ?? null;
        const rateCell = line.cells.find((c) => RATE.test(c.text)) ?? null;
        // What stands beside the date in its own cell (a date printed against its description), then the cells that are neither a date nor an amount.
        const words = line.cells.filter((c) => c !== pair.cell && c !== curCell && c !== rateCell && !isSum(c) && !isNought(c) && !isDash(c) && !otherDate(c) && dateFirst(c.text) == null && !/^\d{1,2}:\d{2}(?::\d{2})?$/.test(c.text));
        const rtl = nums.every((n) => n.x1 <= pair.cell.x0);
        const said = (skip: Cell | null): string => [...(rest && dateFirst(rest) == null && !/^[\d\s:.,/-]+$/.test(rest) ? [rest] : []), ...(rtl ? [...words].reverse() : words).filter((c) => c !== skip).map((c) => c.text)].join(" ");
        const text = said(null);
        // Words between the header and the first payment's line are that payment's: its cell is centred on its line.
        if (first && Number.isFinite(headY) && loose.some((l) => l.page === pageNo && l.y < headY && l.y > line.y && l.y - line.y <= 2.6 * line.h && l.cells.length > 0)) around++;
        first = false;
        payments.push({ page: pageNo, y: line.y, h: line.h, dateX: pair.cell.x0, date, text: text ? [{ y: line.y, s: text }] : [], nums, way: wayCell ? wayOf(wayCell.text) : null, bare: wayCell ? said(wayCell) : text, cells: words.filter((c) => c !== wayCell), cur: curCell ? curCell.text.toUpperCase() : null, rate: rateCell != null });
      } else if (nums.length === 0 && !line.cells.some(isNought) && !ownLine(line.cells.map((c) => c.text).join(" "))) {
        // Words: a description's other lines. A date that belongs to a payment's line is not one of them.
        // A line of digits alone (a branch's number, a reference) is still a line of its cell: where the lines stand tells whose they are.
        loose.push({ page: pageNo, y: line.y, cells: line.cells.filter((c) => !dateCells.has(c) && dateFirst(c.text) == null && !isDash(c) && !otherDate(c) && !/^\d{1,2}:\d{2}(?::\d{2})?$/.test(c.text)) });
      } else {
        stops.push({ page: pageNo, y: line.y });
      }
    }
  });
  if (payments.length === 0) return [];
  // A row printed twice: at the foot of one page and again at the head of the next, the same in every cell. It is
  // one payment when the statement itself shows it: its balance did not move, or it carries the same reference.
  for (let i = payments.length - 1; i > 0; i--) {
    const [a, b] = [payments[i - 1], payments[i]];
    if (b.page !== a.page + 1 || payments.some((p) => (p.page === a.page && p.y < a.y) || (p.page === b.page && p.y > b.y))) continue;
    const same = a.date === b.date && a.bare === b.bare && a.nums.length === b.nums.length && a.nums.every((n, k) => n.text === b.nums[k].text);
    // A card's statement (the purchase's own money, its rate, its amount in riyals) keeps no balance: two rows the
    // same in every cell are two purchases there (the same coffee twice in a day), and both stay.
    const billed = a.cur != null || a.rate;
    if (same && !billed && (a.nums.length >= 2 || /\d{5,}/.test(a.bare))) payments.splice(i, 1);
  }
  // A cell that says only «DR» or «CR» on most rows is a column of its own: which way each row's money went. On a
  // row here and there it is a word of the description («DR SULAIMAN ALHABIB», broken after «DR»), and stays in it.
  const ways = payments.filter((p) => p.way != null).length >= payments.length * 0.8;
  for (const p of payments) {
    if (!ways) p.way = null;
    else if (p.way != null && p.text.length > 0 && p.text[0].y === p.y) p.bare ? (p.text[0].s = p.bare) : p.text.shift();
  }

  // The amounts' columns, by where the numbers sit: numbers in one column always share part of their width, however
  // the column is aligned, and numbers in two columns do not.
  const columns: { x0: number; x1: number }[] = [];
  for (const n of payments.flatMap((p) => p.nums).sort((a, b) => a.x0 - b.x0)) {
    const col = columns.find((c) => overlap(c, n) > 0);
    if (col) (col.x0 = Math.min(col.x0, n.x0)), (col.x1 = Math.max(col.x1, n.x1));
    else columns.push({ x0: n.x0, x1: n.x1 });
  }
  columns.sort((a, b) => a.x0 - b.x0);

  const found = heading as Heading | null;
  const headCols = found ? found.cols.flatMap((c) => splitHead(c, columns.filter((n) => overlap(c, n) > 0))) : [];

  // The description's own stretch of the page: between the columns on its two sides, when the header names it.
  // Two columns of words («Type» beside «Details») are one stretch: both tell what the payment was.
  const texts = headCols.filter((c) => c.kind === "text");
  const others = headCols.filter((c) => c.kind !== "text");
  const span =
    texts.length > 0
      ? {
          x0: Math.max(-Infinity, ...others.filter((c) => c.x1 <= Math.min(...texts.map((t) => t.x0))).map((c) => c.x1)),
          x1: Math.min(Infinity, ...others.filter((c) => c.x0 >= Math.max(...texts.map((t) => t.x1))).map((c) => c.x0)),
        }
      : null;
  // And by the payments' own lines: the stretch their words take. A header's cell is only as wide as its own text,
  // which says little of how far the column under it runs.
  const wordCols: { x0: number; x1: number }[] = [];
  for (const c of payments.flatMap((p) => p.cells).sort((a, b) => a.x0 - b.x0)) {
    const col = wordCols.find((w) => overlap(w, c) > 0);
    if (col) (col.x0 = Math.min(col.x0, c.x0)), (col.x1 = Math.max(col.x1, c.x1));
    else wordCols.push({ x0: c.x0, x1: c.x1 });
  }
  const descCols = texts.length > 0 ? wordCols.filter((w) => texts.some((t) => overlap(w, t) > 0)) : wordCols;
  const inWords = (c: Cell): boolean => (span != null && mid(c) > span.x0 && mid(c) < span.x1) || descCols.some((d) => overlap(d, c) > 0.5 * (c.x1 - c.x0)) || (span == null && descCols.length === 0);
  const wordsOf = (l: { cells: Cell[] }): string => l.cells.filter(inWords).map((c) => c.text).join(" ");

  // A description's other lines. They stand under their row's line (most reports) or around it (a cell centred up
  // and down), and a row is as tall as its longest text. Between two payments the lines are cut where the page
  // itself parts them: a step clearly wider than the others is the edge between two rows. Where the lines stand
  // evenly (a report that keeps no space between its rows), the report's own lean decides: all of them are the
  // upper payment's, or, round a centred cell, as many below a payment's line as stand above it.
  type Words = { y: number; s: string; page?: number };
  const groups = new Map<string, { up: Payment | null; down: Payment | null; lines: Words[] }>();
  for (const l of loose) {
    const s = wordsOf(l);
    if (!s) continue;
    const cut = (p: Payment) => stops.some((x) => x.page === l.page && (x.y - l.y) * (x.y - p.y) < 0);
    const same = payments.filter((p) => p.page === l.page && !cut(p));
    const up = same.filter((p) => p.y > l.y).sort((x, y) => x.y - y.y)[0] ?? null;
    const down = same.filter((p) => p.y < l.y).sort((x, y) => y.y - x.y)[0] ?? null;
    if (!up && !down) continue;
    const key = `${up ? payments.indexOf(up) : "-"}|${down ? payments.indexOf(down) : "-"}`;
    const g = groups.get(key) ?? { up, down, lines: [] };
    g.lines.push({ y: l.y, s });
    groups.set(key, g);
  }
  // From the top of each page down: a payment's lines above it are settled before its lines below.
  const ordered = [...groups.values()].sort((x, y) => (x.up ?? x.down)!.page - (y.up ?? y.down)!.page || y.lines[0].y - x.lines[0].y);
  for (const g of ordered) g.lines.sort((x, y) => y.y - x.y);
  /** Where the page parts a run of lines between two payments: the place of the one step clearly wider than the rest, or null. */
  const edge = (g: { up: Payment; down: Payment; lines: Words[] }): number | null => {
    const ys = [g.up.y, ...g.lines.map((l) => l.y), g.down.y];
    const gaps = ys.slice(1).map((y, i) => ys[i] - y);
    const most = Math.max(...gaps);
    const at = gaps.indexOf(most);
    // A third wider, no less: lines of Arabic and of Latin letters in one cell already differ by a quarter.
    return most > 1.35 * Math.max(0, ...gaps.filter((_, i) => i !== at)) ? at : null;
  };
  // Which way the report leans. Three signs of a cell centred on its row's line: words half a line over a payment's
  // line and half a line under it (a cell of two lines, or four; under a row set at its top the nearest words are a
  // whole line away); words between the header and the first payment; and rows parted in the middle of the lines
  // between two payments, not at their foot.
  let pairs = 0;
  let inside = 0;
  for (const g of ordered) {
    if (!g.up || !g.down) continue;
    pairs++;
    const at = edge(g as { up: Payment; down: Payment; lines: Words[] });
    if (at != null) at < g.lines.length ? inside++ : under++;
  }
  let hollow = 0;
  for (const p of payments) {
    const by = (dy: number) => loose.some((l) => l.page === p.page && (l.y - p.y) * dy > 0 && Math.abs(l.y - p.y) <= 0.8 * p.h && wordsOf(l) !== "");
    if (by(1) && by(-1)) hollow++;
  }
  const centred = hollow >= Math.max(1, 0.1 * pairs) || (around > 0 && inside > under) || (inside > under && inside >= 0.5 * pairs);
  const give = (p: Payment, lines: Words[]): void => {
    for (const l of lines) if (p.text.length < 8) p.text.push(l);
  };
  // Lines with a payment on one side only: under the page's last one, or over its first. They are its own while
  // they follow it step by step; a gap wider than one cell's lines keep is a total or the page's foot.
  const chain = (p: Payment, lines: Words[]): Words[] => {
    const out: Words[] = [];
    let before = p.y;
    let step: number | null = null;
    for (const l of lines) {
      const gap = Math.abs(before - l.y);
      if (gap > (step == null ? 3 * p.h : Math.min(3 * p.h, 1.6 * step))) break;
      out.push(l);
      // Round a centred cell the first line stands half a step from the payment's own: a whole line's height is the least a step is.
      step ??= Math.max(gap, 0.95 * p.h);
      before = l.y;
    }
    return out;
  };
  // A row cut in two by the page's end: its last lines stand at the top of the next page, over that page's first
  // payment. They go to the page before's last payment, when nothing closes the table under it.
  const carried = (first: Payment, lines: Words[]): void => {
    const prev = payments.filter((p) => p.page === first.page - 1).sort((x, y) => x.y - y.y)[0];
    if (prev && !stops.some((x) => x.page === prev.page && x.y < prev.y)) give(prev, lines.map((l) => ({ ...l, page: first.page })));
  };
  // A report whose rows have a height of their own (a few lines), with the date set in the middle of that height:
  // a longer description makes the row grow downwards only. Its words then never start more than a line over the
  // date, however many lines follow under it, and «as many above as below» is wrong for every long row: the last
  // line of one row is handed to the next (a real statement: the name on a transfer became the first word of the
  // purchase after it). The report shows it where the page itself parts the rows (a row of one line on each side):
  // there a long row has clearly more under its date than over it. Then no payment is given words from further up
  // than the furthest any of those rows has them.
  type Shared = { up: Payment; down: Payment; lines: Words[] };
  const runOver = new Map<Payment, { up: Payment | null; down: Payment | null; lines: Words[] }>();
  const runUnder = new Map<Payment, { up: Payment | null; down: Payment | null; lines: Words[] }>();
  for (const g of ordered) {
    if (g.down) runOver.set(g.down, g);
    if (g.up) runUnder.set(g.up, g);
  }
  const between = ordered.flatMap((g) => g.lines.slice(1).map((l, i) => g.lines[i].y - l.y)).sort((a, b) => a - b);
  const pitch = between.length > 0 ? between[Math.floor(between.length / 2)] : 0;
  let upBound = Infinity;
  if (centred && pitch > 0) {
    // For each payment the page parts cleanly on both sides: how far its words reach over its line, and under it.
    const reaches: { up: number; down: number; lines: number }[] = [];
    for (const p of payments) {
      const over = runOver.get(p);
      const below = runUnder.get(p);
      let mineOver: Words[] | null = [];
      if (over) {
        // Lines over a page's first payment may be the end of a row the page before cut: they tell nothing here.
        if (!over.up) continue;
        const at = edge(over as Shared);
        mineOver = at == null ? null : over.lines.slice(at);
      }
      let mineUnder: Words[] | null = [];
      if (below) {
        if (below.down) {
          const at = edge(below as Shared);
          mineUnder = at == null ? null : below.lines.slice(0, at);
        } else mineUnder = chain(p, below.lines);
      }
      if (!mineOver || !mineUnder) continue;
      reaches.push({ up: Math.max(0, ...mineOver.map((l) => l.y - p.y)), down: Math.max(0, ...mineUnder.map((l) => p.y - l.y)), lines: mineOver.length + mineUnder.length + (p.text.length > 0 ? 1 : 0) });
    }
    const tall = reaches.filter((r) => r.lines >= 4);
    const skewed = tall.filter((r) => r.down - r.up >= 0.9 * pitch);
    if (skewed.length >= 2 && skewed.length >= 0.7 * tall.length) upBound = Math.max(...reaches.map((r) => r.up)) + 0.25 * pitch;
  }
  const anchored = Number.isFinite(upBound);
  /** Where a run of lines between two payments is cut: where the page parts it, or (in a report anchored so) under the last line too far up to be the lower payment's. */
  const cutOf = (g: Shared): number | null => {
    if (!anchored) return edge(g);
    const at = g.lines.findIndex((l) => l.y - g.down.y <= upBound);
    return at < 0 ? g.lines.length : at;
  };
  if (!centred) {
    for (const g of ordered) {
      if (g.up && g.down) {
        const at = edge(g as { up: Payment; down: Payment; lines: Words[] }) ?? g.lines.length;
        give(g.up, g.lines.slice(0, at));
        give(g.down, g.lines.slice(at));
      } else if (g.up) {
        give(g.up, chain(g.up, g.lines));
      } else if (g.down) {
        carried(g.down, g.lines);
      }
    }
  } else {
    // Round a centred cell the words reach as far over the payment's line as under it. Each run of lines between
    // two payments can be cut in several places; the cuts of a whole page are chosen together, the ones that
    // leave every payment's words most evenly about its line. One wrong guess would otherwise shift every
    // payment after it on the page.
    for (const pageNo of new Set(payments.map((p) => p.page))) {
      const pays = payments.filter((p) => p.page === pageNo).sort((x, y) => y.y - x.y);
      const shared = new Map<Payment, { up: Payment; down: Payment; lines: Words[] }>();
      const lead = new Map<Payment, Words[]>();
      const trail = new Map<Payment, Words[]>();
      for (const g of ordered) {
        if ((g.up ?? g.down)!.page !== pageNo) continue;
        if (g.up && g.down) shared.set(g.up, g as { up: Payment; down: Payment; lines: Words[] });
        else if (g.up) trail.set(g.up, chain(g.up, g.lines));
        else if (g.down) lead.set(g.down, chain(g.down, [...g.lines].reverse()));
      }
      // In a report anchored so, the lines over a page's first payment are its own only as far up as the bound; what
      // stands further up is the end of a row the page before cut (or the page's own words).
      const ownOver = (pay: Payment, lines: Words[]): number => lines.filter((l) => l.y - pay.y <= upBound).length;
      type Way = { at: number | null; cost: number; cuts: (number | null)[]; own?: number };
      // Of the lines over the page's first payment, how many are its own (the nearest ones) and how many are the
      // end of a row cut by the page before: the count that leaves its words most evenly about its line.
      const top = pays[0] ? (lead.get(pays[0]) ?? []) : [];
      const cutRow = pays[0] != null && top.length > 0 && payments.some((p) => p.page === pageNo - 1);
      let ways: Way[] = anchored && pays[0] ? [{ at: null, cost: 0, cuts: [], own: ownOver(pays[0], top) }] : cutRow ? [...top.map((_, k) => top.length - k), 0].map((own) => ({ at: null, cost: 0, cuts: [], own })) : [{ at: null, cost: 0, cuts: [] }];
      pays.forEach((p, i) => {
        const over = i > 0 ? (shared.get(pays[i - 1]) ?? null) : null;
        const below = shared.get(p) ?? null;
        const clear = below ? cutOf(below) : null;
        const choices: (number | null)[] = below ? (clear != null ? [clear] : below.lines.map((_, k) => below.lines.length - k).concat(0)) : [null];
        const next = new Map<number | null, Way>();
        for (const w of ways) {
          const mine = i === 0 && (cutRow || anchored) ? top.slice(0, w.own ?? top.length) : (lead.get(p) ?? []);
          const reachUp = over ? (w.at! < over.lines.length ? over.lines[w.at!].y - p.y : 0) : Math.max(0, ...mine.map((l) => l.y - p.y));
          for (const c of choices) {
            const reachDown = below ? (c! > 0 ? p.y - below.lines[c! - 1].y : 0) : Math.max(0, ...(trail.get(p) ?? []).map((l) => p.y - l.y));
            const cost = w.cost + Math.abs(reachUp - reachDown) / p.h;
            const had = next.get(c);
            if (!had || cost < had.cost - 1e-9) next.set(c, { ...w, at: c, cost, cuts: [...w.cuts, c] });
          }
        }
        ways = [...next.values()];
      });
      const best = ways.sort((x, y) => x.cost - y.cost)[0];
      pays.forEach((p, i) => {
        const own = i === 0 && (cutRow || anchored) ? (best?.own ?? top.length) : Infinity;
        give(p, (lead.get(p) ?? []).slice(0, own));
        if (i === 0 && cutRow && own < top.length) carried(p, top.slice(own).reverse());
        const g = shared.get(p);
        const at = best?.cuts[i];
        if (g && at != null) (give(g.up, g.lines.slice(0, at)), give(g.down, g.lines.slice(at)));
        give(p, trail.get(p) ?? []);
      });
    }
  }

  // Two columns that both say «amount» (the purchase's own currency, and riyals): the riyals' one is the payment.
  const amountCol = headCols.filter((c) => c.kind === "amount").sort((a, b) => amountRank(a.text) - amountRank(b.text))[0];
  const named = headCols.filter((c) => NUMERIC.includes(c.kind) && (c.kind !== "amount" || c === amountCol)).sort((a, b) => a.x0 - b.x0);
  const textOf = (p: Payment): string =>
    [...p.text]
      .sort((a, b) => (a.page ?? p.page) - (b.page ?? p.page) || b.y - a.y)
      .map((t) => t.s)
      .join(" ");

  if (!named.some((c) => c.kind === "out" || c.kind === "in" || c.kind === "amount")) {
    // A card's statement printed over a form: the columns' names are part of the picture behind, and the text holds
    // none. Its rows tell what they are all the same: each names the money the purchase was made in, or carries a
    // rate of exchange, and then its numbers run the purchase's own amount, the fee, the tax and the amount in
    // riyals. The last is the payment, and such a statement keeps no balance. The table is handed over with the
    // names its columns would have, and the purchase's money beside it (a purchase not in riyals was made abroad).
    const billed = payments.filter((p) => p.cur != null || p.rate).length;
    if (payments.length >= 3 && billed >= 0.6 * payments.length) {
      const rtl = payments.filter((p) => p.nums.every((n) => n.x1 <= p.dateX)).length * 2 > payments.length;
      const last = (p: Payment): string => [...p.nums].sort((a, b) => (rtl ? a.x0 - b.x0 : b.x0 - a.x0))[0]?.text ?? "";
      // A row with neither its money nor a rate is not built like the others: it is handed over with no amount, so
      // the reader counts it among the rows it could not read and never takes a number of the page for a payment.
      return [["Date", "Description", "Currency", "Amount", ...(ways ? ["DR/CR"] : [])], ...payments.map((p) => [p.date, textOf(p), p.cur ?? "", p.cur != null || p.rate ? last(p) : "", ...(ways ? [p.way === "out" ? "DR" : p.way === "in" ? "CR" : ""] : [])])];
    }
    // No header, or one that names no column of payments (a header whose cells ran into each other): the amounts
    // as they read, from the date's side. Never a balance in a payment's place.
    return payments.map((p) => {
      const rtl = p.nums.every((n) => n.x1 <= p.dateX);
      return [p.date, textOf(p), ...[...p.nums].sort((a, b) => (rtl ? b.x0 - a.x0 : a.x0 - b.x0)).map((n) => n.text), ...(ways ? [p.way === "out" ? "DR" : p.way === "in" ? "CR" : ""] : [])];
    });
  }
  // Which of the page's number columns is which header: the same order across the page, and the nearest fit when
  // the page has more or fewer number columns than the header names.
  const k = Math.min(named.length, columns.length);
  let bestCost = Infinity;
  let bestFit: [number, number][] = [];
  for (const hs of picks(named.length, k)) {
    for (const cs of picks(columns.length, k)) {
      const cost = hs.reduce((t, hi, i) => t + (overlap(named[hi], columns[cs[i]]) > 0 ? 0 : Math.abs(mid(named[hi]) - mid(columns[cs[i]]))), 0);
      if (cost < bestCost) (bestCost = cost), (bestFit = hs.map((hi, i) => [hi, cs[i]]));
    }
  }
  const order = ["out", "in", "amount", "balance"].filter((kind) => named.some((n) => n.kind === kind));
  const columnOf = new Map<string, { x0: number; x1: number }>();
  for (const [hi, ci] of bestFit) if (!columnOf.has(named[hi].kind)) columnOf.set(named[hi].kind, columns[ci]);
  const grid: Grid = [["Date", "Description", ...order.map((kind) => NAME_OF[kind]), ...(ways ? ["DR/CR"] : [])]];
  for (const p of payments) {
    grid.push([
      p.date,
      textOf(p),
      ...order.map((kind) => {
        const col = columnOf.get(kind);
        return col ? (p.nums.filter((n) => overlap(col, n) > 0).sort((a, b) => Math.abs(mid(a) - mid(col)) - Math.abs(mid(b) - mid(col)))[0]?.text ?? "") : "";
      }),
      ...(ways ? [p.way === "out" ? "DR" : p.way === "in" ? "CR" : ""] : []),
    ]);
  }
  return grid;
}
