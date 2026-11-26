import { plainText } from "./bank-sms";
import { DAILY_CATS, categoryOf, merchantKey, type DailyCat, type KnownStore } from "./daily";

/**
 * «ارفع كشف حسابك» (a trial, 26 Nov 2026, the owner's word): he gives his bank's statement and «صرفي» fills itself:
 * what he spends a month on each kind, and what he pays again and again.
 *
 * The page's rules hold here too (lib/daily.ts): the file is read in his browser, shown back to him to confirm, and
 * never sent anywhere or kept. No balance is read. What stays, if he accepts it, is a budget for each kind and the
 * names and amounts of his commitments, as if he had typed them.
 *
 * It reads a table: a CSV file as banks export it (or as a spreadsheet saves it), or rows pasted from a statement.
 * No real statements were at hand when this was written, so it goes by what such tables share: a date, a description
 * and an amount in each row, with or without a header. Rows it cannot read are counted and left out, never guessed.
 */
export interface StatementTx {
  /** «2026-11-26». */
  date: string;
  merchant: string;
  /** Riyals out of the account, above zero. */
  amount: number;
}

export interface StatementRead {
  txs: StatementTx[];
  /** Rows left out on purpose: money coming in, transfers, card payments. */
  ignored: number;
  /** Rows with no date or no amount we could read. */
  unread: number;
}

/** A line of a CSV file, with quoted cells. */
function cells(line: string, sep: string): string[] {
  const out: string[] = [];
  let cur = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') (cur += '"'), i++;
      else if (ch === '"') quoted = false;
      else cur += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === sep) (out.push(cur.trim()), (cur = ""));
    else cur += ch;
  }
  out.push(cur.trim());
  return out;
}

const sepOf = (lines: string[]): string => {
  const count = (s: string) => lines.slice(0, 12).reduce((t, l) => t + l.split(s).length - 1, 0);
  const tabs = count("\t");
  const semis = count(";");
  const commas = count(",");
  return tabs >= semis && tabs >= commas && tabs > 0 ? "\t" : semis > commas ? ";" : ",";
};

const HEAD_DATE = /(تاريخ|date)/i;
const HEAD_TEXT = /(وصف|تفاصيل|البيان|بيان|العملية|description|details|narrat|particular|merchant|transaction)/i;
const HEAD_OUT = /(مدين|سحب|مسحوب|خصم|debit|withdraw|paid out|money out)/i;
const HEAD_IN = /(دائن|إيداع|ايداع|credit|deposit|paid in|money in)/i;
const HEAD_AMOUNT = /(المبلغ|مبلغ|amount|value|القيمة)/i;
const HEAD_BALANCE = /(رصيد|balance)/i;

const INCOME = /(راتب|رواتب|salary|payroll|إيداع|ايداع|deposit|refund|استرجاع|استرداد|reversal|cashback|كاش باك)/i;
const MOVE = /(حوالة|حواله|تحويل|transfer|سداد بطاقة|تسديد بطاقة|card payment|سحب نقدي|صراف|\batm\b|cash withdrawal)/i;

/** «26/11/2026», «2026-11-26», «26-Nov-2026», «26 نوفمبر 2026»: the date as «2026-11-26», or null. */
const MONTHS: Record<string, number> = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12, يناير: 1, فبراير: 2, مارس: 3, أبريل: 4, ابريل: 4, مايو: 5, يونيو: 6, يوليو: 7, أغسطس: 8, اغسطس: 8, سبتمبر: 9, أكتوبر: 10, اكتوبر: 10, نوفمبر: 11, ديسمبر: 12 };
export function dateOf(raw: string): string | null {
  const t = raw.trim();
  const iso = (y: number, m: number, d: number) => (y >= 2000 && y <= 2100 && m >= 1 && m <= 12 && d >= 1 && d <= 31 ? `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}` : null);
  let m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/.exec(t);
  if (m) return iso(+m[1], +m[2], +m[3]);
  m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/.exec(t);
  if (m) return iso(+m[3], +m[2], +m[1]);
  m = /^(\d{1,2})[-/. ]\s*([A-Za-z؀-ۿ]{3,})[-/. ,]\s*(\d{4})/.exec(t);
  if (m) {
    const mon = MONTHS[m[2].toLowerCase().slice(0, 3)] ?? MONTHS[m[2]];
    return mon ? iso(+m[3], mon, +m[1]) : null;
  }
  return null;
}

/** «1,234.50», «(120.00)», «-45», «45.00 SAR»: the number, or null. A statement's own minus or brackets mean money out. */
function amountOf(raw: string): { value: number; out: boolean } | null {
  const t = raw.replace(/(SAR|SR|ر\.?\s?س\.?|ريال|﷼)/gi, "").trim();
  if (!t || !/\d/.test(t) || /[A-Za-z؀-ۿ]/.test(t)) return null;
  const neg = /^\(.*\)$/.test(t) || /^-/.test(t) || /-$/.test(t) || /\bDR\b/i.test(raw);
  const n = Number(t.replace(/[(),\s+-]/g, ""));
  return Number.isFinite(n) && n > 0 && n < 10_000_000 ? { value: Math.round(n * 100) / 100, out: neg } : null;
}

export function readStatement(raw: string): StatementRead {
  const lines = plainText(raw)
    .split(/\r?\n/)
    .map((l) => l.trimEnd())
    .filter((l) => l.trim().length > 0);
  const out: StatementRead = { txs: [], ignored: 0, unread: 0 };
  if (lines.length === 0) return out;
  const sep = sepOf(lines);
  const rows = lines.map((l) => cells(l, sep));

  // The header, when the table has one: the first of the early rows that names a date and an amount or a description.
  const headAt = rows.slice(0, 15).findIndex((r) => r.some((c) => HEAD_DATE.test(c)) && r.some((c) => HEAD_AMOUNT.test(c) || HEAD_OUT.test(c) || HEAD_TEXT.test(c)));
  const head = headAt >= 0 ? rows[headAt] : null;
  const col = (re: RegExp, not?: RegExp) => (head ? head.findIndex((c) => re.test(c) && !(not && not.test(c))) : -1);
  const cDate = col(HEAD_DATE);
  const cText = col(HEAD_TEXT, HEAD_DATE);
  const cOut = col(HEAD_OUT);
  const cIn = col(HEAD_IN);
  const cAmount = col(HEAD_AMOUNT, HEAD_BALANCE);
  const cBalance = col(HEAD_BALANCE);

  for (const r of rows.slice(headAt + 1)) {
    const dateAt = cDate >= 0 && dateOf(r[cDate] ?? "") ? cDate : r.findIndex((c) => dateOf(c) != null);
    const date = dateAt >= 0 ? dateOf(r[dateAt]) : null;
    if (!date) {
      out.unread++;
      continue;
    }
    // The description: its own column, or the longest cell that is neither a date nor a number.
    const text = (cText >= 0 ? r[cText] : undefined) ?? [...r].filter((c, i) => i !== dateAt && !amountOf(c) && !dateOf(c)).sort((a, b) => b.length - a.length)[0] ?? "";
    let amount: number | null = null;
    if (cOut >= 0) {
      amount = amountOf(r[cOut] ?? "")?.value ?? null;
      if (amount == null && cIn >= 0 && amountOf(r[cIn] ?? "")) {
        out.ignored++;
        continue;
      }
    } else if (cAmount >= 0) {
      const a = amountOf(r[cAmount] ?? "");
      // One amount column: a statement that signs money out leaves money in unsigned.
      if (a && !a.out && rows.slice(headAt + 1).some((x) => amountOf(x[cAmount] ?? "")?.out)) {
        out.ignored++;
        continue;
      }
      amount = a?.value ?? null;
    } else {
      // No header: the first number in the row that is not the date and not the last column of a wider row (a balance).
      const nums = r.map((c, i) => ({ i, a: i === dateAt ? null : amountOf(c) })).filter((x): x is { i: number; a: { value: number; out: boolean } } => x.a != null && x.i !== cBalance);
      amount = (nums.length > 1 ? nums[0] : nums[0])?.a.value ?? null;
    }
    if (amount == null) {
      out.unread++;
      continue;
    }
    if (INCOME.test(text) || MOVE.test(text)) {
      out.ignored++;
      continue;
    }
    out.txs.push({ date, merchant: text.replace(/\s+/g, " ").trim().slice(0, 60), amount });
  }
  return out;
}

export interface StatementSummary {
  /** The months the statement covers, «2026-11». */
  months: string[];
  /** Riyals a month on each kind, an average over those months, rounded to tens. */
  monthly: Record<DailyCat, number>;
  /** Purchases whose kind we could not tell; they are counted under «أخرى». */
  unknown: number;
  recurring: Recurring[];
}
export interface Recurring {
  key: string;
  name: string;
  /** What it takes each time, the middle of the amounts seen. */
  amount: number;
  /** The months it was seen in. */
  months: number;
  /** The day of the month it last fell on. */
  day: number;
}

const middle = (xs: number[]): number => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];

/** Everyday spending: a shop of these kinds visited every month is spending, never a commitment. */
const EVERYDAY: DailyCat[] = ["groceries", "dining", "fuel", "shopping"];

/**
 * What the statement says: what repeats, and a month's spending on each kind without it.
 *
 * A payment repeats when the same name appears in two months or more, once a month, on about the same day (five days
 * either way) and for about the same amount (a twentieth either way), and the name is not an everyday shop. What
 * repeats is a commitment, so it is left out of the kinds' sums: it would be counted twice otherwise.
 */
export function summarize(txs: StatementTx[], answered: Record<string, DailyCat>, stores: KnownStore[]): StatementSummary {
  const months = [...new Set(txs.map((t) => t.date.slice(0, 7)))].sort();
  const n = Math.max(1, months.length);
  const byName = new Map<string, StatementTx[]>();
  for (const t of txs) {
    const key = merchantKey(t.merchant);
    if (key.length >= 3) byName.set(key, [...(byName.get(key) ?? []), t]);
  }
  const recurring: Recurring[] = [];
  const repeats = new Set<string>();
  for (const [key, list] of byName) {
    const seen = new Set(list.map((t) => t.date.slice(0, 7))).size;
    if (seen < 2 || list.length !== seen) continue;
    const cat = categoryOf(list[0].merchant, answered, stores);
    if (cat && EVERYDAY.includes(cat)) continue;
    const mid = middle(list.map((t) => t.amount));
    const days = list.map((t) => Number(t.date.slice(8, 10)));
    if (!list.every((t) => Math.abs(t.amount - mid) <= mid * 0.05) || Math.max(...days) - Math.min(...days) > 5) continue;
    const last = [...list].sort((a, b) => b.date.localeCompare(a.date))[0];
    recurring.push({ key, name: last.merchant, amount: mid, months: seen, day: Number(last.date.slice(8, 10)) });
    repeats.add(key);
  }
  const sums = Object.fromEntries(DAILY_CATS.map(({ key }) => [key, 0])) as Record<DailyCat, number>;
  let unknown = 0;
  for (const t of txs) {
    if (repeats.has(merchantKey(t.merchant))) continue;
    const cat = categoryOf(t.merchant, answered, stores);
    if (!cat) unknown++;
    sums[cat ?? "other"] += t.amount;
  }
  const monthly = Object.fromEntries(DAILY_CATS.map(({ key }) => [key, Math.round(sums[key] / n / 10) * 10])) as Record<DailyCat, number>;
  return { months, monthly, unknown, recurring: recurring.sort((a, b) => b.amount - a.amount).slice(0, 20) };
}
