import { merchantKey } from "./daily";

/**
 * «صرفي اليومي», pasting a bank's message (26 Nov 2026, the owner's brief). He pastes one message or several, and this
 * file reads from each: the amount, the store, the date and time, and the last four digits of the card. It runs in his
 * browser: the text is read here, shown back to him to confirm, and never kept or sent anywhere.
 *
 * Banks word their messages differently, in Arabic or English, and no real samples were at hand when this was written
 * (the brief's own example is the only fixed point), so the reading goes by what such messages share: a labelled
 * amount or an amount beside a currency, a store after «لدى» / «من:» / «at», digits after stars, and a date. Whatever
 * it cannot read comes back empty for him to fill; a message is never refused.
 *
 * Never read as a purchase: one-time codes, salary and other deposits, transfers, and balance notices. A balance
 * inside a purchase message is cut out before anything is read, so it can never be taken for the amount or kept.
 */

export interface SmsRead {
  /** A refund: the page records it as a negative amount. */
  refund: boolean;
  /** Riyals, above zero; null when the message has none we could read, or the purchase was in another currency. */
  amount: number | null;
  /** A purchase in another currency with no riyal figure in the message: he types what it cost him in riyals. */
  foreign: { amount: number; currency: string } | null;
  merchant: string;
  /** Riyadh's date and time, «2026-11-26T13:05»: the message's own, or now when it has none. */
  at: string;
  /** The message carried its own date. */
  dated: boolean;
  last4: string | null;
  /** The same message read twice gives the same key. */
  key: string;
}

export interface SmsResult {
  reads: SmsRead[];
  /** Messages left out on purpose: codes, deposits, transfers, balances. */
  ignored: number;
  /** Pieces of text that were not a message we know and had no amount. */
  unread: number;
}

const DIGITS = "٠١٢٣٤٥٦٧٨٩";
const EXT = "۰۱۲۳۴۵۶۷۸۹";

/** Latin digits and separators, and none of the direction marks phones put around numbers. */
export function plainText(raw: string): string {
  return raw
    .replace(/[‎‏‪-‮⁦-⁩]/g, "")
    .replace(/[٠-٩]/g, (d) => String(DIGITS.indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String(EXT.indexOf(d)))
    .replace(/٫/g, ".")
    .replace(/٬/g, ",")
    .replace(/ /g, " ");
}

const OTP = /(رمز التحقق|رمز التفعيل|رمز الدخول|الرمز السري|رمز مؤقت|كلمة المرور لمرة|كلمه المرور لمره|لا تشارك|\bOTP\b|verification code|one[- ]time|do not share|passcode)/i;
const REFUND = /(استرجاع|مرتجع|مسترجع|عكس عملي|عملية معكوسة|استرداد (?:مبلغ|عملي|مشتري)|refund|reversal|reversed)/i;
const DEPOSIT = /(راتب|رواتب|salary|payroll|إيداع|ايداع|deposit)/i;
const TRANSFER = /(حوالة|حواله|تحويل|transfer|سداد بطاقة|تسديد بطاقة)/i;
const PURCHASE = /(شراء|مشتريات|نقاط البيع|purchase|\bPOS\b|e-?commerce|apple pay|mada pay|مدى)/i;
const BALANCE_WORD = /(الرصيد|رصيدك|رصيد|balance|\bavl\b|\bbal\b)/i;

const CUR = "(?:SAR|SR|ر\\.?\\s?س\\.?|ريال(?:\\s?سعودي)?|﷼|USD|EUR|GBP|AED|KWD|BHD|QAR|OMR|EGP|TRY|JOD|دولار|يورو|درهم|دينار|جنيه)";
const NUM = "(\\d{1,3}(?:,\\d{3})+(?:\\.\\d{1,2})?|\\d+(?:\\.\\d{1,2})?)";
const BALANCE = new RegExp(`(?:الرصيد(?:\\s+(?:المتاح|المتوفر|الحالي))?|رصيدك|رصيد|available\\s+balance|avl\\.?\\s*bal\\.?|balance|bal\\.?)\\s*[:：]?\\s*${CUR}?\\s*${NUM}\\s*${CUR}?`, "gi");
const LABELLED = new RegExp(`(?:المبلغ|بمبلغ|مبلغ|بقيمة|القيمة|قيمة|amount|amt)\\.?\\s*[:：]?\\s*(${CUR})?\\s*${NUM}\\s*(${CUR})?`, "i");
const CUR_FIRST = new RegExp(`(${CUR})\\s*${NUM}`, "gi");
const CUR_LAST = new RegExp(`${NUM}\\s*(${CUR})`, "gi");

const FOREIGN: [RegExp, string][] = [
  [/USD|دولار/i, "USD"],
  [/EUR|يورو/i, "EUR"],
  [/GBP|جنيه/i, "GBP"],
  [/AED|درهم/i, "AED"],
  [/KWD|BHD|JOD|دينار/i, "دينار"],
  [/QAR/i, "QAR"],
  [/OMR/i, "OMR"],
  [/EGP/i, "EGP"],
  [/TRY/i, "TRY"],
];
const currencyOf = (word: string | undefined): string => (word ? (FOREIGN.find(([re]) => re.test(word))?.[1] ?? "SAR") : "SAR");
const toNumber = (s: string): number => Number(s.replace(/,/g, ""));

interface Money {
  amount: number;
  currency: string;
}

function readMoney(text: string): Money | null {
  const found: Money[] = [];
  const lab = LABELLED.exec(text);
  if (lab) found.push({ amount: toNumber(lab[2]!), currency: currencyOf(lab[1] ?? lab[3]) });
  for (const m of text.matchAll(CUR_FIRST)) found.push({ amount: toNumber(m[2]!), currency: currencyOf(m[1]) });
  for (const m of text.matchAll(CUR_LAST)) found.push({ amount: toNumber(m[1]!), currency: currencyOf(m[2]) });
  const real = found.filter((f) => Number.isFinite(f.amount) && f.amount > 0 && f.amount <= 1_000_000);
  // A riyal figure wins over a foreign one: some banks give both for a purchase abroad.
  return real.find((f) => f.currency === "SAR") ?? real[0] ?? null;
}

const STORE = /(?<![\p{L}])(?:لدى|لدي|عند|اسم المتجر|المتجر|التاجر|merchant|at|from)(?![\p{L}])\s*[:：]?\s*([^\n،,؛;]+)/iu;
const STORE_FROM = /(?<![\p{L}])من\s*[:：]\s*([^\n،,؛;]+)/u;
// Where a store's name ends when the message runs on without a comma: «… في: 2026-11-26», «… on 24-11-2026», «… بطاقة **4521».
const STORE_END =
  /\s+(?:(?:في|on)\s*[:：]|(?:في|on)\s+\d|(?:بتاريخ|التاريخ|بمبلغ|مبلغ|الرصيد|بطاقة|بطاقه|date|amount|card|balance|using|with|via)(?![\p{L}])).*$|\s+\d{1,4}[-/.]\d{1,2}[-/.]\d{1,4}.*$|\s+\d{1,2}:\d{2}.*$|\s+[-–|]\s+.*$/iu;

function readStore(text: string): string {
  const m = STORE.exec(text) ?? STORE_FROM.exec(text);
  if (!m) return "";
  const name = m[1]!
    .replace(STORE_END, "")
    .replace(/^["'«»\s:：.]+|["'«»\s:：.]+$/g, "")
    .replace(/\s+/g, " ");
  // «من حساب …» / «من بطاقة …» are not a store.
  if (/^(حساب|بطاقة|بطاقه|account|card)\b/iu.test(name)) return "";
  return name.slice(0, 40);
}

const LAST4 = /(?:[*xX#•]{1,}|\.{3,})\s?(\d{4})(?!\d)/;
const LAST4_WORD = /(?:بطاقة|بطاقه|البطاقة|card|ending(?:\s+with)?|تنتهي\s+بـ?)\D{0,12}?(\d{4})(?!\d)/i;
const readLast4 = (text: string): string | null => LAST4.exec(text)?.[1] ?? LAST4_WORD.exec(text)?.[1] ?? null;

const pad = (n: number): string => String(n).padStart(2, "0");
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const validDay = (y: number, m: number, d: number): boolean => y >= 2000 && y <= 2100 && m >= 1 && m <= 12 && d >= 1 && d <= new Date(Date.UTC(y, m, 0)).getUTCDate();
const dayNo = (y: number, m: number, d: number): number => Date.UTC(y, m - 1, d) / 86_400_000;

/** The message's date, or null. Two-digit years can be day-first or year-first: the reading nearest today wins. */
function readDate(text: string, today: string): string | null {
  const [ty, tm, td] = today.split("-").map(Number) as [number, number, number];
  const now = dayNo(ty, tm, td);
  const pick = (options: [number, number, number][]): string | null => {
    const ok = options.filter(([y, m, d]) => validDay(y, m, d) && dayNo(y, m, d) <= now + 1).sort((a, b) => Math.abs(now - dayNo(...a)) - Math.abs(now - dayNo(...b)));
    return ok[0] ? `${ok[0][0]}-${pad(ok[0][1])}-${pad(ok[0][2])}` : null;
  };
  const iso = /(?<!\d)(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?!\d)/.exec(text);
  if (iso) return pick([[+iso[1]!, +iso[2]!, +iso[3]!]]);
  const dmy = /(?<!\d)(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})(?!\d)/.exec(text);
  if (dmy) return pick([[+dmy[3]!, +dmy[2]!, +dmy[1]!]]);
  const short = /(?<!\d)(\d{1,2})[-/.](\d{1,2})[-/.](\d{2})(?!\d)/.exec(text);
  if (short) return pick([[2000 + +short[3]!, +short[2]!, +short[1]!], [2000 + +short[1]!, +short[2]!, +short[3]!]]);
  const named = /(?<!\d)(\d{1,2})[\s-]*(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[\s,-]*(\d{4}|\d{2})(?!\d)/i.exec(text);
  if (named) return pick([[named[3]!.length === 2 ? 2000 + +named[3]! : +named[3]!, MONTHS.indexOf(named[2]!.toLowerCase()) + 1, +named[1]!]]);
  return null;
}

function readTime(text: string): string | null {
  const m = /(?<![\d:])(\d{1,2}):(\d{2})(?::\d{2})?\s*(am|pm|ص|م)?(?![\d:])/i.exec(text);
  if (!m) return null;
  let h = +m[1]!;
  const min = +m[2]!;
  const half = m[3]?.toLowerCase();
  if (half === "pm" || half === "م") h = h < 12 ? h + 12 : h;
  if (half === "am" || half === "ص") h = h === 12 ? 0 : h;
  return h <= 23 && min <= 59 ? `${pad(h)}:${pad(min)}` : null;
}

const START = /^(شراء|عملية|عمليه|مشتريات|استرجاع|استرداد|مرتجع|عكس|purchase|pos\b|online|refund|reversal|رمز|otp\b|إيداع|ايداع|حوالة|حواله|تحويل|راتب|salary|deposit|transfer|dear\b|عزيزي|تم\s)/i;
const hasMoney = (s: string): boolean => new RegExp(`${CUR}\\s*\\d|\\d\\s*${CUR}|(?:مبلغ|amount|amt)`, "i").test(s);

/** One pasted text as its messages: a blank line ends a message, and so does a line that opens a new one. */
export function splitMessages(raw: string): string[] {
  const out: string[] = [];
  let cur: string[] = [];
  const flush = () => {
    const s = cur.join("\n").trim();
    if (s) out.push(s);
    cur = [];
  };
  for (const line of plainText(raw).split(/\r?\n/)) {
    const t = line.trim();
    if (!t) {
      flush();
      continue;
    }
    const whole = cur.join("\n");
    if (cur.length > 0 && START.test(t) && (hasMoney(whole) || OTP.test(whole))) flush();
    cur.push(t);
  }
  flush();
  return out;
}

/** Reads what he pasted. `now` is Riyadh's date and time, «2026-11-26T13:05». */
export function readBankSms(raw: string, now: string): SmsResult {
  const result: SmsResult = { reads: [], ignored: 0, unread: 0 };
  const seen = new Set<string>();
  for (const message of splitMessages(raw)) {
    if (OTP.test(message)) {
      result.ignored += 1;
      continue;
    }
    const refund = REFUND.test(message);
    if (!refund && (DEPOSIT.test(message) || TRANSFER.test(message))) {
      result.ignored += 1;
      continue;
    }
    const hadBalance = BALANCE_WORD.test(message);
    const text = message.replace(BALANCE, " ");
    const money = readMoney(text);
    const known = refund || PURCHASE.test(text);
    if (!money && !known) {
      // A balance notice has nothing left once its balance is cut out.
      if (hadBalance) result.ignored += 1;
      else result.unread += 1;
      continue;
    }
    const merchant = readStore(text);
    const last4 = readLast4(text);
    const date = readDate(text, now.slice(0, 10));
    const time = readTime(text);
    const at = date ? `${date}T${time ?? "12:00"}` : now;
    const inRiyals = money && money.currency === "SAR";
    const key = [refund ? "r" : "p", money ? `${money.amount}${money.currency}` : "", merchantKey(merchant), last4 ?? "", date ? at : `on:${now.slice(0, 10)}`].join("|");
    if (seen.has(key)) continue;
    seen.add(key);
    result.reads.push({
      refund,
      amount: inRiyals ? money.amount : null,
      foreign: money && !inRiyals ? money : null,
      merchant,
      at,
      dated: date != null,
      last4,
      key,
    });
  }
  return result;
}
