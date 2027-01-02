// Input has already gone through clean() in email-subscriptions. In particular,
// the digits are ASCII and Arabic hamzas and taa marbuta have been normalized.
const months = [
  ["january", "jan", "يناير", "كانون الثاني"], ["february", "feb", "فبراير", "شباط"],
  ["march", "mar", "مارس", "اذار"], ["april", "apr", "ابريل", "نيسان"],
  ["may", "مايو", "ايار"], ["june", "jun", "يونيو", "حزيران"],
  ["july", "jul", "يوليو", "تموز"], ["august", "aug", "اغسطس", "اب"],
  ["september", "sept", "sep", "سبتمبر", "ايلول"], ["october", "oct", "اكتوبر", "تشرين الاول"],
  ["november", "nov", "نوفمبر", "تشرين الثاني"], ["december", "dec", "ديسمبر", "كانون الاول"],
];
const month = "(" + months.flat().join("|") + ")";
const day = "(\\d{1,2})(?:st|nd|rd|th)?";
const year = "(20\\d{2})(?![\\d./-]\\d|\\d)";
const named = "(?:" + day + "(?: of |[ -])" + month + "\\.?|" + month + "\\.?[ -]" + day + ")";
const withYear = "(?:[,،]?\\s+|-)" + year;
const namedDate = new RegExp("^" + named + withYear);

function iso(y: number, m: number, d: number) {
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCDate() === d ? date.toISOString().slice(0, 10) : null;
}

function readDate(value: string) {
  const international = /^(20\d{2})\s*([./-])\s*(\d{1,2})\s*\2\s*(\d{1,2})(?!\d|[./-]\d)/.exec(value);
  if (international) return iso(+international[1]!, +international[3]!, +international[4]!);
  const local = /^(\d{1,2})\s*([./-])\s*(\d{1,2})\s*\2\s*(20\d{2})(?!\d|[./-]\d)/.exec(value);
  if (local) {
    const a = +local[1]!, b = +local[3]!;
    // Both Saudi and US formats occur on a single account.
    if (a <= 12 && b <= 12 && a !== b) return null;
    return iso(+local[4]!, Math.min(a, b), Math.max(a, b));
  }
  const named = namedDate.exec(value);
  if (!named) return null;
  const monthIndex = months.findIndex(names => names.includes((named[2] ?? named[3])!));
  return iso(+named[5]!, monthIndex + 1, +(named[1] ?? named[4])!);
}

const label = /\b(?:(?:next|upcoming) (?:(?:scheduled|recurring|automatic) )?(?:renewal|billing|bill|charge|payment|invoice)|(?:will|you'll) be (?:automatically )?(?:charged|billed|debited|renewed)|(?:we will|we'll) (?:charge|bill) you|(?:auto[ -]?)?renews?|(?:auto[ -]?)?renewal (?:date|on))\b|(?<![ء-ي])(?:تاريخ (?:تجديد|التجديد|الاستحقاق|الدفعه?|الفوتره|الخصم)|(?:الدفعه|الفاتوره|الفوتره|الخصم|التجديد) (?:التاليه?|القادمه?)|س?يتجدد|سيتم (?:تجديد|خصم)|موعد (?:تجديد|التجديد|الدفعه|الخصم))(?![ء-ي])/g;

// Consume only connectors that belong to the billing label. Searching an
// arbitrary window could pick up a previous charge or a card expiry instead.
const connector = /^(?:date|is|will be|scheduled|due|taken|processed|charged|automatically|monthly|annually|yearly|on|for|at|of|the|(?:per |\/)(?:month|year)|chat ?gpt (?:plus|pro|go)|claude (?:pro|max)|من بطاقتك|الاشتراك|اشتراكك?|باقتك|تلقائيا|التاليه?|القادمه?|التلقائي|سيكون|ستكون|هو|هي|في|يوم|بتاريخ|الموافق|مبلغ)(?=$|[\s:–—-])/;
const amount = /^(?:(?:sar|usd|aed|eur|gbp|us\$|[$€£⃁]|ر\.?\s?س\.?)\s*\d+(?:[.,]\d+)?(?: (?:sar|usd|aed|eur|gbp))?|\d+(?:[.,]\d+)?\s*(?:sar|usd|aed|eur|gbp|ريال(?:ا)?(?: سعودي)?|دولار(?: امريكي)?|ر\.?\s?س\.?|[$€£⃁]))(?=[\s/])/;
const weekday = /^(?:mon(?:day)?|tue(?:sday)?|wed(?:nesday)?|thu(?:rsday)?|fri(?:day)?|sat(?:urday)?|sun(?:day)?|السبت|الاحد|الاثنين|الثلاثاء|الاربعاء|الخميس|الجمعه)\.?[,،]?\s+/;

// Arabic notices sometimes put the product between "your subscription to"
// and "on [date]". Require both anchors, without crossing punctuation or a
// separate transaction, even if HTML extraction removed the line break.
const namedPlan = /^ (?:اشتراكك?|باقتك) (?:تلقائيا )?(?:في|على|لدى) ((?:[a-zء-ي0-9][a-zء-ي0-9+-]{0,23} ){1,6}?)(?:بتاريخ|يوم|هو|في(?=[: ]+\d))(?=[:\s])/;
const otherEvent = /\b(?:paid|charged?|invoice|payment|receipt|expires?|cancelled|canceled)\b|(?:^| )و?(?:تم|سيتم|دفع|خصم|شراء|سداد|الغاء|اخر|ينتهي|انتهى|تنتهي|صدرت|اصدرت|(?:ال)?(?:دفعه?|فاتوره|خصم|سداد|بطاقه|شراء|ايصال|عمليه)) /;

function afterLabel(tail: string, words: RegExp) {
  for (let count = 0; count < 10; count++) {
    tail = tail.replace(/^[\s:–—-]+/, "");
    const part = words.exec(tail) ?? amount.exec(tail) ?? weekday.exec(tail);
    if (!part) break;
    tail = tail.slice(part[0].length);
  }
  // A coverage range after an amount identifies neither a charge date nor
  // a single upcoming payment.
  return startsWithPeriod.test(tail) ? null : readDate(tail);
}

export function renewalDate(text: string): string | null {
  let found: string | null = null;
  const value = text.replace(/[’‘]/g, "'");
  for (const match of value.matchAll(label)) {
    const preceding = value.slice(Math.max(0, match.index - 64), match.index);
    if (/\b(?:previous|last|prior|original|old|not|never|won't|doesn't|don't|cannot|didn't|failed to|unable to|how to|if you|unless you) (?:automatically )?$|(?:لن|لم|لا|تعذر) (?:يتم )?$/.test(preceding)) continue;
    const start = match.index + match[0].length;
    let tail = value.slice(start, start + 120);
    // A bare payment or debit date in a receipt can refer to the last
    // transaction. Require a forward-looking qualifier on those labels.
    if (/^تاريخ (?:الدفعه?|الخصم)$/.test(match[0]) && !/^\s+(?:التاليه?|القادمه?)/.test(tail)) continue;
    if (/يتجدد|تجديد/.test(match[0])) {
      const plan = namedPlan.exec(tail);
      if (plan && !otherEvent.test(plan[1]!)) tail = tail.slice(plan[0].length);
    }
    // Keep explicit past deadlines to identify lapsed subscriptions. Two
    // contradictory dates in the same email are unsafe to add to a calendar.
    const date = afterLabel(tail, connector);
    if (date && found && date !== found) return null;
    if (date) found = date;
  }
  return found;
}

// Stripe's "date paid" and "paid on" describe a transaction. A generic
// payment date is also used on unpaid invoices and needs settlement evidence.
const paymentLabel = /\b(?:date paid|date of payment|payment date|payment (?:was |has been )?(?:received|processed|confirmed|successful|completed)|paid|charged|debited|collected)\b|(?<![ء-ي])(?:تاريخ (?:الدفع|السداد|الخصم)|تم (?:دفع|خصم|سداد|تحصيل|الدفع|السداد))(?![ء-ي])/g;
const paymentWords = /^(?:on|at|was|of|successfully|مبلغ|بنجاح|في|يوم|بتاريخ|الموافق|الفعلي)(?=$|[\s:–—-])/;
const settled = /\b(?:amount paid|total paid|payment (?:was |has been )?(?:received|successful|confirmed|completed)|paid in full|were charged)\b|(?<![ء-ي])تم (?:دفع|خصم|سداد|تحصيل|الدفع|السداد)(?![ء-ي])/;

export function paymentDate(text: string): string | null {
  const value = text.replace(/[’‘]/g, "'");
  let found: string | null = null;
  const hasPayment = settled.test(value);
  for (const match of value.matchAll(paymentLabel)) {
    const left = value.slice(Math.max(0, match.index - 75), match.index).split(/[.!?؟;؛]/).pop()!;
    if (/\b(?:previous|last|next|upcoming|if|will|not|no|never|unless|would|could|should|must|won't|hasn't|wasn't|to be|be|may|future|scheduled)\b[^,]*$|(?:^| )(?:لن|لا|لم|اذا|قد|سوف|تعذر|سيتم) [^،]*$/.test(left)) continue;
    let tail = value.slice(match.index + match[0].length, match.index + match[0].length + 90);
    // Flattened Stripe tables can list all three labels before any values.
    // Require the first cell to be money so a card expiry cannot slide over.
    if (match[0] === "date paid" && /amount paid $/.test(left) && tail.startsWith(" payment method ")) {
      tail = tail.slice(" payment method ".length);
      if (!amount.test(tail)) continue;
    }
    if (/^(?:date of payment|payment date|تاريخ )/.test(match[0]) && !hasPayment && !/^ الفعلي/.test(tail)) continue;
    const date = afterLabel(tail, paymentWords);
    if (date && found && date !== found) return null;
    if (date) found = date;
  }
  return found;
}

// Service coverage is separate from both a payment date and a promised
// renewal. Stripe may omit the first year, e.g. Dec 29 – Jan 29, 2027.
const numeric = "(?:20\\d{2}[./-]\\d{1,2}[./-]\\d{1,2}|\\d{1,2}[./-]\\d{1,2}[./-]20\\d{2})";
const range = new RegExp(
  "(?<![a-zء-ي\\d])(?<start>" + numeric + "|" + named + "(?:" + withYear + ")?)" +
  "(?:\\s*[-−–—]\\s*| (?:to|through|الى|الي|حتى|حتي) )" +
  "(?<end>" + numeric + "|" + named + withYear + ")(?!\\d)", "g",
);
const startsWithPeriod = new RegExp("^" + range.source);
const plan = /\b(?:(?:billing|service|coverage|subscription|membership|plan) (?:period|cycle|dates)|subscription|membership|chat ?gpt (?:plus|pro|go)|claude (?:pro|max))\b|فتره (?:الاشتراك|الخدمه|الفوتره)|دوره الفوتره|اشتراكك?/;
const nonBilling = /\b(?:trial|travel|stay|promo(?:tion)?|offer|discount|coupon|valid|sale|usage report|statement period)\b|عرض|تجربه|تجربتك|تخفيض|صالح ل/;

export function servicePeriod(text: string): { start: string; end: string } | null {
  let found: { start: string; end: string } | null = null;
  for (const match of text.matchAll(range)) {
    const before = text.slice(Math.max(0, match.index - 100), match.index);
    const after = text.slice(match.index + match[0].length, match.index + match[0].length + 45);
    if (nonBilling.test(before) || (!plan.test(before) && !plan.test(after))) continue;
    const end = readDate(match.groups!.end!);
    if (!end) continue;
    const first = match.groups!.start!;
    let start = readDate(first);
    if (!start && !/\d{4}/.test(first)) {
      const endYear = +end.slice(0, 4);
      // Use a leap year to read the month of a possible Feb 29 start.
      const reference = readDate(first + " 2000");
      if (!reference) continue;
      const crossedYear = reference.slice(5, 7) > end.slice(5, 7);
      start = readDate(first + " " + (crossedYear ? endYear - 1 : endYear));
    }
    if (!start || start >= end || Date.parse(end) - Date.parse(start) > 366 * 86400000) continue;
    if (found && (found.start !== start || found.end !== end)) return null;
    found = { start, end };
  }
  return found;
}
