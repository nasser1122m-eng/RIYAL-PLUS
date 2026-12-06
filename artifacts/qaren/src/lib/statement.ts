import { plainText } from "./bank-sms";
import { nameCategory } from "./statement-names";
import { mccKind } from "./statement-mcc";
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
 *
 * 30 Nov 2026: the first real statements (two of the owner's own) showed what the made-up ones had not. What a bank
 * itself prints beside a purchase is now read: its code for the merchant's kind (lib/statement-mcc.ts), its word
 * for a purchase made abroad, the money a card's purchase was made in. And what is nobody's purchase is left out: the
 * bank's fee on a transfer and the tax on it, cash taken on a card, money loaded on a wallet.
 *
 * 28 Nov 2026 (the owner: «يرفع كشف حساب لآخر شهر أو شهرين أو 3 شهور» on «محفظتي»): the same reading now takes a
 * table from any file (lib/statement-grid.ts turns a PDF, an Excel sheet or a CSV into rows of cells), keeps only the
 * months he asked for, and takes a second opinion on the names it does not know (lib/statement-ai.ts: the names of
 * shops only, never an amount, a date or a balance). The sums stay here: nobody else adds them up.
 */
export interface StatementTx {
  /** «2026-11-26». */
  date: string;
  merchant: string;
  /** Riyals out of the account, above zero. */
  amount: number;
  /** A transfer or a payment by SADAD: never spending, but a rent or an instalment is often one. */
  move?: boolean;
  /** A transfer: its text may name a person, so it is never sent anywhere and never kept as a commitment's name. */
  person?: boolean;
  /** The row itself says it was bought on the internet: its kind when the shop's name does not tell. */
  online?: boolean;
  /** The row itself says it was bought abroad: the bank's word for it («دولي»), or an amount in another country's money beside the riyals. */
  abroad?: boolean;
  /** The merchant's category code as the bank printed it beside the purchase («MCC-5411»): the bank's own word for the shop's kind. */
  mcc?: string;
  /**
   * The bank's own fee on this purchase (a purchase made abroad), when the statement prints it on a row of its own:
   * riyals, with its tax. It is money he paid, so the sums count it with the purchase; it is no purchase of its own,
   * and `amount` stays what the shop took (see foldFees).
   */
  fee?: number;
  /** The words of the statement's own card column («البطاقة», «Card»), when it has one: which card paid (lib/statement-cards.ts). */
  card?: string;
}

export interface StatementRead {
  txs: StatementTx[];
  /** Rows left out on purpose: money coming in, transfers, card payments. */
  ignored: number;
  /** Rows that look like a payment and could not be read: a date with no amount, or an amount with no date. */
  unread: number;
  /**
   * The statement's own lines found among its rows: a balance carried over, a total, a line of words with no date
   * and no amount, a row the file printed twice. They were read and are no payment, so they are no doubt about the
   * reading and he is not told of them (29 Nov 2026: every statement has an opening balance, and «صف ما انقرأ» on a
   * statement read in full was a doubt raised for nothing).
   */
  own?: number;
  /**
   * The reading checked against the statement itself, when it prints a balance after each row: a row is right when
   * the balance moved by exactly its amount. `checked` rows could be tested, `ok` of them fit, `off` did not (a row
   * the file holds and we did not read, or an amount read wrong), and `fixed` are rows whose direction (money out
   * or money in) the balance corrected. Absent when the statement prints no balance. When few of the rows fit
   * (`ok` well under `checked`), the reading and the statement disagree, and the figures are not to be relied on.
   */
  proof?: { checked: number; ok: number; off: number; fixed: number };
  /** Rows that were the bank's fee on a purchase made abroad, and are counted with that purchase (StatementTx.fee). */
  fees?: number;
}

/** A statement as a table: each row its cells, as read from the file. */
export type Grid = string[][];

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

/** A CSV file's text, or rows pasted from a statement, as a table. */
export function textGrid(raw: string): Grid {
  const lines = plainText(raw)
    .split(/\r?\n/)
    .map((l) => l.trimEnd())
    .filter((l) => l.trim().length > 0);
  if (lines.length === 0) return [];
  const sep = sepOf(lines);
  return lines.map((l) => cells(l, sep));
}

const HEAD_DATE = /(تاريخ|date)/i;
const HEAD_TEXT = /(وصف|تفاصيل|البيان|بيان|العملية|الشرح|شرح|ملاحظ|description|details|narrat|particular|merchant|transaction|remark)/i;
const HEAD_OUT = /(مدين|سحب|مسحوب|خصم|debit|withdraw|paid out|money out|\bdr\b)/i;
const HEAD_IN = /(دائن|إيداع|ايداع|إضافة|اضافة|credit|deposit|paid in|money in|\bcr\b)/i;
const HEAD_AMOUNT = /(المبلغ|مبلغ|amount|value|القيمة)/i;
const HEAD_BALANCE = /(رصيد|balance)/i;

/** Words that say a row is a purchase: with a balance beside it, they tell an account (it falls) from a card's debt (it rises). */
const BOUGHT = /(\bpos\b|purchase|شراء|مشتريات|نقاط\s*(?:ال)?بيع)/i;
const INCOME = /(راتب|رواتب|salary|payroll|إيداع|ايداع|deposit|refund|استرجاع|استرداد|reversal|cashback|كاش باك)/i;
/**
 * Money that only moves between his own things: never spending, never a commitment. A transfer to his own account at
 * another bank is one of them (30 Nov 2026): a bank's statement prints the purpose chosen for a transfer, and «حسابي
 * في بنك آخر» is one of the purposes it offers. Such rows had been counted among his payments.
 */
const OWN = /(سداد بطاقة|تسديد بطاقة|card payment|سحب نقدي|صراف|\batm\b|cash withdrawal|حساب(?:ي|اتي)\s+في\s+(?:ال)?بنك|لحساب(?:ي|اتي)(?![\u0600-\u06FF])|بين\s+حساباتي|\bown\s+account|between\s+(?:my|own)\s+accounts)/i;
const MOVE = /(حوالة|حواله|تحويل|transfer|سداد|sadad)/i;
/**
 * The bank's own charge for moving money, and the tax on that charge: a few halalas beside each transfer, on a row
 * of their own. No shop took them and no card returns on them, so they are no spending on a kind and no commitment.
 * (A purchase's row may name a tax too, «VAT CHRG: 0.00»: a row that says it is a purchase is one.)
 */
const BANK_FEE = /(رسوم\s+(?:ال)?(?:تحويل|حوال[ةه])|ضريبة\s+القيمة\s+المضافة|transfer\s+(?:fee|charge)s?|vat\s+on\s+(?:fee|charge)s?)/i;
/**
 * The bank's fee on a purchase made abroad, printed on a row of its own (30 Nov 2026, the owner's statement: four
 * rows under «آبل», 50.00 and 1.15 on one day, 3.99 and 0.09 on another, and the sheet took all four for
 * subscriptions). Such a row is a share of the purchase beside it: what the banks here publish for a purchase made
 * abroad, alone or with the 15% tax on it. A statement may also print that tax on a third row.
 *
 * A row is taken for a purchase's fee only when nothing is guessed:
 *  - it carries the purchase's own name, falls on its day or the day after, and is one of those shares of it to the
 *    halala; or
 *  - the row itself says it is a fee, and carries the purchase's name (then any small share, up to three days on); or
 *  - the row itself says it is a fee, names no shop, and is one of those shares of a purchase of the same days.
 * Anything else stays the row it was: a card's yearly fee is a payment of his own, and one to follow.
 */
const FEE_WORD = /(رسوم|عمول[ةه]|\bfees?\b|\bcharges?\b(?!\s*:)|commission|mark-?up)/i;
const FEE_BASES = [1, 1.5, 1.75, 2, 2.25, 2.5, 2.75, 3, 3.5];
const FEE_SHARES: number[] = [...FEE_BASES, ...FEE_BASES.map((b) => b * 1.15)].map((b) => b / 100);
/** A bank rounds a fee to the halala, or cuts it there: a halala either way. */
const feeFits = (fee: number, on: number): boolean => FEE_SHARES.some((share) => Math.abs(fee - on * share) <= 0.0101);
const dayNo = (iso: string): number => Math.round(Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10))) / 86_400_000);

/**
 * The rows that are a purchase's fee, put on their purchase and taken out of the list. `says[i]`: row i's own words
 * call it a fee. A purchase takes one fee (and that fee's tax); the nearest row wins when two could be its purchase.
 */
export function foldFees(txs: StatementTx[], says: boolean[] = []): { txs: StatementTx[]; folded: number } {
  const keys = txs.map((t) => merchantKey(t.merchant));
  const gone = new Set<number>();
  const fees = new Map<number, number>();
  txs.forEach((f, i) => {
    if (f.move || f.person || !(f.amount > 0)) return;
    let best = -1;
    let bestScore = Infinity;
    txs.forEach((p, j) => {
      if (j === i || gone.has(j) || fees.has(j) || says[j] || p.move || p.person) return;
      const share = f.amount / p.amount;
      if (!(p.amount > f.amount) || share < 0.004 || share > 0.05) return;
      const days = dayNo(f.date) - dayNo(p.date);
      const named = keys[i].length >= 3 && keys[j].length >= 3 && (keys[i] === keys[j] || ` ${keys[i]} `.includes(` ${keys[j]} `));
      if (!named && !says[i]) return;
      if (days < 0 || days > (says[i] ? 3 : 1)) return;
      if (!(named && says[i]) && !feeFits(f.amount, p.amount)) return;
      const score = days * 1000 + Math.abs(i - j);
      if (score < bestScore) {
        best = j;
        bestScore = score;
      }
    });
    if (best < 0) return;
    gone.add(i);
    fees.set(best, f.amount);
    // The tax on that fee, on a row of its own: 15% of it, the same day, under the same name or its own word.
    const tax = txs.findIndex((v, k) => k !== i && k !== best && !gone.has(k) && !fees.has(k) && v.date === f.date && Math.abs(v.amount - f.amount * 0.15) <= 0.0101 && v.amount < f.amount && (says[k] || (keys[k].length >= 3 && keys[k] === keys[i])));
    if (tax >= 0) {
      gone.add(tax);
      fees.set(best, f.amount + txs[tax]!.amount);
    }
  });
  if (gone.size === 0) return { txs, folded: 0 };
  // The bank charged it as a purchase made abroad, so it is one, whatever the row's own words said.
  const out = txs.flatMap((t, i) => (gone.has(i) ? [] : [fees.has(i) ? { ...t, abroad: true, fee: Math.round(((t.fee ?? 0) + fees.get(i)!) * 100) / 100 } : t]));
  return { txs: out, folded: gone.size };
}

/** A card statement's own word for cash taken on the card, as the row's kind («CASH», «CASH ADVANCE»): his own money, never a purchase. */
const CASH_KIND = /\bcash(?:\s+(?:advance|withdrawal))?\s*$/i;
/** The merchant's category code, as a statement prints it beside a purchase: «MCC-5411», «MCC: 5411». */
const MCC = /\bMCC\s*[-:]?\s*(\d{4})\b/i;
/**
 * The bank's word for a purchase made abroad («شراء نقاط بيع دولي», «مشتريات دولية», «international purchase»), or
 * the purchase's own money named beside its amount («USD: 25.00»). The word alone is not enough: a purchase at home
 * may carry «صراف آلي دولي» for the kind of terminal it went through.
 */
const ABROAD = /((?:شراء|مشتريات)[^،,]{0,25}دولي|international\s+(?:purchase|pos|transaction)|\bintl\b|\b(?:USD|EUR|GBP|AED|KWD|BHD|QAR|OMR|EGP|JOD|TRY|INR|CHF|JPY|CNY|CAD|AUD)\s*:\s*\d)/i;
/** A column that names the money each row was paid in. */
const HEAD_CURRENCY = /^(?:currency|ccy|العملة|عملة)$/i;
/** A column that names the card each purchase was paid with (6 Dec 2026). */
const HEAD_CARD = /^(?:البطاقة|بطاقة|بطاقة الدفع|اسم البطاقة|card|card name|paid with)$/i;
const RIYALS = /^(?:SAR|SR|ر\.?\s?س\.?|ريال|﷼)?$/i;
/**
 * The statement's own lines inside its table: a balance carried over, a total. Never a payment. (The Arabic for an
 * opening, a closing and an earlier balance is also read with letters missing: a font whose table is broken drops
 * «ل» and «ا», and such a line counted as a purchase would be the largest one on the statement.)
 */
const NOT_A_ROW = /(opening balance|closing balance|balance (?:brought|carried) forward|\bb\/f\b|\bc\/f\b|الرصيد الافتتاحي|رصيد افتتاحي|الرصيد السابق|رصيد سابق|رصيد مدور|الرصيد الختامي|رصيد ختامي|رصيد\s*ا?\s*ل?\s*(?:افتت|خت\s*ا?\s*م|س\s*ا?\s*بق)|^\s*(?:sub\s?|grand\s)?totals?\b|^\s*(?:ال)?(?:[إا]جمالي|مجموع))/i;
/** A line of a page that is the statement's own and no part of a payment: a balance carried over, a total, the page's number. */
export const ownLine = (text: string): boolean => NOT_A_ROW.test(text) || /^\s*(?:page|صفحة)\s*\d|\bpage\s+\d+\s*(?:of|\/)\s*\d+/i.test(text);
/** A column that only says which way each row went. */
const WAY_OUT = /^(?:dr|debit|d|مدين|خصم|سحب)\.?$/i;
const WAY_IN = /^(?:cr|credit|c|دائن|إيداع|ايداع)\.?$/i;
/** A cell that says only «DR» or «CR» (in either language): which way its row's money went. */
export const wayOf = (cell: string): "out" | "in" | null => (WAY_OUT.test(cell.trim()) ? "out" : WAY_IN.test(cell.trim()) ? "in" : null);
/** A header for a column that describes the row and never names the shop: its kind, its channel, its state. */
const HEAD_SIDE = /(type|نوع|channel|قناة|status|حالة|category|تصنيف|فئة|currency|العملة|branch|فرع|\bmode\b|method|طريقة)/i;
/** A cell that is a reference, not words: one run of letters and digits. */
const isCode = (c: string): boolean => /^[A-Za-z0-9\-_/.:#*]{6,}$/.test(c) && /\d/.test(c);
/** Of two columns that both say «amount», the one in riyals is the payment; the one in the purchase's own currency is not. */
export const amountRank = (c: string): number => (/(sar|ريال|local|billing|المحلي|محلي)/i.test(c) ? 0 : /(foreign|original|currency|\bfx\b|أجنبي|اجنبي|الأصلي|بالعملة)/i.test(c) ? 2 : 1);
/** Of those, the ones between people: the row may carry a name. A bill paid through SADAD names a company. */
const PERSON = /(حوالة|حواله|تحويل|transfer)/i;
const ONLINE = /(\bonline\b|\becom(?:merce)?\b|e-commerce|\binternet\b|[اإ]نترنت|[اإ]لكتروني)/i;

/**
 * What a header's cell names, for a reader that has the cells' places on a page (lib/statement-grid.ts). The text is
 * also tried with its spaces taken out: a PDF often hands over a word's letters one by one.
 */
export type HeadKind = "date" | "text" | "out" | "in" | "amount" | "balance";
export function headKind(cell: string): HeadKind | null {
  if (cell.length > 40) return null;
  const is = (re: RegExp) => re.test(cell) || re.test(cell.replace(/\s+/g, ""));
  if (is(HEAD_BALANCE)) return "balance";
  if (is(HEAD_DATE)) return "date";
  const out = is(HEAD_OUT);
  const inn = is(HEAD_IN);
  if (out && inn) return "amount";
  if (out) return "out";
  if (inn) return "in";
  if (is(HEAD_AMOUNT)) return "amount";
  return is(HEAD_TEXT) ? "text" : null;
}

/** «26/11/2026», «2026-11-26», «26-Nov-2026», «26 نوفمبر 2026»: the date as «2026-11-26», or null. */
const MONTHS: Record<string, number> = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12, يناير: 1, فبراير: 2, مارس: 3, أبريل: 4, ابريل: 4, مايو: 5, يونيو: 6, يوليو: 7, أغسطس: 8, اغسطس: 8, سبتمبر: 9, أكتوبر: 10, اكتوبر: 10, نوفمبر: 11, ديسمبر: 12 };
export function dateOf(raw: string): string | null {
  const t = raw.trim();
  const iso = (y: number, m: number, d: number) => (y >= 2000 && y <= 2100 && m >= 1 && m <= 12 && d >= 1 && d <= 31 ? `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}` : null);
  const month = (name: string): number | undefined => MONTHS[name.toLowerCase().slice(0, 3)] ?? MONTHS[name];
  // «26/11/26»: a year of two digits is this century's, and never one still to come (a Hijri «17/06/48» is not 2048).
  const short = (yy: number): number => (2000 + yy <= new Date().getUTCFullYear() + 1 ? 2000 + yy : 0);
  let m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/.exec(t);
  if (m) return iso(+m[1], +m[2], +m[3]);
  m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/.exec(t);
  if (m) return iso(+m[3], +m[2], +m[1]);
  m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2})(?!\d)/.exec(t);
  if (m) return iso(short(+m[3]), +m[2], +m[1]);
  m = /^(\d{1,2})[-/. ]\s*([A-Za-z؀-ۿ]{3,})[-/. ,]\s*(\d{4}|\d{2})(?!\d)/.exec(t);
  if (m) {
    const mon = month(m[2]);
    return mon ? iso(m[3].length === 2 ? short(+m[3]) : +m[3], mon, +m[1]) : null;
  }
  m = /^([A-Za-z]{3,})\.?\s+(\d{1,2}),?\s+(\d{4})/.exec(t);
  if (m) {
    const mon = month(m[1]);
    return mon ? iso(+m[3], mon, +m[2]) : null;
  }
  // «Sep-2026-01», «2026-Sep-01»: «01-Sep-2026» as a right-to-left page shows it, its three parts turned round.
  // (With a time, the day lands after it: «Nov-2026 19:29-25».)
  m = /^([A-Za-z]{3,})[-/. ](\d{4})(?:\s+\d{1,2}:\d{2}(?::\d{2})?)?[-/. ](\d{1,2})(?!\d)/.exec(t);
  if (m) {
    const mon = month(m[1]);
    return mon ? iso(+m[2], mon, +m[3]) : null;
  }
  m = /^(\d{4})[-/. ]([A-Za-z]{3,})[-/. ](\d{1,2})(?!\d)/.exec(t);
  if (m) {
    const mon = month(m[2]);
    return mon ? iso(+m[1], mon, +m[3]) : null;
  }
  return null;
}

interface Amount {
  value: number;
  /** The statement's own minus, brackets or «DR»: money out, on most statements. */
  out: boolean;
  /** «CR» beside the number: money in. */
  cr: boolean;
  dr: boolean;
}
/** «1,234.50», «(120.00)», «-45», «45.00 SAR», «45.00 DR»: the number, or null. */
export function amountOf(raw: string): Amount | null {
  const dr = /\bDR\b/i.test(raw);
  const cr = /\bCR\b/i.test(raw);
  const t = raw.replace(/(SAR|SR|ر\.?\s?س\.?|ريال|﷼|\bDR\b|\bCR\b)/gi, "").trim();
  if (!t || !/\d/.test(t) || /[A-Za-z؀-ۿ]/.test(t)) return null;
  const neg = /^\(.*\)$/.test(t) || /^-/.test(t) || /-$/.test(t);
  const n = Number(t.replace(/[(),\s+-]/g, ""));
  return Number.isFinite(n) && n > 0 && n < 10_000_000 ? { value: Math.round(n * 100) / 100, out: neg || dr, cr, dr } : null;
}

/** A balance with its own sign, for telling money out from money in when the amounts carry no sign. */
function balanceOf(raw: string): number | null {
  const a = amountOf(raw);
  // A minus, brackets or «DR» on a balance: the account is overdrawn.
  if (a) return a.out ? -a.value : a.value;
  return /^[\s(]*-?0+(?:[.,]0+)?[\s)]*(?:SAR|SR|ريال)?$/i.test(raw.trim()) ? 0 : null;
}

/**
 * The shop in a statement's description: «POS PURCHASE PANDA 1123 RIYADH» → «PANDA RIYADH». The words every row
 * carries (how it was paid), the terminal and reference numbers and the card's digits say nothing about where the
 * money went, and they change from row to row, which would hide a payment that repeats.
 */
const WORDS_OUT = /\b(?:pos|purchase|mada|visa|master\s?card|apple\s?pay|ecom(?:merce)?|e-commerce|online|internet|card|ref(?:erence)?(?:\s?no)?|auth(?:orization)?|trx|txn|contactless|atheer|sadad|bill\s?payment|sar|usd|eur|gbp|aed|kwd|bhd|qar|omr|egp)\b\.?/gi;
/** What a bank prints round a purchase besides the shop: its category code, the card's last digits after the network's letters, the tax and the charges. */
const CODES_OUT = /\bMCC\s*[-:]?\s*\d{4}\b|\b(?:MC|VISA|MADA)\d{4}\b|\bVAT\s+CHRG\s*:?|\bCharges?\s*:/gi;
const BOUGHT_AR = String.raw`(?:عملية\s+)?(?:شراء|مشتريات)(?:\s+عبر)?(?:\s+نقاط\s+(?:ال)?بيع(?:\s+دولي[ةه]?)?|\s+(?:ال)?[اإ]نترنت)?`;
const WORDS_OUT_AR = new RegExp(String.raw`${BOUGHT_AR}|نقاط\s+(?:ال)?بيع|عبر\s+(?:ال)?[اإ]نترنت|بطاقة\s+رقم|(?:سداد|دفع)\s+(?:ال)?(?:فاتورة|فواتير)(?:\s+سداد)?`, "g");
const BOUGHT_PHRASE = new RegExp(BOUGHT_AR);
/** A token of digits and marks only: a branch, a time, a reference. (Arabic letters are not «\w» to a pattern, so the marks are named.) */
const MARKS_ONLY = /^[\d.,:;/\\|#*()[\]{}<>+=_~'"!?@%$^-]+$/;
export function shopOf(text: string): string {
  const plain = text.replace(/\s+/g, " ").trim();
  // A large bank here writes a purchase as the shop, then «CITY:» and what it knows of the purchase (the terminal,
  // the category code, the card, the tax): «<shop> CITY:… شراء انترنت …», «شراء عبر نقاط بيع - Apple Pay <shop>
  // CITY:…», and for one made abroad «<shop> شراء نقاط بيع دولي <town> CITY:…». The shop stands before «CITY:», on
  // the one side of the bank's words for a purchase that holds a name.
  const at = plain.search(/\bCITY\s*:/i);
  let from = plain;
  if (at > 2) {
    from = plain.slice(0, at);
    const said = BOUGHT_PHRASE.exec(from);
    if (said) {
      const before = from.slice(0, said.index).trim();
      from = /[A-Za-z\u0600-\u06FF]{2,}/.test(before) ? before : from.slice(said.index + said[0].length);
    }
  }
  const kept = from
    // «3 OF 4» on an instalment's row: which one it is, not who took it.
    .replace(/\b\d+\s*(?:of|من)\s*\d+\b/gi, " ")
    .replace(CODES_OUT, " ")
    .replace(WORDS_OUT, " ")
    .replace(WORDS_OUT_AR, " ")
    .split(/\s+/)
    // Out: numbers and marks, a card's masked digits («****4455»), a long reference inside a word, and «مدى».
    .filter((w) => w.length > 0 && !MARKS_ONLY.test(w.replace(/[xX*]+(?=\d)/g, "")) && !/\d{5,}/.test(w) && w !== "مدى")
    .join(" ")
    .replace(/^[\s\-:/|.,]+|[\s\-:/|.,]+$/g, "")
    .trim();
  return (kept.length >= 3 ? kept : from.trim().length >= 3 ? from.trim() : plain).slice(0, 60);
}

interface Row {
  date: string;
  /** The shop's cell. */
  text: string;
  /** Every word of the row, for what kind of row it is. */
  words: string;
  /** The row's own «DR» or «CR», from a column that says nothing else. */
  way: "out" | "in" | null;
  /** Two columns, money out and money in: the one that holds a number says which. */
  out: number | null;
  inn: number | null;
  /** One amount column, or no header at all. */
  amount: Amount | null;
  balance: number | null;
  /** The money the row was paid in, from a column that names it; empty when the statement has none. */
  cur: string;
  /** The card column's words; empty when the statement has none. */
  card: string;
}

/** The statement's rows, once the file is a table: a header when it has one, then a date, a description and an amount in each row. */
export function readRows(grid: Grid): StatementRead {
  const out: StatementRead = { txs: [], ignored: 0, unread: 0 };
  const rows = grid.map((r) => r.map((c) => plainText(String(c ?? "")).trim())).filter((r) => r.some((c) => c.length > 0));
  if (rows.length === 0) return out;
  let own = 0;

  // A file whose dates are written month first («11/13/2026», as an export set to US English writes them) has no row
  // that reads day first, since no month is 13. When the file itself proves it (a second part over 12 somewhere, and
  // nowhere a first part over 12), each such date is turned to day first before anything else reads it. A file where
  // every day is 12 or under proves nothing, and is read day first, as the banks here write.
  const MONTH_DAY = /^(\d{1,2})([-/.])(\d{1,2})\2(\d{4}|\d{2})(?!\d)(.*)$/;
  let dayFirst = 0;
  let monthFirst = 0;
  for (const r of rows)
    for (const c of r) {
      const m = MONTH_DAY.exec(c);
      if (!m) continue;
      if (+m[1] > 12 && +m[3] <= 12) dayFirst++;
      else if (+m[3] > 12 && +m[3] <= 31 && +m[1] >= 1 && +m[1] <= 12) monthFirst++;
    }
  if (monthFirst > 0 && dayFirst === 0)
    for (const r of rows)
      r.forEach((c, i) => {
        const m = MONTH_DAY.exec(c);
        if (m && +m[1] >= 1 && +m[1] <= 12) r[i] = `${m[3]}${m[2]}${m[1]}${m[2]}${m[4]}${m[5]}`;
      });

  // The header, when the table has one: among the early rows, the one that names a date and the most of the other
  // columns. A header's cells are short; a line of the account's details above the table is not one.
  const short = (r: string[]) => r.filter((c) => c.length <= 40 && !/\d/.test(c));
  const heads = (r: string[]): number => {
    const s = short(r);
    if (!s.some((c) => HEAD_DATE.test(c))) return 0;
    return [HEAD_TEXT, HEAD_OUT, HEAD_IN, HEAD_AMOUNT, HEAD_BALANCE].filter((re) => s.some((c) => re.test(c) && !(re === HEAD_TEXT && HEAD_DATE.test(c)))).length;
  };
  let headAt = -1;
  let best = 0;
  rows.slice(0, 40).forEach((r, i) => {
    const n = heads(r);
    if (n > best && r.some((c) => HEAD_AMOUNT.test(c) || HEAD_OUT.test(c) || HEAD_TEXT.test(c))) (best = n), (headAt = i);
  });
  const head = headAt >= 0 ? rows[headAt] : null;
  const data = rows.slice(headAt + 1);
  const dated = data.filter((r) => r.some((c) => dateOf(c) != null));
  const width = Math.max(...rows.map((r) => r.length));
  const columns = Array.from({ length: width }, (_, i) => i);
  const filled = (i: number): string[] => dated.map((r) => r[i] ?? "").filter((c) => c.length > 0);
  // A column that only says «DR» or «CR» (or «مدين», «دائن») on each row: the way the money went, beside its amount.
  const cWay = columns.find((i) => filled(i).length >= Math.max(2, dated.length * 0.8) && filled(i).every((c) => WAY_OUT.test(c) || WAY_IN.test(c))) ?? -1;
  const col = (re: RegExp, not?: RegExp) => (head ? head.findIndex((c, i) => i !== cWay && re.test(c) && !(not && not.test(c))) : -1);
  const cDate = col(HEAD_DATE);
  const cOutRaw = col(HEAD_OUT);
  const cInRaw = col(HEAD_IN);
  // «مدين/دائن» in one cell is one signed column, not two.
  const twoColumns = cOutRaw >= 0 && cOutRaw !== cInRaw;
  const cOut = twoColumns ? cOutRaw : -1;
  const cIn = twoColumns ? cInRaw : -1;
  const amounts = head ? columns.filter((i) => i !== cWay && HEAD_AMOUNT.test(head[i] ?? "") && !/(رصيد|balance|تاريخ|date)/i.test(head[i] ?? "")).sort((x, y) => amountRank(head[x]) - amountRank(head[y]) || x - y) : [];
  const cAmount = twoColumns ? -1 : cOutRaw >= 0 ? cOutRaw : (amounts[0] ?? -1);
  const cBalance = col(HEAD_BALANCE);
  // A column that names the money each row was paid in (a card's statement): a row not in riyals was bought abroad.
  const cCur = head ? head.findIndex((c, i) => i !== cWay && HEAD_CURRENCY.test(c)) : -1;
  // The description. A table may hold several columns of words (a kind of transaction, the shop, a channel): the
  // shop is the one whose words change most from row to row, unless the header's own description does about as
  // well. A column of references changes on every row and says nothing, so it is never the one.
  const cCard = head ? head.findIndex((c, i) => i !== cWay && HEAD_CARD.test(c.trim())) : -1;
  const taken = new Set([cDate, cOut, cIn, cAmount, cBalance, cWay, cCur, cCard, ...amounts]);
  const wordy = (i: number): boolean => {
    const cells = filled(i);
    return cells.length > 0 && cells.filter((c) => dateOf(c) == null && amountOf(c) == null).length >= cells.length * 0.5 && !(head && HEAD_DATE.test(head[i] ?? ""));
  };
  const textCols = head ? columns.filter((i) => !taken.has(i) && wordy(i)) : [];
  const variety = (i: number): number => new Set(filled(i).filter((c) => !isCode(c))).size;
  const codes = (i: number): boolean => filled(i).filter(isCode).length >= filled(i).length * 0.7;
  const side = (i: number): boolean => head != null && HEAD_SIDE.test(head[i] ?? "");
  const named = head ? head.findIndex((c, i) => i !== cWay && HEAD_TEXT.test(c) && !HEAD_DATE.test(c) && !side(i)) : -1;
  const most = textCols.filter((i) => !codes(i) && !side(i)).sort((x, y) => variety(y) - variety(x) || x - y)[0] ?? -1;
  const cText = named >= 0 && textCols.includes(named) && !codes(named) && variety(named) * 2 >= variety(most) ? named : most >= 0 ? most : named >= 0 ? named : col(HEAD_TEXT, HEAD_DATE);

  const dateIn = (r: string[]): number => (cDate >= 0 && dateOf(r[cDate] ?? "") ? cDate : r.findIndex((c) => dateOf(c) != null));
  const numbersOf = (r: string[], dateAt: number) => r.map((c, i) => ({ i, a: i === dateAt || i === cWay || i === cBalance || dateOf(c) ? null : amountOf(c) })).filter((x): x is { i: number; a: Amount } => x.a != null);
  // With no header to name them: do this statement's rows carry two numbers, an amount and then the balance?
  const counts = dated.map((r) => numbersOf(r, dateIn(r)).length).filter((n) => n > 0);
  const paired = counts.length >= 4 && counts.filter((n) => n >= 2).length >= counts.length * 0.8;

  const read: Row[] = [];
  for (const r of data) {
    const dateAt = dateIn(r);
    const date = dateAt >= 0 ? dateOf(r[dateAt]) : null;
    if (!date) {
      // No date: a row that still carries an amount looks like a payment we could not read, and is told. A line of
      // words only, or the statement's own line (a total, a balance), is none.
      if (!ownLine(r.join(" ")) && r.some((c) => amountOf(c) != null)) out.unread++;
      else own++;
      continue;
    }
    // The shop: its own column, or the longest cell that is neither a date nor a number. And every word of the row,
    // for what kind of row it is (money in, a transfer, a purchase on the internet).
    const loose = r.filter((c, i) => i !== dateAt && !amountOf(c) && !dateOf(c));
    const text = (cText >= 0 ? r[cText] : undefined) || [...loose].sort((a, b) => b.length - a.length)[0] || "";
    const words = (head ? textCols.map((i) => r[i] ?? "").filter((c) => c && !isCode(c)) : loose).join(" ");
    const way = cWay >= 0 ? (WAY_OUT.test(r[cWay] ?? "") ? "out" : WAY_IN.test(r[cWay] ?? "") ? "in" : null) : null;
    const row: Row = { date, text, words: words || text, way, out: null, inn: null, amount: null, balance: cBalance >= 0 ? balanceOf(r[cBalance] ?? "") : null, cur: cCur >= 0 ? (r[cCur] ?? "").trim() : "", card: cCard >= 0 ? (r[cCard] ?? "").trim() : "" };
    if (cOut >= 0) {
      row.out = amountOf(r[cOut] ?? "")?.value ?? null;
      row.inn = cIn >= 0 ? (amountOf(r[cIn] ?? "")?.value ?? null) : null;
    } else if (cAmount >= 0) {
      row.amount = amountOf(r[cAmount] ?? "");
    } else {
      // No header: the first number in the row that is not the date; in a wider row the last one is the balance.
      // (A header that names the balance and no amount: the balance's column is never the amount.)
      const nums = numbersOf(r, dateAt);
      row.amount = nums[0]?.a ?? null;
      if (cBalance < 0 && nums.length > 1) row.balance = balanceOf(r[nums[nums.length - 1].i]);
      // Where the rows carry an amount and a balance, a row with one number carries the balance alone: a balance
      // brought forward, whatever its words say (or fail to say, when the file's letters came through broken).
      if (cBalance < 0 && nums.length === 1 && paired) (row.balance = balanceOf(r[nums[0].i])), (row.amount = null);
      // A balance carried over («Opening Balance 11,539.07») holds one number: the balance the rows start from.
      if (cBalance < 0 && nums.length === 1 && NOT_A_ROW.test(row.words)) (row.balance = balanceOf(r[nums[0].i])), (row.amount = null);
      // A line of the account's details that came in with the rows carries several, and none of them is a row's.
      if (nums.length > 1 && NOT_A_ROW.test(row.words)) (row.balance = null), (row.amount = null);
    }
    read.push(row);
  }

  // One amount column: which rows are money out? The statement's own marks say, when it has them; then the balance
  // (it falls when money goes out); and with neither, every row is taken as money out but the ones named as income.
  const single = read.filter((x) => x.amount != null);
  const asc = read.length < 2 || read[0].date <= read[read.length - 1].date;
  const byBalance = (i: number): "out" | "in" | null => {
    const me = read[i];
    const before = read[asc ? i - 1 : i + 1];
    if (!me?.amount || me.balance == null || before?.balance == null) return null;
    const moved = me.balance - before.balance;
    return Math.abs(Math.abs(moved) - me.amount.value) > 0.011 ? null : moved < 0 ? "out" : "in";
  };
  const anyDrCr = single.some((x) => x.amount!.dr || x.amount!.cr);
  const anyDr = single.some((x) => x.amount!.dr);
  const signed = single.filter((x) => x.amount!.out).length;
  // A minus is money out on an account's statement, and money back on a card's. The balance tells which when it is
  // there; without it, the sign most rows carry is the purchases': people buy more often than they are paid.
  let minusIsOut = signed * 2 >= single.length;
  if (signed > 0 && !anyDrCr) {
    let agree = 0;
    let differ = 0;
    read.forEach((x, i) => {
      const way = x.amount ? byBalance(i) : null;
      if (way) (way === "out") === x.amount!.out ? agree++ : differ++;
    });
    if (agree + differ >= 3) minusIsOut = agree >= differ;
  }

  // Each row's direction as the statement's own marks give it: its column, «DR»/«CR», its sign. Null when it carries none.
  const asRead = read.map((x): "out" | "in" | null => {
    if (cOut >= 0) return x.out != null ? "out" : x.inn != null ? "in" : null;
    if (!x.amount) return null;
    const a = x.amount;
    if (x.way) return x.way;
    if (anyDrCr) return a.dr ? "out" : a.cr ? "in" : anyDr ? "in" : "out";
    return signed > 0 ? (a.out === minusIsOut ? "out" : "in") : null;
  });

  // The proof. A statement that prints a balance after each row checks itself: the balance moves by exactly the
  // row's amount. The rows may run oldest first or newest first (the way that fits more rows is the statement's),
  // and the balance may be money he has (it falls when he pays) or money he owes on a card (it rises): which one,
  // the rows that say what they are tell («شراء» is money out, «راتب» money in), and failing those, the marks.
  const sumsOf = (x: Row): number[] => (NOT_A_ROW.test(x.words) ? [] : cOut >= 0 ? [x.out, x.inn] : [x.amount?.value ?? null]).filter((n): n is number => n != null && n > 0);
  // The account's details can come in as the table's first row, when no header parts them from it: a date, the
  // opening balance and the closing one, which read like a date, an amount and a balance. The rows themselves tell:
  // the next row's balance is that «amount» moved by its own (the opening balance), or it is that same «balance»
  // (the closing one, on a statement that runs newest first). Such a row is no payment; it is where the balance starts.
  if (read.length >= 4 && cOut < 0 && read[0].amount && read[0].balance != null && read[1].balance != null) {
    const [top, next] = [read[0], read[1]];
    const fitsFrom = (start: number): boolean => sumsOf(next).some((n) => Math.abs(Math.abs(next.balance! - start) - n) <= 0.011);
    const opening = top.amount!.value;
    if (!fitsFrom(top.balance!) && fitsFrom(opening)) (top.balance = opening), (top.amount = null);
    else if (Math.abs(next.balance! - top.balance!) <= 0.005) top.amount = null;
  }
  const sums = read.map(sumsOf);
  const stepsOf = (dir: 1 | -1) =>
    read.map((x, i) => {
      const before = read[i - dir];
      if (x.balance == null || before?.balance == null || sums[i].length === 0) return null;
      const moved = x.balance - before.balance;
      return { moved, sum: sums[i].find((n) => Math.abs(Math.abs(moved) - n) <= 0.011) ?? null };
    });
  const fits = (steps: ReturnType<typeof stepsOf>): number => steps.filter((s) => s?.sum != null).length;
  const [older, newer] = [stepsOf(1), stepsOf(-1)];
  const steps = fits(older) === fits(newer) ? (asc ? older : newer) : fits(older) > fits(newer) ? older : newer;
  const checked = steps.filter((s) => s != null).length;
  const ok = fits(steps);
  const sound = checked >= 3 && ok >= checked * 0.6;
  let owed = false;
  if (sound) {
    let has = 0;
    let owes = 0;
    steps.forEach((s, i) => {
      if (s?.sum == null) return;
      const words = read[i].words;
      const says = INCOME.test(words) ? 1 : BOUGHT.test(words) ? -1 : 0;
      if (says !== 0) Math.sign(s.moved) === says ? has++ : owes++;
    });
    if (has + owes < 3) {
      has = owes = 0;
      steps.forEach((s, i) => {
        if (s?.sum != null && asRead[i]) (s.moved < 0) === (asRead[i] === "out") ? has++ : owes++;
      });
    }
    owed = owes > has;
  }
  const byProof = steps.map((s): "out" | "in" | null => (s?.sum == null ? null : s.moved < 0 !== owed ? "out" : "in"));
  // Told whenever the statement prints a balance to check against, also when the reading does not fit it: that
  // is the reader's own doubt, and he is shown it.
  // A row after which the balance stands where it stood is no payment, whatever it says: a row the file printed
  // twice (the foot of one page and the head of the next), a hold that was never taken. It is counted with the
  // statement's own lines, and not against the proof.
  const still = (i: number): boolean => sound && steps[i] != null && steps[i]!.sum == null && Math.abs(steps[i]!.moved) <= 0.005;
  const idle = read.filter((_, i) => still(i)).length;
  if (checked >= 3) out.proof = { checked: checked - idle, ok, off: checked - ok - idle, fixed: sound ? read.filter((_, i) => byProof[i] != null && asRead[i] != null && byProof[i] !== asRead[i]).length : 0 };

  const feeSaid: boolean[] = [];
  read.forEach((x, i) => {
    // The balance, when it runs, is the last word on which way a row went; then the statement's marks; a row with
    // neither is taken as money out, unless its words name it as income.
    const way: "out" | "in" = (sound ? (byProof[i] ?? asRead[i]) : (asRead[i] ?? byBalance(i))) ?? "out";
    const proven = sound ? steps[i]?.sum : null;
    const amount = proven ?? (cOut >= 0 ? (way === "out" ? (x.out ?? x.inn) : (x.inn ?? x.out)) : (x.amount?.value ?? null));
    if (NOT_A_ROW.test(x.words) || still(i)) return void own++;
    if (amount == null) return void out.unread++;
    if (way === "in") return void out.ignored++;
    // Money in by its own name, and his own money moved (cash, a card's settlement). A row the bank itself calls a
    // purchase is one, whatever else its text holds («صراف آلي دولي» beside a purchase names the terminal, not cash).
    if (INCOME.test(x.words) || (OWN.test(x.words) && !BOUGHT.test(x.words))) return void out.ignored++;
    const mcc = MCC.exec(x.words)?.[1];
    // His own money, or the bank's charge for moving it: the fee on a transfer and its tax, cash taken on a card,
    // money loaded on a wallet (by the bank's own code for the merchant). Never a purchase. The same code is also a
    // finance company's, so a row that names an instalment stays: that is a payment of his, and one to follow.
    if ((BANK_FEE.test(x.words) && !BOUGHT.test(x.words)) || CASH_KIND.test(x.words) || (mccKind(mcc) === "own" && !LOAN_NAMES.test(x.words))) return void out.ignored++;
    const abroad = !RIYALS.test(x.cur) || ABROAD.test(x.words);
    feeSaid.push(FEE_WORD.test(x.words) && !BOUGHT.test(x.words));
    out.txs.push({ date: x.date, merchant: shopOf(x.text), amount, ...(MOVE.test(x.words) ? { move: true } : {}), ...(PERSON.test(x.words) ? { person: true } : {}), ...(ONLINE.test(x.words) ? { online: true } : {}), ...(abroad ? { abroad: true } : {}), ...(mcc ? { mcc } : {}), ...(x.card ? { card: x.card } : {}) });
  });
  if (own > 0) out.own = own;
  // A purchase's fee printed on its own row goes with its purchase (foldFees).
  const folded = foldFees(out.txs, feeSaid);
  if (folded.folded > 0) {
    out.txs = folded.txs;
    out.fees = folded.folded;
  }
  return out;
}

export const readStatement = (raw: string): StatementRead => readRows(textGrid(raw));

// ------------------------------------------------------------------ the months he asked for

const dayMs = 86_400_000;
const utc = (iso: string): number => Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10)));
const isoOf = (ms: number): string => new Date(ms).toISOString().slice(0, 10);

export interface StatementWindow {
  txs: StatementTx[];
  /** The first and the last day read, «2026-09-01». */
  from: string;
  to: string;
  /** What the sums are divided by to give a month's: the days read as months, never under one and never over `n`. */
  months: number;
}

/**
 * The statement's last `n` months, counted back from its newest row (the owner, 28 Nov 2026: «لآخر شهر أو شهرين أو 3
 * شهور، هو يختار»). A file that holds less than he asked for is read as far as it goes, and the month's average is
 * taken over the days it really covers.
 */
export function lastMonths(txs: StatementTx[], n: number): StatementWindow {
  if (txs.length === 0) return { txs: [], from: "", to: "", months: 1 };
  const to = txs.reduce((m, t) => (t.date > m ? t.date : m), txs[0].date);
  const end = new Date(utc(to));
  // The same day `n` months earlier (the 31st of a month with 30 days is its 30th); rows after it are in.
  const y = end.getUTCFullYear();
  const m = end.getUTCMonth() - n;
  const lastDay = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  const cut = isoOf(Date.UTC(y, m, Math.min(end.getUTCDate(), lastDay)));
  const kept = txs.filter((t) => t.date > cut);
  const from = kept.reduce((a, t) => (t.date < a ? t.date : a), to);
  const days = Math.round((utc(to) - utc(from)) / dayMs) + 1;
  return { txs: kept, from, to, months: Math.min(n, Math.max(1, days / 30.44)) };
}

// ------------------------------------------------------------------ what it says

export interface StatementSummary {
  /** The months the statement covers, «2026-11». */
  months: string[];
  /** Riyals a month on each kind, an average over those months, rounded to tens. */
  monthly: Record<DailyCat, number>;
  /** Purchases whose kind we could not tell; they are counted under «أخرى». */
  unknown: number;
  recurring: Recurring[];
}
/**
 * What he said a payment through a store is for (lib/statement-via.ts): one of the catalogue's companies, with its
 * plan when the amount is one plan's price, or a name he typed.
 */
export type What = { service: string; plan?: string } | { name: string };
/** What a repeating payment is: he confirms it, and may change it, before anything is added. */
export type RecurKind = "sub" | "bill" | "rent" | "loan";
export type RecurEvery = "month" | "quarter" | "half" | "year";
export interface Recurring {
  key: string;
  name: string;
  /** The company's name as people know it («Netflix»), when the second opinion gave one. */
  label?: string;
  /** What it takes each time, the middle of the amounts seen. */
  amount: number;
  /** How many times it was seen. */
  times: number;
  /** The day of the month it last fell on. */
  day: number;
  /**
   * The day it was last taken, «2026-11-16». The next payment is counted from it by how often it comes, so one paid
   * every year is next due a year on, not next month (30 Nov 2026).
   */
  last?: string;
  kind: RecurKind;
  every: RecurEvery;
  /**
   * We know the name: a company that sells a subscription or sends a bill, or the row says rent or instalment. When
   * false the row only looks like one (same amount, same day), and it is left unticked for him to judge.
   */
  sure: boolean;
  /** A transfer: its text may name a person, so it is never sent anywhere and never kept as a commitment's name. */
  person?: boolean;
  /** A bill whose amount changes from month to month: `amount` is the average of what it came to. */
  varies?: boolean;
  /** Paid by a transfer or through SADAD, not at a till or a site: no card returns anything on it. */
  move?: boolean;
  /**
   * A service charged by use: the same amount taken many times, online or from abroad. `amount` is what it came to
   * in a month (so `varies` is set), and `times` how often it was charged. Never ticked for him: he says what it is.
   */
  usage?: boolean;
  /**
   * Its payments are still among the kinds' sums: one statement could not show that it is a commitment (a service
   * charged by use, or a payment seen once that is his to judge). Whoever adds what repeats to those sums leaves
   * it out (lib/statement-pitch.ts), or it would be counted twice.
   */
  counted?: boolean;
  /**
   * A phone company's bill: the internet his line needs a month (null: without limit). The reader never sets it: the
   * sheet does, with what he picked or with what the saving started from (lib/statement-pitch.ts, `startNeed`), and
   * «التزاماتي» keeps it with the commitment so it shows the same saving.
   */
  needGb?: number | null;
  /**
   * The bank's own fee on each payment (a purchase made abroad), when the statement prints it on a row of its own:
   * riyals, with its tax. `amount` is what the company itself takes.
   */
  fee?: number;
  /** A payment through a store (Apple, Google Play): what he said it is for. The reader never sets it: the sheet does. */
  what?: What;
  /**
   * An instalment plan: how many payments are left, the next one counted, as he said it on the row (the sheet sets
   * it). «التزاماتي» keeps it with the commitment, counts one off with each payment, and ends it after the last.
   */
  left?: number;
}

/** A second opinion on a name we did not know (lib/statement-ai.ts), by the name's key. */
export interface Verdict {
  cat?: DailyCat;
  kind?: RecurKind | "none";
  label?: string;
}
export interface SummaryOptions {
  /** Divide the sums by this many months (lastMonths), instead of the calendar months the rows fall in. */
  months?: number;
  verdicts?: Record<string, Verdict>;
  /**
   * Leave out what one statement cannot show to repeat: a subscription or a bill seen once, and a service charged
   * by use. They are shown unless this is false (30 Nov 2026: a statement of one month, the commonest one, showed no
   * commitment at all).
   */
  once?: boolean;
}

/**
 * Names that sell a subscription or a membership (the catalogue's services, and the apps people here subscribe to),
 * and names that send a bill. A restaurant or a shop he visits every month is not in either, however regular.
 */
const SUB_NAMES = /(netflix|نتفل[يى]كس|shahid|شاهد|osn|disney|youtube|يوتيوب|spotify|anghami|أنغامي|انغامي|apple\.com|itunes|icloud|google\s?(one|storage|play)|playstation|xbox|prime|noon|نون|ninja|نينجا|careem|كريم|hungerstation|هنقرستيشن|jahez|جاهز|talabat|chatgpt|openai|microsoft|adobe|canva|linkedin|snapchat|telegram|\btod\b|jawwy|stc tv|thmanyah|ثمانية|crunchyroll|اشتراك|subscription|membership|عضوية)/i;
const BILL_NAMES = /(\bstc\b|mobily|موبايلي|zain|زين|virgin|salam|سلام|الكهرباء|كهرباء|electricity|\bsec\b|المياه|مياه|water|\bnwc\b|إنترنت|انترنت|internet|fiber|فايبر|تأمين|تامين|insurance|gym|fitness|نادي|لياقة|مفوتر)/i;
const RENT_NAMES = /(إيجار|ايجار|أجار|اجار|ejar|\brent)/i;
const LOAN_NAMES = /(قسط|أقساط|اقساط|تمويل|قرض|installment|instalment|financ|\bloan|murabaha|مرابحة|tamara|تمارا|tabby|تابي)/i;
/** Seen once, a name is taken for a subscription only when it sells nothing else: a shop that also has a membership is a purchase until it repeats. */
const ONLY_SUBS = /(netflix|نتفل[يى]كس|shahid|osn|disney|youtube|spotify|anghami|أنغامي|انغامي|apple\.com\/bill|itunes|icloud|google\s?(one|storage)|chatgpt|openai|adobe|canva|crunchyroll|\btod\b|jawwy|stc tv|اشتراك|subscription|membership|عضوية)/i;
const ONLY_BILLS = /(\bstc\b|mobily|موبايلي|\bzain\b|virgin mobile|lebara|saudi electricity|السعودية للكهرباء|national water|المياه الوطنية|fitness\s?time|وقت اللياقة)/i;

/**
 * Companies that take nothing but the instalments of a purchase split into a few payments («اشتر الآن وادفع
 * لاحقاً»): one payment says what it is, as one to a company that only sends bills does.
 */
const ONLY_LOANS = /(\btabby\b|تابي|\btamara\b|تمارا)/i;
/**
 * A payment of an instalment or a loan (a finance company, تابي، تمارا): money owed for something bought before, never
 * a purchase of the month. «لوحتي» and «المصروفات» left it in the month's spend when he had not ticked it as a
 * commitment, and the cards page did not (6 Dec 2026, the critic: 1,288 between the two).
 */
export const instalmentOf = (name: string): boolean => LOAN_NAMES.test(name);
/** The company a row's instalments are paid through, as people call it; null when it is none of these. */
export const splitPayOf = (name: string): string | null => (/(\btabby\b|تابي)/i.test(name) ? "تابي" : /(\btamara\b|تمارا)/i.test(name) ? "تمارا" : null);

const ruleKind = (name: string): RecurKind | null => (RENT_NAMES.test(name) ? "rent" : LOAN_NAMES.test(name) ? "loan" : SUB_NAMES.test(name) ? "sub" : BILL_NAMES.test(name) ? "bill" : null);
const isKind = (k: Verdict["kind"]): k is RecurKind => k === "sub" || k === "bill" || k === "rent" || k === "loan";

/** The steps between the months it was seen in: 1 monthly, 3 quarterly, 6 half-yearly, 12 yearly; null when uneven. */
function everyOf(months: string[]): RecurEvery | null {
  const at = [...new Set(months)].sort().map((m) => Number(m.slice(0, 4)) * 12 + Number(m.slice(5, 7)));
  const gaps = at.slice(1).map((v, i) => v - at[i]);
  if (gaps.length === 0) return null;
  const step = gaps[0];
  if (!gaps.every((g) => g === step)) return null;
  return step === 1 ? "month" : step === 3 ? "quarter" : step === 6 ? "half" : step === 12 ? "year" : null;
}

const middle = (xs: number[]): number => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];
/** Everyday spending: a shop of these kinds visited every month is spending, never a commitment. */
const EVERYDAY: DailyCat[] = ["groceries", "dining", "fuel", "shopping"];
const dayCount = (date: string): number => Math.round(Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1, Number(date.slice(8, 10))) / 86_400_000);

/**
 * The payments of one company as the lines he holds with it. A company that sends bills may take two a month from
 * him (a phone's line and the home's internet): each month's payments are taken by size, the largest with the
 * largest, so each line is followed on its own. One payment a month at most is one line.
 */
function lanesOf(list: StatementTx[]): StatementTx[][] {
  const byMonth = new Map<string, StatementTx[]>();
  for (const t of list) byMonth.set(t.date.slice(0, 7), [...(byMonth.get(t.date.slice(0, 7)) ?? []), t]);
  const most = Math.max(...[...byMonth.values()].map((m) => m.length));
  if (most <= 1) return [list];
  const lanes: StatementTx[][] = Array.from({ length: most }, () => []);
  for (const month of byMonth.values()) [...month].sort((a, b) => b.amount - a.amount).forEach((t, i) => lanes[i]!.push(t));
  return lanes;
}

/**
 * The payments to a company that splits purchases (تابي، تمارا), as the plans he is paying: one plan is one amount,
 * paid a few times. Told apart by size from month to month (lanesOf), two purchases of different months were read as
 * one line whose amount changes, which no instalment does, and neither was shown (30 Nov 2026).
 */
function plansOf(list: StatementTx[]): StatementTx[][] {
  const by = new Map<number, StatementTx[]>();
  for (const t of list) by.set(Math.round(t.amount * 100), [...(by.get(Math.round(t.amount * 100)) ?? []), t]);
  return [...by.values()];
}

/**
 * A service charged by use: the same name three times or more, each time for about the same amount (a twentieth
 * either way), bought online or from abroad, and not from a shop of everyday spending. One coffee three times at one
 * price is paid at a till, and is not this. Four charges in five must say online or abroad: such a service now and
 * then takes one in riyals, and the statement then prints that one as a purchase at home.
 */
const chargedByUse = (list: StatementTx[], cat: DailyCat | null): boolean => {
  if (list.length < 3 || list[0].move || list[0].person || (cat != null && EVERYDAY.includes(cat))) return false;
  const mid = middle(list.map((t) => t.amount));
  return list.every((t) => Math.abs(t.amount - mid) <= mid * 0.05) && list.filter((t) => t.abroad || t.online).length >= list.length * 0.8;
};

/**
 * A purchase's kind: what he answered and what the library knows of the shop; then the names a statement here
 * carries most (lib/statement-names.ts); then the second opinion; then the row's own word that it was online.
 */
const ownKind = (merchant: string, answered: Record<string, DailyCat>, stores: KnownStore[]): DailyCat | null => categoryOf(merchant, answered, stores) ?? nameCategory(merchant);
/**
 * What the row and our own names tell, with nobody asked. In order: what he answered for this shop before; the row's
 * own word that it was bought abroad (that is its kind, whatever the shop sells: «صرف برا السعودية»); the shops we
 * know by name; then the bank's own code for the merchant, when the statement prints one.
 */
const knownKind = (t: StatementTx, answered: Record<string, DailyCat>, stores: KnownStore[]): DailyCat | null => {
  const mine = answered[merchantKey(t.merchant)];
  if (mine) return mine;
  if (t.abroad) return "international";
  const byCode = mccKind(t.mcc);
  return ownKind(t.merchant, answered, stores) ?? (byCode && byCode !== "own" ? byCode : null);
};
export const catOf = (t: StatementTx, answered: Record<string, DailyCat>, stores: KnownStore[], verdicts: Record<string, Verdict>): DailyCat | null =>
  knownKind(t, answered, stores) ?? verdicts[merchantKey(t.merchant)]?.cat ?? (t.online ? "online" : null);

/**
 * What the statement says: what repeats, and a month's spending on each kind without it.
 *
 * A payment repeats when the same name appears twice or more at an even step (every month, every three, six or
 * twelve), once each time, on about the same day (five days either way) and for about the same amount (a twentieth
 * either way). Then its name decides: a company that sells a subscription or sends a bill is one; a row that says rent
 * or instalment is asked about under that name; a restaurant or a shop is dropped; any other name is shown unticked,
 * for him to judge. What repeats is a commitment, so it is left out of the kinds' sums.
 *
 * What one statement cannot show to repeat is shown too (30 Nov 2026: a statement of one month, the commonest one,
 * had shown no commitment at all):
 *  - a payment to a company that sells nothing but a subscription or only sends bills, seen once; two in a month to
 *    such a company are two lines, each its own row. A recent one is ticked for him, and is out of the sums like
 *    anything that repeats: the name itself settles what it is;
 *  - a name the second opinion took for a subscription or a bill, seen once;
 *  - a service charged by use: the same amount many times, online or from abroad, with what it came to in a month.
 * The last two are his to judge: they stay in the sums as the spending they may be, and are marked `counted`.
 */
export function summarize(txs: StatementTx[], answered: Record<string, DailyCat>, stores: KnownStore[], opts: SummaryOptions = {}): StatementSummary {
  const verdicts = opts.verdicts ?? {};
  const months = [...new Set(txs.map((t) => t.date.slice(0, 7)))].sort();
  const n = opts.months ?? Math.max(1, months.length);
  const byName = new Map<string, StatementTx[]>();
  for (const t of txs) {
    const key = merchantKey(t.merchant);
    if (key.length >= 3) byName.set(key, [...(byName.get(key) ?? []), t]);
  }
  const recurring: Recurring[] = [];
  // The rows of what repeats: out of the kinds' sums, ticked or not (the page says so over the sums).
  const repeats = new Set<StatementTx>();
  const latest = txs.reduce((m, t) => (t.date > m ? t.date : m), "");
  for (const [key, all] of byName) {
    const name = all[0].merchant;
    const said = verdicts[key];
    const move = all[0].move === true;
    const person = all[0].person === true;
    // A name that sells nothing but a subscription, or only sends bills: one payment says what it is.
    // (30 Nov 2026) And one that only takes a purchase's instalments: each payment of a month is a plan of its own.
    const pure: RecurKind | null = person ? null : ONLY_SUBS.test(name) ? "sub" : ONLY_BILLS.test(name) ? "bill" : ONLY_LOANS.test(name) ? "loan" : null;
    const lanes = pure === "loan" ? plansOf(all) : pure ? lanesOf(all) : [all];
    lanes.forEach((list, lane) => {
      const rowKey = lane === 0 ? key : `${key} #${lane + 1}`;
      if (list.length === 1) {
        // Once only: one statement cannot show that it repeats. Shown when the name itself says what it is, and
        // ticked for him when that payment is a recent one (within five weeks of the statement's last day); a name
        // the second opinion took for a subscription or a bill is shown for him to judge.
        const kind: RecurKind | null = opts.once === false || person ? null : (pure ?? (said?.kind === "sub" || said?.kind === "bill" ? said.kind : null));
        if (!kind) return;
        const sure = pure != null && dayCount(latest) - dayCount(list[0].date) <= 35;
        // An instalment seen once is known for what it is, and still his to judge (how many are left, or none): it is
        // never ticked for him, so it stays among the kinds' sums as the purchase's payment it is.
        const stays = !sure || pure === "loan";
        recurring.push({ key: rowKey, name, ...(said?.label ? { label: said.label } : {}), amount: list[0].amount, times: 1, day: Number(list[0].date.slice(8, 10)), last: list[0].date, kind, every: "month", sure, ...(move ? { move: true } : {}), ...(stays ? { counted: true } : {}), ...(list[0].fee ? { fee: list[0].fee } : {}) });
        // The one the name itself settles is a commitment like any that repeats: out of the kinds' sums. The ones
        // left for him to judge stay spending.
        if (!stays) repeats.add(list[0]);
        return;
      }
      const seen = list.map((t) => t.date.slice(0, 7));
      const last = [...list].sort((a, b) => b.date.localeCompare(a.date))[0];
      const cat = catOf(list[0], answered, stores, verdicts);
      if (new Set(seen).size !== list.length) {
        // More than once in a month: shopping at a place he likes, unless it is a service charged by use.
        if (opts.once !== false && said?.kind !== "none" && chargedByUse(list, cat)) {
          const total = list.reduce((sum, t) => sum + t.amount, 0);
          recurring.push({ key: rowKey, name: last.merchant, ...(said?.label ? { label: said.label } : {}), amount: Math.round(total / new Set(seen).size), times: list.length, day: Number(last.date.slice(8, 10)), last: last.date, kind: isKind(said?.kind) ? said.kind : "sub", every: "month", sure: false, varies: true, usage: true, counted: true });
        }
        return;
      }
      const every = everyOf(seen);
      if (!every) return;
      const mid = middle(list.map((t) => t.amount));
      const days = list.map((t) => Number(t.date.slice(8, 10)));
      const kind: RecurKind | null = ruleKind(name) ?? (isKind(said?.kind) ? said.kind : null);
      // The same amount each time, on about the same day. A bill is the one that may change from month to month
      // (electricity, water, a phone's line): it comes once a month from a company that sends bills, and what is
      // kept for it is the average of what it came to.
      const steady = list.every((t) => Math.abs(t.amount - mid) <= mid * 0.05);
      const bill = kind === "bill" && !person && (ONLY_BILLS.test(name) || BILL_NAMES.test(name) || said?.kind === "bill");
      if (steady ? Math.max(...days) - Math.min(...days) > 5 : !bill || Math.max(...days) - Math.min(...days) > 12) return;
      // A plain transfer with no word for what it is, and an everyday shop, are not commitments.
      if (!kind && (move || (cat && EVERYDAY.includes(cat)))) return;
      const amount = steady ? mid : Math.round(list.reduce((sum, t) => sum + t.amount, 0) / list.length);
      recurring.push({ key: rowKey, name: last.merchant, ...(said?.label && !person ? { label: said.label } : {}), amount, times: list.length, day: Number(last.date.slice(8, 10)), last: last.date, kind: kind ?? "sub", every, sure: kind != null, ...(person ? { person: true } : {}), ...(steady ? {} : { varies: true }), ...(move ? { move: true } : {}), ...(last.fee ? { fee: last.fee } : {}) });
      for (const t of list) repeats.add(t);
    });
  }
  const sums = Object.fromEntries(DAILY_CATS.map(({ key }) => [key, 0])) as Record<DailyCat, number>;
  let unknown = 0;
  for (const t of txs) {
    if (t.move || repeats.has(t)) continue;
    const cat = catOf(t, answered, stores, verdicts);
    if (!cat) unknown++;
    // The bank's fee on a purchase is money he paid for it.
    sums[cat ?? "other"] += t.amount + (t.fee ?? 0);
  }
  const monthly = Object.fromEntries(DAILY_CATS.map(({ key }) => [key, Math.round(sums[key] / n / 10) * 10])) as Record<DailyCat, number>;
  return { months, monthly, unknown, recurring: recurring.sort((a, b) => Number(b.sure) - Number(a.sure) || Number(b.times > 1) - Number(a.times > 1) || b.amount - a.amount).slice(0, 20) };
}

/**
 * The names worth a second opinion, and no other name leaves the device: shops whose kind our own rules and names
 * could not tell, and names that look like a commitment (once a month, for about the same amount, a company that
 * sends bills, or a service charged by use), for the name people know them by. A shop of everyday spending that he visits every month is asked
 * about by nobody. Never a transfer: its text may name a person. The largest spending first, so a cap leaves out the
 * least of it.
 */
export function namesToAsk(txs: StatementTx[], answered: Record<string, DailyCat>, stores: KnownStore[], max = 150): { key: string; name: string }[] {
  const by = new Map<string, { name: string; sum: number; list: StatementTx[]; kind: DailyCat | null; move: boolean }>();
  for (const t of txs) {
    if (t.person) continue;
    const key = merchantKey(t.merchant);
    if (key.length < 3) continue;
    const row = by.get(key) ?? { name: t.merchant, sum: 0, list: [], kind: knownKind(t, answered, stores), move: t.move === true };
    row.sum += t.amount;
    row.list.push(t);
    by.set(key, row);
  }
  const repeats = (r: { name: string; list: StatementTx[]; kind: DailyCat | null }): boolean => {
    const months = r.list.map((t) => t.date.slice(0, 7));
    if (r.list.length < 2 || new Set(months).size !== r.list.length) return false;
    if (r.kind != null && EVERYDAY.includes(r.kind) && ruleKind(r.name) == null) return false;
    const mid = middle(r.list.map((t) => t.amount));
    return r.list.every((t) => Math.abs(t.amount - mid) <= mid * 0.05) || BILL_NAMES.test(r.name);
  };
  return [...by.entries()]
    // A bill paid through SADAD is never spending on a kind, so its kind is not asked; who sends it may be.
    .filter(([, r]) => (!r.move && r.kind == null) || repeats(r) || ONLY_SUBS.test(r.name) || ONLY_BILLS.test(r.name) || chargedByUse(r.list, r.kind))
    .sort((a, b) => b[1].sum - a[1].sum)
    .slice(0, max)
    .map(([key, r]) => ({ key, name: r.name }));
}
