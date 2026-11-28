/**
 * A statement file becomes the table lib/statement.ts reads (28 Nov 2026, the owner: banks hand out PDF and Excel
 * far more than CSV). Everything happens in his browser, as before: the file is opened here, turned into rows of
 * cells with tabs between them, and never sent anywhere. The two readers are loaded only when such a file is chosen.
 *
 *  - CSV / text: as it is.
 *  - Excel (.xlsx): the first sheet that has rows.
 *  - «Excel» that is a web table inside (.xls as several banks export it): its rows.
 *  - PDF with real text in it: each line's pieces, set under the columns of the table's header.
 *
 * What it cannot open says why, in his words: a PDF that asks for a password, a scanned PDF (a picture of the
 * statement), and the old Excel format.
 */
export class StatementFileError extends Error {}

const HEAD_DATE = /(تاريخ|date)/i;
const HEAD_OTHER = /(وصف|تفاصيل|بيان|العملية|مبلغ|مدين|دائن|رصيد|description|details|amount|debit|credit|balance|narrat|particular)/i;

const clean = (v: unknown): string => {
  if (v == null) return "";
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? "" : v.toISOString().slice(0, 10);
  return String(v).replace(/[\t\r\n]+/g, " ").trim();
};
const toTable = (rows: unknown[][]): string => rows.map((r) => r.map(clean).join("\t")).join("\n");

async function fromXlsx(file: File): Promise<string> {
  const { default: readXlsx, readSheetNames } = await import("read-excel-file");
  let names: string[] = [];
  try {
    names = await readSheetNames(file);
  } catch {
    throw new StatementFileError("ما قدرنا نفتح ملف Excel هذا. جرّب تحفظه من جديد بصيغة xlsx أو CSV.");
  }
  let best: unknown[][] = [];
  for (const sheet of names.slice(0, 6)) {
    try {
      const rows = (await readXlsx(file, { sheet })) as unknown[][];
      if (rows.length > best.length) best = rows;
    } catch {
      // A sheet we cannot read (a chart, say): the next one.
    }
  }
  return toTable(best);
}

/** A web page saved with an Excel name: the longest table in it. */
function fromHtml(text: string): string {
  const doc = new DOMParser().parseFromString(text, "text/html");
  const tables = [...doc.querySelectorAll("table")].sort((a, b) => b.rows.length - a.rows.length);
  if (tables.length === 0) return "";
  return toTable([...tables[0].rows].map((tr) => [...tr.cells].map((td) => td.textContent ?? "")));
}

interface Piece {
  x: number;
  end: number;
  text: string;
}

const ARABIC = /[؀-ۿ]/;
/** Letters drawn in their joined shapes come back as those shapes; this gives the plain letters. */
const plain = (t: string): string => t.normalize("NFKC").replace(/ـ/g, "").replace(/\s+/g, " ").trim();

/**
 * The pieces of one cell, in reading order. A PDF gives them as they sit on the paper, left to right, and often one
 * letter at a time; Arabic is read the other way, so its pieces are turned round, and a Latin name or a number
 * inside it keeps its own order.
 */
function joinCell(pieces: Piece[]): string {
  const parts: { text: string; glue: boolean }[] = pieces.map((p, i) => ({ text: plain(p.text), glue: i > 0 && p.x - pieces[i - 1].end < 1.5 }));
  if (!parts.some((p) => ARABIC.test(p.text))) return plain(parts.map((p) => (p.glue ? "" : " ") + p.text).join(""));
  // Runs of pieces of one script, each joined as it is written.
  const runs: { arabic: boolean; items: { text: string; glue: boolean }[] }[] = [];
  for (const part of parts) {
    const arabic = ARABIC.test(part.text) || (!/[A-Za-z0-9]/.test(part.text) && (runs[runs.length - 1]?.arabic ?? true));
    const last = runs[runs.length - 1];
    if (last && last.arabic === arabic) last.items.push(part);
    else runs.push({ arabic, items: [part] });
  }
  const text = (run: (typeof runs)[number]): string => {
    if (!run.arabic) return run.items.map((p, i) => (i > 0 && !p.glue ? " " : "") + p.text).join("");
    // Turned round: the glue that tied a piece to the one before it now ties it to the one after.
    let out = "";
    for (let i = run.items.length - 1; i >= 0; i--) out += run.items[i].text + (i > 0 && !run.items[i].glue ? " " : "");
    return out;
  };
  return plain(runs.reverse().map(text).join(" "));
}

/** The pieces of one printed line, gathered into cells wherever no real gap sits between them. */
function cellsOf(pieces: Piece[], gap: number): Piece[] {
  const sorted = [...pieces].sort((a, b) => a.x - b.x);
  const groups: Piece[][] = [];
  for (const p of sorted) {
    const last = groups[groups.length - 1];
    if (last && p.x - Math.max(...last.map((q) => q.end)) < gap) last.push(p);
    else groups.push([p]);
  }
  return groups.map((g) => ({ x: g[0].x, end: Math.max(...g.map((q) => q.end)), text: joinCell(g) })).filter((c) => c.text.length > 0);
}

const DATE_START = /^(\d{4}[-/.]\d{1,2}[-/.]\d{1,2}|\d{1,2}[-/.]\d{1,2}[-/.]\d{4}|\d{1,2}[-/ ][A-Za-z]{3,9}[-/ ,]+\d{4})/;
const NUMBER = /^[-+(]?\s?\d[\d,]*(\.\d+)?\s?\)?-?\s?(SAR|SR|DR|CR|ريال|ر\.?\s?س\.?)?$/i;
const HEAD_NUMBER = /(مدين|دائن|سحب|إيداع|ايداع|خصم|مبلغ|القيمة|رصيد|debit|credit|withdraw|deposit|amount|value|balance|paid|money)/i;

async function fromPdf(file: File): Promise<string> {
  const pdfjs = await import("pdfjs-dist");
  const worker = (await import("pdfjs-dist/build/pdf.worker.min.mjs?url")).default;
  pdfjs.GlobalWorkerOptions.workerSrc = worker;
  let doc;
  try {
    doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  } catch (err) {
    if ((err as { name?: string })?.name === "PasswordException") throw new StatementFileError("هذا الملف محمي بكلمة مرور. افتحه عندك، واحفظ نسخة منه بدون كلمة مرور (طباعة ← حفظ كـ PDF)، ثم ارفعها.");
    throw new StatementFileError("ما قدرنا نفتح ملف PDF هذا. جرّب تنزّل الكشف من تطبيق بنكك مرة ثانية.");
  }
  const lines: Piece[][] = [];
  const pages = Math.min(doc.numPages, 60);
  for (let n = 1; n <= pages; n++) {
    const page = await doc.getPage(n);
    const content = await page.getTextContent();
    const byY = new Map<number, Piece[]>();
    for (const item of content.items as { str?: string; transform?: number[]; width?: number }[]) {
      const text = (item.str ?? "").trim();
      if (!text || !item.transform) continue;
      const x = item.transform[4];
      // Pieces within three points of height are one printed line.
      const y = Math.round(item.transform[5] / 3);
      const key = byY.has(y) ? y : byY.has(y + 1) ? y + 1 : byY.has(y - 1) ? y - 1 : y;
      byY.set(key, [...(byY.get(key) ?? []), { x, end: x + (item.width ?? text.length * 4), text }]);
    }
    for (const y of [...byY.keys()].sort((a, b) => b - a)) lines.push(cellsOf(byY.get(y)!, 7));
  }
  if (lines.length === 0) throw new StatementFileError("هذا الملف صورة للكشف (مسح ضوئي)، وما فيه نص نقرأه. نزّل الكشف من تطبيق بنكك أو موقعه مباشرة، أو ارفعه بصيغة Excel.");

  // The header names the money columns (مدين، دائن، الرصيد). A number on a later line belongs to the column whose
  // name it sits nearest to, so a purchase with nothing under «دائن» is never read as money coming in. The date and
  // the description are told by what they are, wherever they sit.
  const headAt = lines.findIndex((l) => l.length >= 3 && l.some((c) => HEAD_DATE.test(c.text)) && l.some((c) => HEAD_OTHER.test(c.text) && !HEAD_DATE.test(c.text)));
  const head = headAt >= 0 ? lines[headAt] : [];
  const money = head.filter((c) => HEAD_NUMBER.test(c.text) && !HEAD_DATE.test(c.text));
  const mid = (p: Piece) => (p.x + p.end) / 2;
  const rows: string[][] = [];
  if (headAt >= 0) rows.push(["التاريخ", "الوصف", ...money.map((c) => c.text)]);
  for (const line of lines.slice(headAt + 1)) {
    let date = "";
    let dateAt: Piece | null = null;
    const texts: string[] = [];
    const numbers: Piece[] = [];
    for (const cell of line) {
      const d = DATE_START.exec(cell.text);
      if (d && !date) {
        date = d[1];
        dateAt = cell;
        const rest = cell.text.slice(d[1].length).trim();
        if (rest) texts.push(rest);
      } else if (d) continue;
      else if (NUMBER.test(cell.text)) numbers.push(cell);
      else texts.push(cell.text);
    }
    if (!date) {
      // A description that ran on to a second line joins the row above it.
      const last = rows[rows.length - 1];
      if (last && rows.length > (headAt >= 0 ? 1 : 0) && numbers.length === 0 && texts.length > 0 && !HEAD_OTHER.test(texts.join(" ")) && texts.join(" ").length <= 60) last[1] = `${last[1]} ${texts.join(" ")}`.trim();
      continue;
    }
    if (money.length > 0) {
      const row = [date, texts.join(" "), ...money.map(() => "")];
      for (const n of numbers) {
        let at = head[0];
        for (const h of head) if (Math.abs(mid(h) - mid(n)) < Math.abs(mid(at) - mid(n))) at = h;
        const i = money.indexOf(at);
        if (i >= 0 && !row[2 + i]) row[2 + i] = n.text;
      }
      rows.push(row);
    } else {
      // No header to go by: the amount is the number nearest the date, and the balance the farthest.
      const from = dateAt ? mid(dateAt) : 0;
      rows.push([date, texts.join(" "), ...[...numbers].sort((a, b) => Math.abs(mid(a) - from) - Math.abs(mid(b) - from)).map((n) => n.text)]);
    }
  }
  return toTable(rows);
}

/** What kind of file it is, by its first bytes first (banks name files loosely) and its name second. */
export async function statementTable(file: File): Promise<string> {
  if (file.size > 15 * 1024 * 1024) throw new StatementFileError("الملف أكبر من 15 ميجا. نزّل كشف مدة أقصر (ثلاثة أشهر تكفي).");
  const first = new Uint8Array(await file.slice(0, 8).arrayBuffer());
  const starts = (...bytes: number[]) => bytes.every((b, i) => first[i] === b);
  const name = file.name.toLowerCase();
  if (starts(0x25, 0x50, 0x44, 0x46)) return fromPdf(file);
  if (starts(0x50, 0x4b)) return fromXlsx(file);
  if (starts(0xd0, 0xcf, 0x11, 0xe0)) throw new StatementFileError("هذا ملف Excel بالصيغة القديمة (xls). افتحه واحفظه بصيغة xlsx أو CSV، ثم ارفعه.");
  const text = await file.text();
  if (/^\s*(<\?xml[^>]*>\s*)?<(!doctype|html|table|meta|head|body)/i.test(text.slice(0, 600))) return fromHtml(text);
  if (/\.(pdf|xlsx)$/.test(name)) throw new StatementFileError("الملف ما هو بالصيغة اللي يقولها اسمه. نزّله من تطبيق بنكك مرة ثانية.");
  return text;
}
