import { plainText } from "./bank-sms";
import { amountOf, amountRank, dateOf, headKind, ownLine, type Grid, type HeadKind } from "./statement";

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

interface Cell {
  text: string;
  x0: number;
  x1: number;
}
interface Line {
  y: number;
  /** The letters' height on this line: how far apart two lines of one description may be is measured in it. */
  h: number;
  cells: Cell[];
}

const ARABIC = /[؀-ۿﭐ-﷿ﹰ-﻿]/;
const isRtl = (it: PdfItem): boolean => ARABIC.test(it.s);
/** A new cell starts where the gap is wider than this (points); a space inside a cell, where it is wider than a fifth of the letters' height. */
const CELL_GAP = 7;

/** One text chunk that holds a whole line (a statement printed in fixed-width letters): cut at runs of spaces, each part in its place. */
function explode(it: PdfItem): PdfItem[] {
  if (!/\S\s{2,}\S/.test(it.s)) return [it];
  const out: PdfItem[] = [];
  const per = it.w / Math.max(1, it.s.length);
  for (const m of it.s.matchAll(/\S+(?:\s\S+)*/g)) out.push({ ...it, s: m[0], x: it.x + (m.index ?? 0) * per, w: m[0].length * per });
  return out;
}

/** The letters of one cell in reading order: Arabic runs right to left, Latin words and numbers left to right. */
function cellText(items: PdfItem[]): string {
  const join = (run: PdfItem[], rtl: boolean): string => {
    let text = "";
    run.forEach((it, i) => {
      if (i > 0) {
        const before = run[i - 1];
        const gap = rtl ? before.x - (it.x + it.w) : it.x - (before.x + before.w);
        if (gap > Math.max(1.5, 0.22 * Math.max(it.h, before.h))) text += " ";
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
  return runs
    .reverse()
    .map((r) => join(r.rtl ? [...r.items].reverse() : r.items, r.rtl))
    .join(" ");
}

/** A page's text as lines of cells, top to bottom. */
function linesOf(page: PdfItem[]): Line[] {
  const items = page
    .map((it) => ({ ...it, s: plainText(it.s.normalize("NFKC")) }))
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
    for (const it of row) {
      const g = groups[groups.length - 1];
      const before = g?.[g.length - 1];
      if (g && before && it.x - (before.x + before.w) <= CELL_GAP) g.push(it);
      else groups.push([it]);
    }
    return { y: row[0].y, h: Math.max(...row.map((i) => i.h)) || 10, cells: groups.map((g) => ({ text: cellText(g).replace(/\s+/g, " ").trim(), x0: g[0].x, x1: Math.max(...g.map((i) => i.x + i.w)) })) };
  });
}

/** Money as a statement prints it: two decimals, with or without thousands, a sign, brackets, «CR» or the currency. */
const MONEY = /^(?:SAR|SR)?\s*[-(]?\s*\d{1,3}(?:,\d{3})*\.\d{2}\s*\)?-?\s*(?:SAR|SR|CR|DR)?$|^(?:SAR|SR)?\s*[-(]?\s*\d+\.\d{2}\s*\)?-?\s*(?:SAR|SR|CR|DR)?$/i;
const isMoney = (c: Cell): boolean => MONEY.test(c.text) && amountOf(c.text) != null;
/** A zero in an amount's place («0.00»): the column is empty on this row. */
const isZero = (c: Cell): boolean => /^(?:SAR|SR)?\s*0+\.0{2}\s*(?:SAR|SR)?$/i.test(c.text);

/** A date in another calendar («1448/03/01» beside the Gregorian one): shaped like a date, and not one we read. */
const otherDate = (c: Cell): boolean => /^(?:\d{4}[-/.]\d{1,2}[-/.]\d{1,2}|\d{1,2}[-/.]\d{1,2}[-/.]\d{4})$/.test(c.text) && dateOf(c.text) == null;

interface Heading {
  y: number;
  cols: { kind: HeadKind; text: string; x0: number; x1: number }[];
}
function headingOf(line: Line): Heading | null {
  const cols = line.cells.flatMap((c) => {
    // A header names its columns; a line of the account's details («Statement Date: 30/11/2026») carries values.
    const kind = /\d/.test(c.text) ? null : headKind(c.text);
    return kind ? [{ kind, text: c.text, x0: c.x0, x1: c.x1 }] : [];
  });
  const has = (k: HeadKind) => cols.some((c) => c.kind === k);
  return has("date") && (has("out") || has("in") || has("amount") || has("balance") || has("text")) && cols.length >= 2 ? { y: line.y, cols } : null;
}

/** A date where a row starts, after a row's number if it has one, with its time when it has one. */
const DATE_FIRST = /^(?:\d{1,4}[.)]?\s+)?((?:\d{4}[-/.]\d{1,2}[-/.]\d{1,2}|\d{1,2}[-/.]\d{1,2}[-/.]\d{4}|\d{1,2}[-/. ]\s*[A-Za-z\u0600-\u06FF]{3,}[-/. ,]\s*\d{4}))(?:\s+\d{1,2}:\d{2}(?::\d{2})?(?:\s?[AP]M)?)?/i;
function dateFirst(text: string): { date: string; rest: string } | null {
  const m = DATE_FIRST.exec(text);
  const date = m ? dateOf(m[1]) : null;
  return date ? { date, rest: text.slice(m![0].length).trim() } : null;
}

interface Payment {
  page: number;
  y: number;
  h: number;
  /** Where the date sits: the side the row is read from. */
  dateX: number;
  date: string;
  /** The description's pieces, each with how far up the page it sits, to put them back in order. */
  text: { y: number; s: string }[];
  nums: Cell[];
}

const NUMERIC: HeadKind[] = ["out", "in", "amount", "balance"];
const NAME_OF: Record<string, string> = { out: "Debit", in: "Credit", amount: "Amount", balance: "Balance" };
const overlap = (a: { x0: number; x1: number }, b: { x0: number; x1: number }): number => Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0);
const mid = (a: { x0: number; x1: number }): number => (a.x0 + a.x1) / 2;

/** Every way to pick `k` of `n` places, in order. Small numbers only (a statement has a handful of columns). */
function picks(n: number, k: number): number[][] {
  if (k === 0) return [[]];
  if (n < k) return [];
  return [...picks(n - 1, k - 1).map((p) => [...p, n - 1]), ...picks(n - 1, k)];
}

/**
 * A PDF statement as a table: a row for each line that carries a date and an amount, with the amounts under the
 * header's columns («Debit», «Credit», «Amount», «Balance») when the page has a header, and in reading order when
 * it has none. A description that runs over more than one line is put together.
 */
export function pdfGrid(pages: PdfItem[][]): Grid {
  const payments: Payment[] = [];
  let heading: Heading | null = null;
  // Where a row's description wraps: under its date's line (most reports), or around it (a cell centred up and down).
  let around = 0;
  let under = 0;
  const loose: { page: number; y: number; cells: Cell[] }[] = [];
  // Lines that end a description: a total, a balance carried over, the page's number, any amount without a date.
  const stops: { page: number; y: number }[] = [];

  // Rows count from the first header on: what stands above it is the account's details, not payments.
  const all = pages.map(linesOf);
  let started = !all.some((lines) => lines.some((l) => headingOf(l) != null));
  all.forEach((lines, pageNo) => {
    let headY: number | null = null;
    let first = true;
    for (const line of lines) {
      const h = headingOf(line);
      if (h) {
        heading = heading ?? h;
        headY = line.y;
        started = true;
        continue;
      }
      if (!started) continue;
      const dateCell = line.cells.find((c) => dateFirst(c.text) != null);
      const nums = line.cells.filter(isMoney);
      if (dateCell && nums.length > 0) {
        const { date, rest } = dateFirst(dateCell.text)!;
        // What follows the date in its own cell (a date printed against its description), then the cells that are neither a date nor an amount.
        const words = line.cells.filter((c) => c !== dateCell && !isMoney(c) && !isZero(c) && !otherDate(c) && dateFirst(c.text) == null);
        const rtl = nums.every((n) => n.x1 <= dateCell.x0);
        const text = [...(rest && dateFirst(rest) == null ? [rest] : []), ...(rtl ? [...words].reverse() : words).map((c) => c.text)].join(" ");
        if (first && headY != null) loose.some((l) => l.page === pageNo && l.y < headY! && l.y > line.y && l.y - line.y <= 16) ? around++ : under++;
        first = false;
        payments.push({ page: pageNo, y: line.y, h: line.h, dateX: dateCell.x0, date, text: text ? [{ y: line.y, s: text }] : [], nums });
      } else if (nums.length === 0 && !line.cells.some(isZero) && !ownLine(line.cells.map((c) => c.text).join(" "))) {
        loose.push({ page: pageNo, y: line.y, cells: line.cells.filter((c) => dateFirst(c.text) == null) });
      } else {
        stops.push({ page: pageNo, y: line.y });
      }
    }
  });
  if (payments.length === 0) return [];

  // The description's own stretch of the page: between the columns on its two sides, when the header names it.
  const head = heading as Heading | null;
  const textCol = head?.cols.find((c) => c.kind === "text") ?? null;
  const others = head ? head.cols.filter((c) => c !== textCol) : [];
  const span = textCol
    ? {
        x0: Math.max(-Infinity, ...others.filter((c) => c.x1 <= textCol.x0).map((c) => c.x1)),
        x1: Math.min(Infinity, ...others.filter((c) => c.x0 >= textCol.x1).map((c) => c.x0)),
      }
    : null;
  const centred = around > under;
  const wordsOf = (l: { cells: Cell[] }): string => l.cells.filter((c) => !span || (mid(c) > span.x0 && mid(c) < span.x1)).map((c) => c.text).join(" ");
  if (centred) {
    // Around its row's line: a line of words belongs to the nearest payment, when it is as near as a line of the same cell would be.
    for (const l of loose) {
      const words = wordsOf(l);
      // Never across a total or a page's number: a line the other side of one belongs to nothing.
      const cut = (p: Payment) => stops.some((x) => x.page === l.page && (x.y - l.y) * (x.y - p.y) < 0);
      const owner = payments.filter((p) => p.page === l.page && Math.abs(p.y - l.y) <= 2.6 * p.h && !cut(p)).sort((a, b) => Math.abs(a.y - l.y) - Math.abs(b.y - l.y))[0];
      if (words && owner && owner.text.length < 8) owner.text.push({ y: l.y, s: words });
    }
  } else {
    // Under its date's line: the lines that follow it one after another, down to the next payment. A gap wider than
    // the lines of one description keep between them ends it: what stands further down is a total or the page's foot.
    for (const p of payments) {
      const next = payments.filter((q) => q.page === p.page && q.y < p.y).sort((a, b) => b.y - a.y)[0];
      const stop = Math.max(next ? next.y : -Infinity, ...stops.filter((x) => x.page === p.page && x.y < p.y).map((x) => x.y));
      const below = loose.filter((l) => l.page === p.page && l.y < p.y && l.y > stop).sort((a, b) => b.y - a.y);
      let before = p.y;
      let step: number | null = null;
      for (const l of below) {
        const gap = before - l.y;
        if (gap > (step == null ? 3 * p.h : Math.min(3 * p.h, 1.6 * step)) || p.text.length >= 8) break;
        const words = wordsOf(l);
        if (words) p.text.push({ y: l.y, s: words });
        step ??= gap;
        before = l.y;
      }
    }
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
  // Two columns that both say «amount» (the purchase's own currency, and riyals): the riyals' one is the payment.
  const amountCol = head ? head.cols.filter((c) => c.kind === "amount").sort((a, b) => amountRank(a.text) - amountRank(b.text))[0] : undefined;
  const named = head ? head.cols.filter((c) => NUMERIC.includes(c.kind) && (c.kind !== "amount" || c === amountCol)).sort((a, b) => a.x0 - b.x0) : [];
  const textOf = (p: Payment): string =>
    [...p.text]
      .sort((a, b) => b.y - a.y)
      .map((t) => t.s)
      .join(" ");

  if (named.length === 0) {
    // No header: the amounts as they read, from the date's side.
    return payments.map((p) => {
      const rtl = p.nums.every((n) => n.x1 <= p.dateX);
      return [p.date, textOf(p), ...[...p.nums].sort((a, b) => (rtl ? b.x0 - a.x0 : a.x0 - b.x0)).map((n) => n.text)];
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
  const grid: Grid = [["Date", "Description", ...order.map((kind) => NAME_OF[kind])]];
  for (const p of payments) {
    grid.push([
      p.date,
      textOf(p),
      ...order.map((kind) => {
        const col = columnOf.get(kind);
        return col ? (p.nums.filter((n) => overlap(col, n) > 0).sort((a, b) => Math.abs(mid(a) - mid(col)) - Math.abs(mid(b) - mid(col)))[0]?.text ?? "") : "";
      }),
    ]);
  }
  return grid;
}
