import { aiBilling } from "./email-ai-billing";
import { paymentDate, renewalDate, servicePeriod } from "./email-renewal-date";
import { activationConfirmed, automaticRenewalConfirmed, billingEvents } from "./email-events";
import { SERVICES } from "./subs-catalog";

export type EmailMessage = { account: string; id: string; from: string; subject: string; text: string; receiptText?: string; date?: string; receivedAt?: number };
export type Cycle = "monthly" | "yearly" | "weekly" | "quarterly" | "halfyearly" | "four";
type Forecast = {
  from: string;
  source: "period" | "payment" | "delivery" | "activation" | "renewal";
  asOf: string;
};
export type EmailSuggestion = {
  // Only an explicitly scheduled date belongs in next. Keep inference separate.
  forecast?: Forecast;
  partialCharge?: boolean;
  conflictingDates?: boolean;
  cycleSource?: "period" | "plan" | "history" | "estimate";
  renewalPrice?: { amount: number; currency: string };
  id: string;
  name: string;
  serviceId: string | null;
  amount: number | null;
  currency: string | null;
  cycle: Cycle | null;
  next: string | null;
  status: "active" | "trial" | "review" | "cancelled" | "uncertain";
  basis: "renewal" | "recurring" | "charge" | "scheduled" | "automatic" | "activation" | "merchant" | "invoice" | "notice" | null;
  accounts: string[];
  count: number;
  lastDate: string | null;
  // Delivery date of a payment confirmation, never a guessed banking date.
  paymentNoticeDate: string | null;
};

function clean(s: string) {
  return s.normalize("NFKC").toLowerCase()
    .replace(/[٠-٩۰-۹]/g, digit => String(digit.charCodeAt(0) & 15))
    .replace(/٫/g, ".").replace(/٬/g, ",")
    .replace(/[\u061c\u0640\u064b-\u065f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, "")
    .replace(/[إأآ]/g, "ا").replace(/ة/g, "ه").replace(/ی/g, "ي")
    .replace(/https?:\/\/\S+|(?<![\w.+-])[\w.+-]+@[\w.-]+/g, " ").replace(/\s+/g, " ").trim();
}

// Use the same service identities as the plan catalogue. No email prices are taken from it.
const aliases: Record<string, RegExp> = {
  netflix: /\bnetflix\b|نتفلي?كس/,
  shahid: /\bshahid\b|شاهد (?:vip|في اي بي)|(?:اشتراكك?|خدمه|باقه) (?:(?:في|على) )?شاهد/,
  osn: /\bosn(?:plus)?\b|او اس ان/,
  disney: /\bdisney(?:plus)?\b|ديزني/,
  youtube: /\byoutube(?:premium)?\b|يوتيوب/,
  thmanyah: /\bthmanyah\b|ثمانيه/,
  crunchyroll: /\bcrunchyroll\b|كرانشي رول/,
  spotify: /\bspotify\b|سبوتيفاي/,
  "apple-music": /\bapple music\b|ابل ميوزك/,
  anghami: /\banghami\b|انغامي/,
  icloud: /\bicloud\b|اي ?كلاود/,
  "google-one": /\bgoogle (?:one|storage)\b|[قج]و[قج]ل ون/,
  "ps-plus": /(?:\bplaystation|\bps) (?:plus|\+)|بلايستيشن بلس/,
  xbox: /\bxbox(?: game pass)?\b|اكس بوكس/,
  "amazon-prime": /\b(?:amazon prime|prime video|amzn prime)\b|امازون برايم/,
  "noon-one": /\bnoon one\b|نون ون/,
  "microsoft-365": /\b(?:microsoft|office) ?365\b|مايكروسوفت 365/,
  adobe: /\badobe\b|ادوبي/,
  canva: /\bcanva\b|كانفا/,
  chatgpt: /\bchat ?gpt\b|شات جي بي تي/,
};
const catalogue = SERVICES.map(s => ({ name: s.nameAr.replace(/[\u200e\u200f]/g, ""), id: s.id, pattern: aliases[s.id] }));
const other: [RegExp, string][] = [
  [/\bapple tv\+?|ابل تي في/, "Apple TV+"],
  [/\bapple one\b/, "Apple One"],
  [/\bclaude\b|anthropic/, "Claude"],
  [/\bsnapchat(?:\+| plus\b)|سناب ?شات بلس/, "Snapchat+"],
  [/\blinkedin premium\b|لينكد ?ان بريميوم/, "LinkedIn Premium"],
  [/\b(?:super duolingo|duolingo(?: plus| max)?)\b|دولينجو/, "Duolingo"],
  [/\bgoogle ai (?:pro|ultra)\b/, "Google AI"],
  [/\bgithub copilot\b/, "GitHub Copilot"],
  [/\bperplexity (?:pro|max)\b/, "Perplexity"],
  [/\bnotion (?:plus|business|ai)\b/, "Notion"],
  [/\bzoom (?:workplace|pro|one)\b/, "Zoom"],
  [/\bcursor pro\b/, "Cursor"],
  [/\bfigma (?:professional|organization)\b/, "Figma"],
  [/\bdropbox\b|دروب ?بوكس/, "Dropbox"],
  [/\bstarz ?play\b|ستارز ?بلاي/, "STARZPLAY"],
  [/\b(?:x premium|twitter blue)\b|تويتر بلو/, "X Premium"],
  [/\bmobily\b|موبايلي/, "موبايلي"],
  [/\bstc\b|اس تي سي/, "stc"],
  [/\bzain\b|زين السعوديه/, "زين"],
  [/\bjahez prime\b|جاهز برايم/, "جاهز برايم"],
  [/\buber one\b/, "Uber One"],
];

function service(from: string, subject: string, body: string) {
  // Resolve the product before the sender. Apple and Google send receipts for many products.
  const domain = from.toLowerCase().match(/@([a-z0-9.-]+\.[a-z]{2,})\b/)?.[1] ?? "";
  const host = domain.replace(/\.(?:(?:com|org|net|co)\.)?[a-z]+$/, "");
  const label = host.split(".").pop() ?? "";
  const store = /(?:^|\.)(?:apple|itunes|google)\.com$/.test(domain);
  for (const source of [subject, body.slice(0, store ? 5000 : 1300), clean(from) + " " + (label === "icloud" ? "" : label)]) {
    const matched = catalogue.filter(s => s.pattern?.test(source));
    const additional = other.filter(([pattern]) => pattern.test(source));
    // A combined store receipt's total belongs to no single product.
    if (matched.length > 1 || (store && matched.length + additional.length > 1)) return null;
    if (matched.length === 1) return { serviceId: matched[0]!.id, name: matched[0]!.name };
    if (additional[0]) return { name: additional[0][1], serviceId: null };
  }
  // For an unfamiliar merchant, only retain its domain label, never a person's name, address or subject line.
  if (!/^[a-z][a-z0-9-]{1,35}$/.test(label) || /^(gmail|hotmail|outlook|live|yahoo|icloud|protonmail|proton|mail|apple|google|paypal|stripe|paddle|amazon|microsoft|noon|sendgrid|amazonses)$/.test(label)) return null;
  return { name: label[0]!.toUpperCase() + label.slice(1), serviceId: null };
}

const currencyToken = /(?<![a-z])(?:USD?\s?\$|US dollars?\b|(?:SAR|USD|AED|EUR|GBP|KWD|BHD|OMR|QAR|CAD|AUD|INR|EGP|TRY|JPY|CHF)(?![a-z]))|ريال(?:ا)?(?: سعودي)?|ر\.?\s?س\.?|درهم|دولار|﷼|⃁|\$|€|£/;
const numberToken = /(?:\d{1,3}(?:,\d{3})+|\d{1,7})(?:\.\d{1,3})?/;
const amounts = new RegExp(
  "(" + currencyToken.source + ")\\s*(" + numberToken.source + ")(?![\\d.,]\\d|\\d)|" +
  "(?<![\\d.,])(" + numberToken.source + ")\\s*(" + currencyToken.source + ")", "gi",
);

// In flattened receipt tables a date may be adjacent to the total, e.g.
// "Date paid Mar 6, 2028 USD 23.50". Keep the year out of the suffix match.
const receiptMonth = /(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]{0,6}\.?|يناير|فبراير|مارس|ابريل|مايو|يونيو|يوليو|اغسطس|سبتمبر|اكتوبر|نوفمبر|ديسمبر/;
const receiptDate = new RegExp(
  String.raw`\b(?:20\d\d[./-]\d{1,2}[./-]\d{1,2}|\d{1,2}[./-]\d{1,2}[./-]20\d\d)\b` +
  String.raw`|(?<![a-zء-ي0-9])(?:(?:${receiptMonth.source})[ -]\d{1,2}(?:st|nd|rd|th)?|\d{1,2}[ -](?:${receiptMonth.source}))[,،]?[ -]20\d\d\b`, "g",
);

function money(text: string) {
  text = text.replace(receiptDate, " ");
  const found = [];
  for (const match of text.matchAll(amounts)) {
    const token = (match[1] ?? match[4])!;
    const amount = Number((match[2] ?? match[3])!.replaceAll(",", ""));
    if (!Number.isFinite(amount) || amount > 999999) continue;
    const currency = /ريال|ر\.?\s?س|﷼|⃁/.test(token) ? "SAR"
      : /دولار|\$|us dollars?/i.test(token) ? "USD" : token === "€" ? "EUR" : token === "£" ? "GBP"
      : token === "درهم" ? "AED" : token.toUpperCase();
    const before = text.slice(Math.max(0, match.index! - 60), match.index);
    if (/(?:\bvat|tax|subtotal|discount|save|ضريبه|خصم|وفر)[\s:0-9%.-]{0,10}$/.test(before) &&
        !/تم خصم[\s:.-]*$/.test(before)) continue;
    // Prefer a settled amount over a quoted total, list price or future bill.
    const future = /\b(?:will|would|may|might|to|going to|you['’]ll) be charged[\s:.-]*$|سيتم (?:خصم|دفع|سداد)(?: مبلغ)?[\s:.-]*$/.test(before);
    const after = text.slice(match.index! + match[0].length, match.index! + match[0].length + 48);
    const paid = !future && (/(?:\b(?:total paid|amount paid(?: date paid payment method)?|charged|payment received|paid today)|اجمالي المدفوع|المبلغ المدفوع|تم (?:خصم|سداد|دفع)(?: مبلغ)?)[\s:.-]*$/.test(before) ||
      /^\s*(?:usd |sar )?paid (?:on|in full)\b/.test(after));
    const total = /(?:\btotal(?: due)?|اجمالي|المبلغ)[\s:.-]*$/.test(before);
    found.push({ amount, currency, score: paid ? 3 : total ? 2 : 1 });
  }
  const top = found.reduce((v, f) => Math.max(v, f.score), 0);
  const best = found.filter(f => f.score === top);
  const first = best[0];
  if (!first || best.some(f => first.amount !== f.amount || first.currency !== f.currency)) return null;
  // Explicit zero is different from an unknown amount. The caller withholds payment evidence.
  return { amount: first.amount, currency: first.currency };
}

function partialPayment(text: string) {
  // A policy about a hypothetical cancellation can appear on every receipt.
  // Only remove conditional mentions, keeping any actual proration line.
  const details = text.replace(/\b(?:(?:may|might|could) (?:include |be )|(?:will not|won['’]t|cannot) be |if you cancel,? [^.!?;]{0,45}?)pro-?rat(?:ed|ion)\b/g, "");
  return /\b(?:pro-?rat(?:ed|ion)|remaining time|unused time|partial (?:month|credit)|plan change)\b|بالتناسب|باقي الفتره|الفتره المتبقيه/.test(details);
}

// The amount collected and an upcoming price can differ after a promotion.
function futurePrice(text: string) {
  const pattern = /\b(?:next (?:payment|charge|bill|renewal)(?: amount)?|will be charged|renew(?:s|al)? (?:for|at))\b|(?:الدفعه|الفاتوره|الخصم) القادمه?|سيتم خصم(?: مبلغ)?/g;
  const values = new Map<string, {amount:number; currency:string}>();
  for (const match of text.matchAll(pattern)) {
    const start = match.index + match[0].length;
    const tail = text.slice(start, start + 80).split(/(?:[.!?؟؛]\s|[|•])/, 1)[0]!;
    if (/\b(?:failed|declined|cancelled|previous|discount|save|tax|refund|if|unless)\b|تعذر|الضريبه|خصم خاص/.test(tail)) continue;
    const hit = tail.matchAll(amounts).next().value;
    if (!hit || hit.index > 54 || !/^(?:\s|:|-|is |of |will be |for |at |مبلغ |بقيمة |بقيمه |هي )*$/.test(tail.slice(0,hit.index))) continue;
    const price = money(hit[0]);
    if (price?.amount) values.set(price.currency+price.amount, price);
  }
  return values.size === 1 ? [...values.values()][0] : undefined;
}

const cycles: [Cycle, RegExp][] = [
  ["four", /\b(?:28[ -]?days?|4[ -]?weeks?|four weeks)\b|(?:كل )?(?:28 يوم|4 اسابيع)/],
  ["halfyearly", /\b(?:semi[ -]?annual(?:ly)?|half[ -]?yearly|(?:6|six)[ -]?months?)\b|(?:كل )?(?:6|سته) اشهر|نصف سنوي/],
  ["quarterly", /\b(?:quarterly|(?:3|three)[ -]?months?)\b|(?:كل )?(?:3|ثلاثه) (?:اشهر|شهور)|ربع سنوي/],
  ["yearly", /\b(?:annual(?:ly)?|yearly|(?:per |each |every |once a )(?:calendar )?year|12[ -]months|1[ -]year)\b|\/\s*(?:yr|year)\b|سنوي|كل (?:عام|سنه)|لمده سنه|في السنه|لكل سنه/],
  ["weekly", /\b(?:weekly|(?:per |each |every |once a )week|1[ -]week)\b|\/\s*week\b|(?:اسبوعي(?:ا|ه)?|كل اسبوع)(?![ء-ي])/],
  ["monthly", /\b(?:monthly|(?:per |each |every |once a )(?:calendar )?month|1[ -]month)\b|\/\s*(?:mo|month)\b|(?:شهري(?:ا|ه)?|كل شهر|لمده شهر|في الشهر|لكل شهر|بالشهر)(?![ء-ي])/],
];
function cycleOf(text: string) {
  // Ignore an optional upgrade, trial length or benefits that reset on their own schedule.
  const plan = text
    .split(/(?:[.!?؟؛]\s+|\s+[|•]\s+)(?:switch to|save (?:by|with)|upgrade to|try (?:a |the )?(?:yearly|monthly|annual)|حول ال[ىي]|انتقل ال[ىي]|وفر مع|جرب الاشتراك)\s/, 1)[0]!
    .replace(/\b(?:free )?trial (?:lasts? |for |of )?\d+[ -](?:days?|weeks?|months?|years?)\b|\b\d+[ -](?:days?|weeks?|months?|years?)[ -](?:free )?trial\b/g, " ")
    .replace(/\b(?:weekly|monthly|quarterly|annual|yearly) (?:credits|allowance|newsletter|report|updates|bonus|quota|usage|benefits)\b/g, " ");
  // Prefer the actual charge interval over an equivalent price per month.
  const explicit = plan.match(/\b(?:billed|charged|invoiced|renews?|pay|billing (?:cycle|frequency|period))[\s:,-]+(?:(?:semi[ -]?)?annual(?:ly)?|yearly|quarterly|monthly|weekly|(?:once a |every |each |per )(?:calendar )?(?:week|month|year))\b|(?:تحصيل الرسوم|الفوتره|تتجدد|يتجدد)[\s:,-]+(?:(?:ربع |نصف )?سنوي|شهري|اسبوعي)(?:ا|ه)?(?![ء-ي])/g);
  const terms = explicit ? explicit.join(" ") : plan;
  // Mask the annual suffix within semi-annual and quarterly terms only.
  const annualTerms = terms.replace(/\b(?:semi[ -]?annual(?:ly)?|half[ -]?yearly)\b|(?:ربع|نصف) سنوي/g, " ");
  const found = cycles.filter(([key, pattern]) => pattern.test(key === "yearly" ? annualTerms : terms));
  return found.length === 1 ? found[0]![0] : null;
}

function dateISO(y: number, m: number, d: number): string | null {
  if (y < 2000 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return null;
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCDate() === d ? date.toISOString().slice(0, 10) : null;
}

const monthNames = ["january يناير", "february فبراير", "march مارس", "april ابريل", "may مايو", "june يونيو",
  "july يوليو", "august اغسطس", "september سبتمبر", "october اكتوبر", "november نوفمبر", "december ديسمبر"];
function dateOf(s: string) {
  const iso = s.match(/\b(20\d\d)[-/.](\d{1,2})[-/.](\d{1,2})\b/);
  if (iso) return dateISO(+iso[1]!, +iso[2]!, +iso[3]!);
  const local = s.match(/\b(\d{1,2})[-/.](\d{1,2})[-/.](20\d\d)\b/);
  if (local) {
    const a = +local[1]!, b = +local[2]!;
    if (a <= 12 && b <= 12 && a !== b) return null;
    return dateISO(+local[3]!, Math.min(a, b), Math.max(a, b));
  }
  const named = s.match(/(?:(\d{1,2})\s+([a-zء-ي]+)|([a-zء-ي]+)\s+(\d{1,2}))(?:st|nd|rd|th)?[،,]?\s+(20\d\d)\b/);
  if (!named) return null;
  const month = (named[2] ?? named[3])!;
  const index = monthNames.findIndex(pair => pair.split(" ").includes(month) || pair.slice(0, 3) === month);
  return dateISO(+named[5]!, index + 1, +(named[1] ?? named[4])!);
}

// Separate the billed item from a store's suggestions. Keep everything up
// to the total. Two products before the total still make it a mixed receipt.
function invoiceBody(subject: string, body: string) {
  if (!/\b(?:invoice|receipt|order confirmation)\b|ايصال|فاتوره|تاكيد الطلب/.test(subject)) return body;
  const footer = /(?:^|[.!?؟؛]\s+|\s{1,3})(?:learn (?:more )?about|you (?:may|might) also like|recommended for you|explore our|try (?:our |the )?|discover more|جرب |اكتشف |تعرف على |قد يعجبك |وفر (?:في|على|مع) |اشترك الان |اشترك في )/.exec(body);
  if (!footer) return body;
  const before = body.slice(0, footer.index);
  const tail = body.slice(footer.index);
  if (!/\b(?:total|paid|charged|amount)\b|تم (?:دفع|خصم)|الاجمالي/.test(before) ||
      /\b(?:cancell?ed|refunded|payment failed)\b|تم الغاء|تعذر الدفع/.test(tail)) return body;
  return before;
}

// An ended trial is a stop unless the same message documents a paid
// conversion. Keep other cancellations, declined charges and refunds intact.
function conversionText(subject: string, body: string): [string, string] {
  const end = /\b(?:your )?(?:free )?trial(?: period)? (?:has )?(?:ended|expired)\b|انتهت (?:فتره )?(?:تجربتك|التجربه) المجانيه/g;
  const rest: [string, string] = [subject.replace(end, " "), body.replace(end, " ")];
  if (rest[0] !== subject || rest[1] !== body) {
    const text = rest.join(". ");
    if (/\b(?:subscription|membership|plan)\b|اشتراك|عضويه/.test(text) &&
        billingEvents(text).paid && money(text)?.amount) return rest;
  }
  return [subject, body];
}

// A PDF can supply structured billing facts but its legal text never becomes
// part of the message's status, trial, marketing or cancellation classifier.
function receiptFacts(raw: string | undefined, id: "chatgpt" | "claude" | undefined, messageTier?: string) {
  if (!raw || !id) return null;
  const text = clean(raw.slice(0, 16000));
  const isClaude = id === "claude";
  if ((isClaude ? !/\bclaude\b|كلود/.test(text) : !/\bchat ?gpt\b|شات جي بي تي/.test(text)) ||
      /\b(?:api (?:credits|token|usage|balance)|usage credits|extra usage|prepaid credits|credit purchase|auto-reload|top[ -]up|refunded|payment failed)\b/.test(text)) return null;
  const tags = new Set([...text.matchAll(isClaude ?
    /\bclaude(?:\.ai)?[ :–-]+(max|pro|ultra)\b|\b(max|ultra) (?:plan|5x|20x|subscription)\b/g :
    /\bchat ?gpt[ :–-]+(plus|pro|go)\b/g)].map(m => m[1] ?? m[2]));
  const tier = tags.size === 1 ? [...tags][0] : undefined;
  if (tags.size > 1 || (messageTier && tier && messageTier !== tier)) return null;
  const product = tier ? (isClaude ? "claude " : "chatgpt ") + tier : "";
  const paidOn = paymentDate(text);
  const period = servicePeriod(text);
  const partial = partialPayment(text);
  return { product, tier, paidOn, period, partial, cycle:cycleOf(text), price:money(text), due:renewalDate(text) };
}

function inspect(message: EmailMessage, today: string) {
  const title = clean(message.subject.slice(0, 512));
  const [subject, body] = conversionText(title, invoiceBody(title, clean(message.text.slice(0, 30000))));
  const text = (subject + " " + body).trim();
  // Requesting a copy of a receipt today does not make the charge current.
  if (/\b(?:archived|historical|duplicate|reissued) (?:receipt|invoice)|\bnot a new (?:charge|payment)\b|(?:ايصال|فاتوره) (?:قديم|مؤرشف|مكرر)|ليست (?:عمليه|دفعه) جديده/.test(text) ||
      /^(?:copy of|reprint of) .{0,60}\b(?:receipt|invoice)\b|^نسخه (?:اخرى )?من (?:ال)?(?:ايصال|فاتوره)/.test(subject)) return null;
  if (/(?:شراء|عمليه|رسوم|دفعه|دفع|خصم) (?:ل?مره واحده|غير متكرر)/.test(text)) return null;
  // Quoted billing examples in security warnings are not customer events.
  if (/\b(?:phishing|scams?|fraud alert|security awareness|fake (?:invoice|receipt))\b|تصيد|احتيال|رسائل مزيفه/.test(subject) ||
      /\b(?:beware of|watch for|example of|report) (?:a |an )?(?:fake |suspicious |fraudulent )?(?:emails?|texts?|messages?|receipts?|invoices?)\b|مثال (?:توضيحي|على رساله)|احذر (?:من )?(?:الرسائل|رسائل|فواتير)/.test(body.slice(0, 240))) return null;
  if (/\b(?:(?:does not|doesn't|will not) include (?:a |an )?(?:subscription|membership)|not a (?:subscription|recurring (?:charge|payment))|no subscription (?:included|required)|one[ -]off (?:charge|payment|purchase))\b|لا (?:يشمل|يتضمن) (?:هذا )?(?:الطلب |الشراء )?(?:اي )?اشتراك|ليس اشتراكا/.test(text)) return null;
  if (/\b(?:order receipt|shipment confirmation|your delivery|your ride)\b|(?:ايصال|فاتوره) (?:الطلب|طلبك|الرحله)|تفاصيل طلبك/.test(subject) &&
      !/\b(?:subscription|membership)\b|اشتراك|عضويه/.test(text)) return null;
  const sender = message.from.slice(0, 512);
  const identified = aiBilling(sender, subject, body);
  const messageTier = text.match(/\b(?:chat ?gpt|claude)[ :–-]+(pro|plus|go|max|ultra)\b/)?.[1] ??
    (identified?.id === "claude" ? text.match(/\b(max|ultra) (?:subscription|plan|5x|20x)\b/)?.[1] ??
      (/كلود ماكس/.test(text) ? "max" : undefined) : undefined);
  const pdf = identified && !["unrelated","status"].includes(identified.proof)
    ? receiptFacts(message.receiptText, identified.id, messageTier) : null;
  const ai = identified?.proof === "ambiguous" && pdf?.product
    ? aiBilling(sender, subject, body + " " + pdf.product) : identified;
  const candidate = service(sender, subject, body);
  const aiProof = ai && ai.proof !== "unrelated" ? ai.proof : null;
  // Do not turn API credits, newsletters or one-time codes into a plan via
  // the generic merchant fallback. A non-AI receipt may still be relevant.
  if (ai && !aiProof && (!candidate || ["ChatGPT", "Claude", "Openai", "Anthropic"].includes(candidate.name))) return null;
  const store = /@(?:[a-z0-9-]+\.)*(?:apple|itunes|google)\.com\b/i.test(sender);
  if (store && aiProof) {
    // A combined store receipt cannot establish one product's price.
    const billed = text.split(/(?:privacy policy|terms and conditions|سياسه الخصوصيه)/, 1)[0]!;
    if (catalogue.some(item => item.id !== "chatgpt" && item.pattern?.test(billed)) ||
        other.some(([pattern, name]) => name !== "Claude" && pattern.test(billed))) return null;
  }
  const product = !aiProof ? candidate : ai?.id === "chatgpt"
    ? { name: "ChatGPT", serviceId: "chatgpt" } : { name: "Claude", serviceId: null };
  if (!product) return null;
  const events = billingEvents(subject + ". " + body);
  const action = aiProof === "automatic" || aiProof === "notice" || aiProof === "scheduled" || events.reactivated || events.renewed || events.paid || /\b(?:renew(?:ed|s|al|ing)|subscribed|charged|auto[ -]?bill|payment (?:received|confirmed|successful))\b|تم (?:تجديد|تفعيل|دفع|خصم)|سيتم (?:خصم|تجديد)|التجديد|يتجدد|دفعت/.test(text);
  const subscription = aiProof === "automatic" || aiProof === "receipt" || aiProof === "subscription" || aiProof === "scheduled" || /\b(?:subscription|subscribed|subscribing|membership|recurring|renewal|renews?|renewed|billing cycle|next billing date|auto[ -]?renew)\b|اشتراك|اشتركت|مشترك الان|الان مشترك|عضوي[ته]|تجديد|يتجدد|دفع متكرر|خصم دوري|دفعه متكرره/.test(text);
  const receipt = aiProof === "receipt" || /\b(?:receipt|invoice|charged|paid|payment|billed|debited)\b|ايصال|فاتوره|تم خصم|تم الدفع|دفعه|تم سداد/.test(text);
  const { cancelled, failed } = events;
  const trial = /(?:your |started |activated |start of )(?:\d+[ -]day )?(?:free )?trial|(?:free )?trial (?:has started|started|will end|ends|expires)|تجربتك المجانيه|(?:بدات|تنتهي|تم تفعيل) (?:ال)?(?:فتره )?التجربه/.test(text);
  if (!cancelled && !failed && /\b(?:newsletter|promo code|limited time|sale ends|subscribe now|start your free trial|special offer|off your first|come back|one[ -]time purchase)\b|اشترك الان|لفتره محدوده|عرض خاص|كود خصم|خصم \d+%/.test(subject)) return null;
  if (!cancelled && !failed && !events.renewed && !events.paid &&
      /\b(?:if|once|when) you (?:subscribe|sign up|activate|upgrade|join)\b|(?:اذا|بعد ان|عندما) (?:اشتركت|تشترك|قمت بالاشتراك)/.test(text)) return null;
  if (!aiProof && !subscription && !receipt && !trial && !action && !cancelled && !failed) return null;
  // Across a whole mailbox, marketing footers often mention a "subscription".
  // Prefer clear billing or account events over discount and mailing-list language.
  const promotion = /\b(?:subscribe now|start your free trial|special offer|limited[ -]time offer|promo code|offer ends|save \d+%)|اشترك الان|عرض خاص|لفتره محدوده|كود خصم|خصم \d+%/.test(body);
  const mailingList = /\b(?:newsletter|mailing list|email preferences|email subscription)\b|النشره البريديه|الرسائل التسويقيه/.test(text);
  const billing = /\b(?:renewed|charged|receipt|invoice|payment (?:received|confirmed|successful)|next billing date)\b|تم (?:تجديد|خصم|سداد|دفع)|ايصال|فاتوره/.test(text);
  if (!cancelled && !failed && !billing && (mailingList || (promotion && !cancelled && !failed))) return null;
  if (!cancelled && !failed && (/\bone[ -]time purchase\b/.test(body) || (!action && /\bstart your free trial\b|ابدا تجربتك المجانيه/.test(body)))) return null;
  if (!action && !cancelled && !failed && !receipt && !trial &&
      /\b(?:unsubscribed?|sign up|subscribe today|try now|offer ends)\b|اشترك الان|عرض خاص/.test(text)) return null;
  const quoted = money(text) ?? pdf?.price ?? null;
  const zeroCost = quoted?.amount === 0;
  const price = zeroCost ? null : quoted;
  // Retain a passed renewal deadline as negative evidence, not as an unknown date.
  const bodyDue = renewalDate(subject + ". " + body);
  const conflictingDates = !!(bodyDue && pdf?.due && bodyDue !== pdf.due);
  const due = conflictingDates ? null : bodyDue ?? pdf?.due ?? null;
  const next = due && due >= today ? due : null;
  const trialLabel = /(?:trial (?:will )?(?:ends?|expires?)|س?تنتهي (?:فتره )?تجربتك)/.exec(text);
  const trialEnd = trialLabel ? dateOf(text.slice(trialLabel.index + trialLabel[0].length, trialLabel.index + trialLabel[0].length + 50)) : null;
  const trialStarted = /\b(?:trial (?:has |has been |is )?(?:started|activated|active|begun)|(?:activated|started) your (?:free )?trial)\b|(?:بدات|تم تفعيل) (?:فتره )?(?:ال)?تجرب/.test(text);
  const statedCycle = cycleOf(subject) ?? cycleOf(body) ?? pdf?.cycle ?? null;
  const partial = !!pdf?.partial || partialPayment(text);
  const period = !trial && !cancelled && !failed && (subscription || receipt) ? (servicePeriod(text) ?? pdf?.period ?? null) : null;
  const tier = aiProof ? messageTier ?? pdf?.tier : undefined;
  // A plan adjustment can still include a complete service month. Never
  // treat a short prorated window as the customer's next billing interval.
  const fullMonth = !!period && ai?.id === "claude" && aiProof === "receipt" &&
    cycleDeadline(period.start, "monthly") === period.end && period.start <= today;
  const covered = period && (!partial || fullMonth) ? periodCycle(period.start, period.end) : null;
  // Only named monthly-only web plans. Never infer a tier from the price.
  const monthlyPlan = !store && !partial && !trial && !promotion && !period && !/\b(?:year|annual|annually|quarter|biweekly)\b|سنوي/.test(text) &&
    (aiProof === "receipt" || aiProof === "subscription") &&
    ((ai?.id === "claude" && tier === "max") || (ai?.id === "chatgpt" && tier === "plus"));
  const cycle = statedCycle ?? covered ?? (monthlyPlan ? "monthly" : null);
  const cycleSource = statedCycle ? undefined : covered ? "period" as const : monthlyPlan ? "plan" as const : undefined;
  const activation = aiProof === "subscription" || (!aiProof && subscription && !mailingList &&
    !promotion && activationConfirmed(subject + ". " + body));
  // Explicit auto-renewal language needs a current priced cycle. It is
  // neither a new payment nor sufficient to override a prior cancellation.
  const automatic = !trial && !promotion && !mailingList && !failed && !cancelled && !!price && !!cycle &&
    (aiProof === "automatic" || (!aiProof && !!product.serviceId && automaticRenewalConfirmed(subject + ". " + body)));
  const explicit = !!aiProof || activation || trial || cancelled || failed || events.reactivated || events.renewed ||
    (subscription && (cancelled || action || failed || !!next || !!price || !!cycle)) ||
    (receipt && !!price && (!!cycle || !!product.serviceId || !!next));
  if (!explicit && !(receipt && price && message.date)) return null;
  if (!aiProof && !activation && !action && !receipt && !cancelled && !failed && !next && !trial &&
      !/\byour\b|confirmed|active|اشتراكك|عضويتك|تفعيل/.test(text)) return null;
  const status: EmailSuggestion["status"] = cancelled ? "cancelled" : failed ? "uncertain" : trial ? "trial"
    : activation || aiProof === "receipt" || action || next || (receipt && price) || (subscription && price && cycle) ? "active" : "uncertain";
  const date = dateOf(clean(message.date?.slice(0, 100) ?? "").replace(/(\d)t\d\d:/, "$1 "));
  const purchase = !zeroCost && (aiProof === "receipt" || events.paid || (!!price && /\breceipt\b|ايصال/.test(subject) && !promotion));
  const restart = events.reactivated || events.renewed;
  // A vendor invoice can be genuine without identifying the product. It
  // needs confirmation and cannot by itself undo a cancellation.
  let review: "notice" | "merchant" | "invoice" | null = null;
  if (!trial && !restart && !activation && !automatic && !promotion && !cancelled && !failed &&
      !/\b(?:overdue|payment due|unpaid|payment required)\b|متاخره السداد/.test(text)) {
    if (aiProof === "notice" || (aiProof === "scheduled" && !due) || (aiProof === "automatic" && !automatic && !due)) review = "notice";
    else if (aiProof === "ambiguous" && (purchase || /\breceipt\b|ايصال/.test(subject))) review = "merchant";
    else if (!aiProof && price && subscription && cycle && !purchase && !mailingList) {
      if (receipt && (/\binvoice\b|فاتوره/.test(subject) || !/\b(?:amount due|upcoming)\b|مستحق/.test(text))) review = "invoice";
      else if (/\b(?:your (?:[\w+-]+ ){0,4}(?:subscription|membership|plan) (?:is set to |will )?(?:auto[ -]?)?renew|renewal reminder)\b|سيتجدد اشتراكك|تذكير بتجديد اشتراكك|موعد تجديد (?:اشتراكك|عضويتك)/.test(text)) review = "notice";
    }
  }
  const pairCandidate = !explicit && !ai && !store && purchase && !!price && !mailingList && !promotion &&
    !/\b(?:order|shipment|booking|reservation|pay later|installment|one[ -]off|single purchase|amount due|unpaid|refunded|transfer)\b|طلبك|شحنتك|قسط|اقساط|حواله|حجزك|دفعه واحده/.test(text);
  const paidOn = purchase ? paymentDate(text) ?? pdf?.paidOn ?? null : null;
  const upcomingPrice = !trial && !failed && !cancelled ? futurePrice(text) : undefined;
  // A recent direct Claude subscription charge can suggest a monthly schedule
  // for review. Keep that guess out of cancellation, activity and history checks.
  // A bare Anthropic receipt or the amount alone does not identify a plan.
  const claudeEstimate = !store && ai?.id === "claude" && aiProof === "receipt" &&
    purchase && !!price && !cycle && !period && !due && !conflictingDates &&
    !trial && !promotion && !mailingList &&
    // A plan adjustment can name the old Pro tier before the new plan.
    // An ordinary Pro receipt alone cannot distinguish annual from monthly.
    (partial || tier === "max" || (!tier && !/كلود برو/.test(text))) &&
    !/\b(?:annual(?:ly)?|year(?:s|ly)?|quarter(?:ly)?|weeks?|biweekly|weekly|months|one[ -]time|extra usage|credit pack|gift card)\b|سنوي|سنه|اشهر|اسبوع|كل عام|دفعه واحده/.test(text);
  return { ...product, status, price, zeroCost, date, next, cycle, explicit, pairCandidate, tier, due, trialEnd, trialStarted, failed, restart,
    paidOn, period, partial, conflictingDates, cycleSource, claudeEstimate, upcomingPrice, purchase, activation, automatic, aiProof, review, subscription, receivedAt: message.receivedAt ?? 0 };
}

type Evidence = NonNullable<ReturnType<typeof inspect>>;
const day = 86400000;
const spans: Record<Cycle, number> = { weekly: 7, four: 28, monthly: 31, quarterly: 92, halfyearly: 184, yearly: 366 };

// A monthly payment on Jan 31 is due again by the end of February.
// Comparing calendar days avoids granting a stale plan extra days in short months.
function cycleDeadline(date: string, cycle: Cycle | null): string {
  const start = new Date(date);
  if (cycle === "weekly" || cycle === "four") {
    return new Date(start.getTime() + day * spans[cycle]).toISOString().slice(0, 10);
  }
  const months = { monthly: 1, quarterly: 3, halfyearly: 6, yearly: 12 }[cycle ?? "monthly"];
  const end = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + months + 1, 0));
  end.setUTCDate(Math.min(start.getUTCDate(), end.getUTCDate()));
  return end.toISOString().slice(0, 10);
}

function periodCycle(start: string, end: string): Cycle | null {
  const intervals: Cycle[] = ["monthly", "yearly", "quarterly", "halfyearly", "weekly", "four"];
  for (const cycle of intervals) {
    const gap = Date.parse(cycleDeadline(start, cycle)) - Date.parse(end);
    if (gap === 0 || gap === day) return cycle;
  }
  return null;
}

// A single step from evidence, never repeated jumps from an old receipt.
export function projectedRenewal(item: Pick<EmailSuggestion, "forecast" | "next" | "cycle">, cycle = item.cycle) {
  if (item.next) return item.next;
  if (!item.forecast || !cycle) return null;
  const next = cycleDeadline(item.forecast.from, cycle);
  return next >= item.forecast.asOf ? next : null;
}

function repeatedCycle(dates: string[]): Cycle | null {
  if (dates.length < 2) return null;
  const gaps = dates.slice(1, 4).map((d, i) => (Date.parse(dates[i]!) - Date.parse(d)) / day);
  if (gaps.every((n, i) => n >= 28 && n <= 31 &&
      (cycleDeadline(dates[i + 1]!, "monthly") === dates[i] ||
       dates[i]!.slice(8) === dates[0]!.slice(8) && dates[i + 1]!.slice(8) === dates[0]!.slice(8)))) return "monthly";
  if (gaps.every(n => n === 365 || n === 366) && dates.slice(0, 4).every(d => d.slice(5) === dates[0]!.slice(5))) return "yearly";
  if (gaps.length < 2) return null;
  if (gaps.every(n => n === 28)) return "four";
  if (gaps.every(n => n >= 28 && n <= 31)) return "monthly";
  for (const cycle of ["weekly", "quarterly", "halfyearly", "yearly"] as const) {
    if (gaps.every(n => Math.abs(n - spans[cycle]) <= (cycle === "weekly" ? 0 : 3))) return cycle;
  }
  return null;
}

// A one-off purchase from the same merchant must not replace the price or date
// of a recurring charge. Compare only equal amounts in the same currency.
function recurringPayments(rows: Evidence[]) {
  const groups = new Map<string, Evidence[]>();
  for (const row of rows) {
    if ((!row.explicit && !row.pairCandidate) || row.review || row.aiProof === "ambiguous" || !row.purchase || !row.price || !row.date || row.status !== "active") continue;
    if (row.partial || row.conflictingDates) continue;
    const key = [row.price.currency, row.price.amount, row.tier ?? ""].join(":");
    const group = groups.get(key) ?? [];
    group.push(row);
    groups.set(key, group);
  }
  // Groups are inserted newest first, with messages already sorted by date.
  for (const group of groups.values()) {
    const dates = [...new Set(group.map(row => row.date!))];
    const cycle = repeatedCycle(dates);
    if (cycle) return { cycle, payments: new Set(group) };
  }
  return null;
}

// Keep the plan schedule and proof of collection independent. Only carry
// details within this mailbox, after its last stop, within a matching cycle.
function supportingEvidence(rows: Evidence[], latest: Evidence, inferred: ReturnType<typeof recurringPayments>, today: string) {
  let cycle = latest.cycle ?? (inferred?.payments.has(latest) ? inferred.cycle : null);
  let price = latest.price;
  let next = latest.next;
  let tier = latest.tier;
  let cycleSource: EmailSuggestion["cycleSource"] = latest.cycleSource ?? (!latest.cycle && cycle ? "history" : undefined);
  let forecast: Forecast | undefined;
  const renewalPrice = latest.upcomingPrice;
  let paymentNoticeDate: string | null = null;
  for (const row of rows.slice(rows.indexOf(latest))) {
    if (row !== latest && (latest.partial || row.partial || row.conflictingDates || latest.conflictingDates)) break;
    if (row.zeroCost || !row.date || row.date > today || row.status !== "active" || row.failed || row.review ||
        row.aiProof === "ambiguous" || (row.due && row.due < today)) break;
    if (cycle && row.cycle && row.cycle !== cycle || tier && row.tier && row.tier !== tier) break;
    if (price && row.price && (price.amount !== row.price.amount || price.currency !== row.price.currency)) break;
    const deadline = cycleDeadline(row.date, cycle ?? row.cycle);
    if (deadline < today || (row !== latest && deadline === today)) break;
    const recognized = row.restart || row.activation || row.automatic || row.next ||
      row.purchase && (row.subscription || row.cycle || inferred?.payments.has(row));
    if (!recognized) continue;
    tier ??= row.tier;
    // Do not attach a previous annual plan to an undated generic receipt.
    if (row === latest || (latest.date && Date.parse(latest.date) - Date.parse(row.date) <= 31 * day)) {
      if (!cycle && row.cycle) cycleSource = row.cycleSource;
      cycle ??= row.cycle;
      price ??= row.price;
      // A later receipt can omit the explicit date from a matching plan
      // confirmation. Never advance a past date or turn the receipt day into one.
      // A new invoice may cover a different period after a plan change.
      // Don't let an old reminder contradict that period or a prorated charge.
      if (latest.purchase && !latest.due && !latest.partial && row.next && latest.date && row.next > latest.date &&
          (!latest.period || (cycle && cycleDeadline(latest.period.start, cycle) === row.next))) next ??= row.next;
    }
    if (row.purchase) paymentNoticeDate ??= row.date;
    // A provider's billing period or actual payment date outweighs the
    // arrival of a separate activation email within this same cycle.
    if ((!forecast || (forecast.source !== "period" &&
        (row.period || row.paidOn && forecast.source !== "payment")))) {
      if (row.period && (!row.partial || row.cycleSource === "period") && row.period.start <= today && row.period.end >= today &&
          periodCycle(row.period.start, row.period.end) === cycle) {
        forecast = { from: row.period.start, source: "period", asOf: today };
      } else if (!row.period && !latest.partial && !row.partial && (row.purchase || row.activation || row.restart)) {
        const from = row.paidOn ?? row.date;
        if (from <= today && (!cycle || cycleDeadline(from, cycle) >= today)) {
          forecast = { from, asOf: today, source: row.paidOn ? "payment" : row.purchase ? "delivery" : row.activation ? "activation" : "renewal" };
        }
      }
    }
  }
  return { cycle, price, next, paymentNoticeDate, cycleSource, forecast, renewalPrice };
}

export type ParsedEmail = { account: string; id: string; row: ReturnType<typeof inspect> };

const todayInRiyadh = () => new Date(Date.now() + 3 * 3600000).toISOString().slice(0, 10);

/** Store only billing evidence and the two keys required for local deduplication. */
export function parseEmail(message: EmailMessage, today = todayInRiyadh()): ParsedEmail {
  return { account: message.account.trim(), id: message.id, row: inspect(message, today) };
}

export function detectSubscriptions(messages: EmailMessage[], today = todayInRiyadh()): EmailSuggestion[] {
  return summarizeEmails(messages.map(message => parseEmail(message, today)), today);
}

/** Suggestions contain no message identifiers, original snippets, sender addresses or billing references. */
export function summarizeEmails(messages: ParsedEmail[], today = todayInRiyadh()): EmailSuggestion[] {
  const seen = new Set<string>();
  const groups = new Map<string, { account: string; evidence: Evidence[] }>();
  for (const { account, id, row } of messages) {
    if (!row) continue;
    const key = JSON.stringify([account, id]);
    if (id && seen.has(key)) continue;
    if (id) seen.add(key);
    const groupKey = JSON.stringify([account, row.name]);
    const group = groups.get(groupKey) ?? { account, evidence: [] };
    group.evidence.push(row);
    groups.set(groupKey, group);
  }

  // Resolve the latest event separately for each mailbox. A cancellation in one account must never hide
  // another account's active subscription. Suggest a matching charge across mailboxes only once.
  const results = new Map<string, EmailSuggestion>();
  for (const { account, evidence } of groups.values()) {
    // Prefer the actual delivery time to fetch order. In a tie, a stop wins.
    const stopped = (r: Evidence) => r.status === "cancelled" || r.failed;
    evidence.sort((a, b) => (b.date ?? "").localeCompare(a.date ?? "") ||
      b.receivedAt - a.receivedAt || Number(stopped(b)) - Number(stopped(a)));
    const stop = evidence.findIndex(stopped);
    const current = stop < 0 ? evidence : evidence.slice(0, stop);
    const inferred = recurringPayments(current);
    // A generic follow-up receipt or reminder must not undo a cancellation.
    const lastCancellation = evidence.findIndex(row => row.status === "cancelled");
    const recoveredPayment = stop >= 0 && evidence[stop]!.failed &&
      (lastCancellation < 0 || evidence.slice(0, lastCancellation).some(row => row.restart)) &&
      current.some(row => row.purchase && row.subscription);
    const validRestart = current.some(row => row.restart || row.activation || row.aiProof === "receipt") ||
      !!inferred || recoveredPayment;
    const inactive = stop >= 0 && !validRestart;
    const rows = (inactive ? evidence.slice(stop) : current).filter(row => row.explicit || inferred?.payments.has(row));
    // A generic account update is neither a receipt nor a stop. Keep the
    // most recent actual event, including any passed deadline. Never cross
    // the stop boundary to find a stronger payment.
    const event = rows.find(row => stopped(row) || row.restart || row.activation || row.automatic || row.due ||
      row.status === "trial" || inferred?.payments.has(row) ||
      (!row.review && row.purchase && (row.subscription || row.cycle))) ??
      rows.find(row => row.review) ?? rows[0];
    if (!event) continue;
    // A delayed reminder for a date already covered by a matching receipt
    // cannot invalidate the payment. Do not skip intervening account changes.
    const previous = rows[rows.indexOf(event) + 1];
    const settled = event.aiProof === "scheduled" && event.due && event.date && event.due < event.date &&
      previous?.aiProof === "receipt" && previous.purchase && previous.date && previous.date >= event.due &&
      event.tier && previous.tier === event.tier && event.price && previous.price &&
      event.price.currency === previous.price.currency && event.price.amount === previous.price.amount &&
      (!event.cycle || !previous.cycle || previous.cycle === event.cycle);
    const latest = settled ? previous : event;
    const support = supportingEvidence(rows, latest, inferred, today);
    let cycle = support.cycle ?? (settled ? event.cycle : null);
    let cycleSource: EmailSuggestion["cycleSource"] = support.cycleSource;
    const price = latest.status === "cancelled" ? rows.find(row => row.price)?.price : support.price;
    const age = latest.date ? (Date.parse(today) - Date.parse(latest.date)) / day : null;
    const interval = cycle ? spans[cycle] : 31;
    const trial = latest.status === "trial";
    const dated = latest.paidOn ?? latest.date;
    const expired = !dated || dated > today || cycleDeadline(dated, trial || latest.review ? "monthly" : cycle) < today;
    const passed = (latest.due && latest.due < today) || (latest.trialEnd && latest.trialEnd < today) ||
      (!latest.next && latest.period && latest.period.end < today);
    const lead = support.next ? (Date.parse(support.next) - Date.parse(today)) / day : null;
    const upcoming = lead != null && lead >= 0 && lead <= interval + 2;
    const outdated = age == null || age < 0 || expired || passed;
    const proof = latest.aiProof === "ambiguous" || (latest.review === "notice" && !upcoming) ? null
      : latest.restart ? "renewal" : latest.activation ? "activation"
      : inferred?.payments.has(latest) ? "recurring"
      : latest.purchase && (latest.subscription || latest.cycle) ? "charge"
      : upcoming && (latest.subscription || latest.cycle || latest.serviceId) ? "scheduled" : latest.automatic ? "automatic" : null;
    // No automatic revival of an old charge or a trial which never converted.
    const status = latest.status === "cancelled" ? "cancelled"
      : latest.failed || outdated ? "uncertain"
      : trial ? (latest.trialStarted || latest.trialEnd || upcoming ? "trial" : "uncertain")
      : proof ? "active" : latest.review ? "review" : "uncertain";
    const basis = status === "active" ? proof : status === "review" ? latest.review : null;
    const paymentNoticeDate = status === "active" ? support.paymentNoticeDate : null;
    const next = status === "cancelled" || !upcoming || latest.conflictingDates ? null : support.next;
    let forecast = status === "active" && !next && !latest.due && !latest.conflictingDates ? support.forecast : undefined;
    // Only estimate after resolving explicit dates and the billing history. A
    // partial payment may give us a date to suggest, never a verified next price.
    if (status === "active" && latest.claudeEstimate && !cycle && !support.next && dated &&
        !current.some(row => row.cycle && row.cycle !== "monthly" && row.date && cycleDeadline(row.date, row.cycle) >= today)) {
      forecast ??= { from: dated, asOf: today, source: latest.paidOn ? "payment" : "delivery" };
      cycle = "monthly";
      cycleSource = "estimate";
    }
    const renewalPrice = status === "active" ? support.renewalPrice : undefined;
    const key = JSON.stringify([latest.name, status, price?.amount, price?.currency, cycle, next, renewalPrice, latest.partial, latest.conflictingDates]);
    const existing = results.get(key);
    if (existing) {
      existing.accounts.push(account);
      if (existing.forecast?.from !== forecast?.from || existing.forecast?.source !== forecast?.source) delete existing.forecast;
      existing.count += rows.length;
      // One merged row must not imply every mailbox has a payment receipt.
      if (existing.paymentNoticeDate !== paymentNoticeDate) existing.paymentNoticeDate = null;
      if (latest.date && latest.date > (existing.lastDate ?? "")) {
        existing.lastDate = latest.date;
        existing.basis = basis;
      }
    } else {
      results.set(key, {
        id: "email-" + results.size,
        name: latest.name,
        serviceId: latest.serviceId,
        currency: price?.currency ?? null,
        amount: price?.amount ?? null,
        cycle, next, status, basis, paymentNoticeDate,
        ...(latest.partial && {partialCharge:true}), ...(latest.conflictingDates && {conflictingDates:true}),
        ...(cycleSource && { cycleSource }),
        ...(forecast && { forecast }), ...(renewalPrice && { renewalPrice }),
        accounts: [account], count: rows.length, lastDate: latest.date,
      });
    }
  }
  const rank = { active: 0, review: 1, trial: 2, uncertain: 3, cancelled: 4 };
  return [...results.values()].sort((a, b) => rank[a.status] - rank[b.status] || (b.lastDate ?? "").localeCompare(a.lastDate ?? ""));
}

export function isCurrentSuggestion(item: EmailSuggestion) {
  return item.status === "active" || item.status === "trial" || item.status === "review";
}

/** Exclude history and weak matches before counting, editing or saving results.
 * Group per mailbox first so a newer cancellation can suppress its own evidence. */
export function currentEmailSuggestions(messages: ParsedEmail[], today = todayInRiyadh()) {
  return summarizeEmails(messages, today).filter(isCurrentSuggestion);
}

export type VerificationTarget = Pick<EmailSuggestion, "name" | "serviceId" | "cycle"> & {
  priority?: "current" | "pair" | "other";
};

/** One mailbox at a time. An isolated receipt may justify a search for the
 * previous month's charge without being eligible for display or saving. */
export function emailVerificationTargets(messages: ParsedEmail[], today = todayInRiyadh()): VerificationTarget[] {
  const groups = summarizeEmails(messages, today);
  const active = groups.filter(isCurrentSuggestion);
  const other = groups.filter(item => !isCurrentSuggestion(item));
  const known = new Set(groups.map(item => item.name));
  const leads = new Map<string, Evidence>();
  for (const {row} of messages) {
    if (!row?.pairCandidate || !row.date || known.has(row.name) || row.date > today ||
        cycleDeadline(row.date, "monthly") < today) continue;
    if ((leads.get(row.name)?.date ?? "") < row.date) leads.set(row.name, row);
  }
  const byDate = [...leads.values()].sort((a, b) => b.date!.localeCompare(a.date!) || a.name.localeCompare(b.name));
  const targets = new Map<string, VerificationTarget>();
  function add(rows: Pick<EmailSuggestion, "name" | "serviceId" | "cycle">[], priority: VerificationTarget["priority"]) {
    for (const {name, serviceId, cycle} of rows) {
      if (!targets.has(name)) targets.set(name, { name, serviceId, cycle, priority });
    }
  }
  add(active, "current");
  // Preserve capacity for high-value checks on known providers and restarts.
  add(other.filter(item => item.serviceId && item.status === "uncertain"), "other");
  add(byDate.slice(0, 5), "pair");
  add(other, "other");
  return [...targets.values()].slice(0, 16);
}
