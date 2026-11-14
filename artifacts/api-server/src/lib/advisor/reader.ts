/**
 * «ريال بلس» — the built-in Saudi-Arabic reader (no language model).
 *
 * Reads what a visitor types: amounts as Saudis write them («اثنعش ألف», «الفين ونص», «٥،٠٠٠», «٦٠ ألف
 * بالسنة», «300 باليوم», «بين 5 و 7 آلاف»), spending categories (whole words and brands, not substrings:
 * «جميل» is not «ميل»), the reward wanted, and conditions on the cards — with negation («مو لازم إسلامية»
 * lifts a condition, it never sets it) and questions told apart from requests («السنة الأولى مجانية؟» asks,
 * «أبغى وحدة مجانية» asks for one).
 *
 * Regression corpus: scratchpad review/nlu.ts and review/rules.ts (independent review, 10 Nov 2026).
 */
import { normalizeDigits } from "../../ai/llm";

export const CATEGORY_KEYS = ["dining", "groceries", "fuel", "online", "shopping", "travel", "international"] as const;
export type CategoryKey = (typeof CATEGORY_KEYS)[number];
export type GroupKey = CategoryKey | "other";
export type Preference = "cash" | "miles" | "points" | "best";

// ------------------------------------------------------------------ normalising

/** Letters folded the way people type them: hamzas, taa marbuta, alif maqsura, tatweel, diacritics, common spellings. */
export function norm(text: string): string {
  return normalizeDigits(text)
    .replace(/[ً-ْـ]/g, "")
    .replace(/[إأآٱ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .replace(/ؤ/g, "و")
    .replace(/ئ/g, "ي")
    .toLowerCase()
    // «مابي», «مابغى», «ابغا», «ابغي» → one spelling each
    .replace(/(^|\s)ما ?ب(ي|غي|غى|غا)(?=\s|$)/g, "$1ما ابي")
    .replace(/(^|\s)ما(ابي|ابغي|ابغى|ابغا)(?=\s|$)/g, "$1ما ابي")
    .replace(/(^|\s)(ابغا|ابغي|ابغى|ابيه|ابغاه|ابغاها|ابيها|اببي)(?=\s|$)/g, "$1ابي")
    .replace(/اون ?لاين|أون ?لاين/g, "اونلاين")
    .replace(/شي ?ان(?=\s|$)/g, "شيان")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Words of a normalised sentence, each in two forms: as written (minus a joined و/ف) and without the
 * article or a joined ب/ل («للمطاعم» → «مطاعم», «بالخارج» → «خارج»), so a dictionary can list either.
 */
function words(t: string): string[] {
  const out: string[] = [];
  for (const raw of t.split(/[\s،,.؛;:!؟?()«»"'\-–—/]+/).filter(Boolean)) {
    const w = raw.replace(/^و(?=..)/, "");
    out.push(w);
    const article = w.replace(/^(بال|وال|فال|لل|ال)(?=..)/, "");
    if (article !== w) out.push(article);
    else {
      const prep = w.replace(/^(ب|ل)(?=...)/, "");
      if (prep !== w) out.push(prep);
    }
  }
  return out;
}

const REQUEST_VERB = /(^|\s)(ابي|اريد|ودي|بدي|عطني|اعطني|ورني|طلع لي|طلعلي|ابحث|دور لي|خلها|خليها|حط|سو لي)(\s|$)/;
const QUESTION = /[؟?]|ولا لا|ولا لاء|(^|\s)(وش|ايش|ليش|هل|كم|كيف|متى|وين|مين|الفرق|فرق)(\s|$)/;

/** A question about what is on screen, not a request to change it. */
export function isQuestion(text: string): boolean {
  const t = norm(text);
  return QUESTION.test(t) && !REQUEST_VERB.test(t);
}

// ------------------------------------------------------------------ amounts

const UNITS: Record<string, number> = {
  واحد: 1, اثنين: 2, اثنان: 2, ثنتين: 2, اثنتين: 2, ثلاث: 3, ثلاثه: 3, ثلث: 3, اربع: 4, اربعه: 4, خمس: 5, خمسه: 5,
  ست: 6, سته: 6, سبع: 7, سبعه: 7, ثمان: 8, ثمانيه: 8, ثمنيه: 8, ثمن: 8, تسع: 9, تسعه: 9, عشر: 10, عشره: 10,
  احدعش: 11, حدعش: 11, احدعشر: 11, اثنعش: 12, اطنعش: 12, ثنعش: 12, اثنعشر: 12, ثلطعش: 13, ثلاثطعش: 13, ثلاثتعش: 13, ثلتعش: 13,
  اربعطعش: 14, اربعتعش: 14, خمسطعش: 15, خمستعش: 15, خمستعشر: 15, خمسطعشر: 15, ستطعش: 16, سطعش: 16, ستعش: 16,
  سبعطعش: 17, سبعتعش: 17, ثمنطعش: 18, ثمانطعش: 18, ثمنتعش: 18, تسعطعش: 19, تسعتعش: 19,
  عشرين: 20, ثلاثين: 30, اربعين: 40, خمسين: 50, ستين: 60, سبعين: 70, ثمانين: 80, ثمنين: 80, تسعين: 90,
};
const HUNDREDS: Record<string, number> = {
  ميه: 100, مايه: 100, مئه: 100, ميتين: 200, مئتين: 200, ميتان: 200, ثلاثميه: 300, ثلثميه: 300, اربعميه: 400, اربعمايه: 400,
  خمسميه: 500, خمسمايه: 500, خمسمئه: 500, خمسمائه: 500, ستميه: 600, سبعميه: 700, ثمنميه: 800, ثمانميه: 800, تسعميه: 900,
};
const THOUSAND = new Set(["الف", "k", "الاف", "ك"]);

/** One number phrase («ثلاث آلاف وخمسمية», «2.5 ألف», «الفين ونص») → value; null when it holds no number. */
function phraseValue(tokens: string[]): number | null {
  let total = 0;
  let current = 0;
  let lastUnit = 0;
  let seen = false;
  for (const raw of tokens) {
    const w = raw.replace(/^و(?=.)/, "");
    if (/^\d+(\.\d+)?$/.test(w)) {
      current += Number(w);
      lastUnit = 1;
      seen = true;
    } else if (w in UNITS) {
      current += UNITS[w];
      lastUnit = 1;
      seen = true;
    } else if (w in HUNDREDS) {
      current = current > 0 && current < 10 && w === "ميه" ? current * 100 : current + HUNDREDS[w];
      lastUnit = 100;
      seen = true;
    } else if (w === "الفين") {
      total += 2000;
      lastUnit = 1000;
      seen = true;
    } else if (THOUSAND.has(w)) {
      total += (current || 1) * 1000;
      current = 0;
      lastUnit = 1000;
      seen = true;
    } else if (w === "مليون") {
      total = (total + (current || 1)) * 1_000_000;
      current = 0;
      lastUnit = 1_000_000;
      seen = true;
    } else if (w === "نص" || w === "نصف") {
      if (lastUnit >= 100) total += lastUnit / 2;
      else if (lastUnit === 1) current += 0.5;
    }
  }
  return seen ? total + current : null;
}

const NUMBER_WORD = (w: string) => {
  const x = w.replace(/^و(?=.)/, "");
  return /^\d+(\.\d+)?$/.test(x) || x in UNITS || x in HUNDREDS || THOUSAND.has(x) || x === "الفين" || x === "مليون" || x === "نص" || x === "نصف";
};

/** Number phrases in reading order, each with its value. */
function numberPhrases(t: string): number[] {
  // «5.000», «٥،٠٠٠», «5 000» → 5000; «12k» → «12 k»; «2.5الف» → «2.5 الف».
  const prepared = t
    .replace(/(\d{1,3})(?:[.,،٬ ](\d{3}))+(?!\d)/g, (m) => m.replace(/[.,،٬ ]/g, ""))
    .replace(/(\d)(k|الف|الاف)/g, "$1 $2");
  const toks = prepared.split(/[\s،,؛;:!؟?()«»"'\-–—/]+/).filter(Boolean);
  const out: number[] = [];
  let run: string[] = [];
  const flush = () => {
    if (run.length > 0) {
      const v = phraseValue(run);
      if (v != null) out.push(v);
    }
    run = [];
  };
  for (const tok of toks) {
    if (NUMBER_WORD(tok)) run.push(tok);
    else flush();
  }
  flush();
  return out;
}

/** How a period word turns an amount into a monthly one. */
function perMonth(t: string): number {
  if (/(^|\s)(بالسنه|سنويا|سنوي|بالعام|في السنه|كل سنه)(\s|$)/.test(t)) return 1 / 12;
  if (/(^|\s)(باليوم|يوميا|في اليوم|كل يوم)(\s|$)/.test(t)) return 30;
  if (/(^|\s)(بالاسبوع|اسبوعيا|في الاسبوع|كل اسبوع)(\s|$)/.test(t)) return 4.3;
  return 1;
}

/** The monthly amount in a short answer, or null. Ranges («بين 5 و 7 آلاف») give their middle. */
export function readAmount(text: string): number | null {
  const t = norm(text);
  const factor = perMonth(t);
  const range = /(?:^|\s)(?:بين|من)\s+(.+?)\s+(?:و|الى|الي|لين|ل)\s*(.+)$/.exec(t);
  if (range) {
    const [a] = numberPhrases(range[1]);
    const [b] = numberPhrases(range[2]);
    if (a != null && b != null) {
      // «بين 5 و 7 آلاف»: the thousands on the right apply to the left too.
      const left = a < 100 && b >= 1000 && /الف|الاف|k/.test(range[2]) ? a * 1000 : a;
      return Math.round(((left + b) / 2) * factor);
    }
  }
  const [first] = numberPhrases(t);
  if (first == null) return null;
  return Math.round(first * factor);
}

// ------------------------------------------------------------------ categories

const CATEGORY_WORDS: Record<CategoryKey, RegExp> = {
  dining: /^(مطعم|مطاعم|كافيه|كافيهات|كوفي|كوفيهات|قهوه|مقاهي|مقهى|ستاربكس|كافي|فطور|عشاء|غداء|اكل|اكلات|مطبخ)$/,
  groceries: /^(بقاله|بقالات|بقالتي|سوبرماركت|ماركت|سوبر|تموينات|هايبر|كارفور|دانوب|بنده|عثيم|تميمي|لولو|مقاضي|نستو|اسواق)$/,
  fuel: /^(بنزين|وقود|محطه|محطات|ساسكو|دريس|بترول|ديزل)$/,
  online: /^(اونلاين|انترنت|توصيل|تطبيقات|امازون|نون|هنقرستيشن|هنقر|جاهز|مرسول|كيتا|طلبات|شيان|الكتروني|الكترونيه|كتروني)$/,
  shopping: /^(ملابس|مول|مولات|تسوق|شوبنق|محلات|ازياء|عطور|اجهزه|الكترونيات|اكسترا|جرير)$/,
  travel: /^(طيران|تذاكر|تذكره|فندق|فنادق|حجز|حجوزات|سفر|سفريات|رحلات|رحله|خطوط|اديل|بوكنق|مسافر)$/,
  international: /^(دولي|دوليه|خارج|برا|بره|اجنبيه|دولار|يورو|سفر|سفريات)$/,
};

/** Spending categories named in a sentence — whole words and brands, not substrings. */
export function readCategories(text: string): CategoryKey[] {
  const t = norm(text);
  const ws = words(t);
  const out = new Set<CategoryKey>();
  for (const key of CATEGORY_KEYS) if (ws.some((w) => CATEGORY_WORDS[key].test(w))) out.add(key);
  // «اكل برا البيت» is eating out, not spending abroad; «برا» alone is abroad only with a place.
  if (/برا البيت|بره البيت|خارج البيت/.test(t)) {
    out.delete("international");
    out.add("dining");
  } else if (out.has("international") && !/(برا|بره|خارج)\s*(السعوديه|المملكه|البلد|الديره)|الخارج|دولي|سفر|سفريات|اجنبي|دولار|يورو/.test(t)) {
    out.delete("international");
  }
  // «تسوق اونلاين» is online shopping, not malls; «اون» needs «لاين».
  if (/تسوق ?(اونلاين|الكتروني)/.test(t) && !/ملابس|مول/.test(t)) out.delete("shopping");
  // «طيران ناس» / «السعودية طيران» are travel, not abroad.
  if (/طيران|تذاكر|فندق|فنادق|حجز/.test(t) && !/سفر|الخارج|برا|خارج|دولي/.test(t)) out.delete("international");
  return CATEGORY_KEYS.filter((k) => out.has(k));
}

/**
 * Amounts named per category in one message: «مطاعم 2000 وبنزين 500», «2000 للمطاعم، 500 بنزين».
 * A clause closes once it has a category and a number; only clauses naming exactly one category count.
 */
export function readCategoryAmounts(text: string): Partial<Record<CategoryKey, number>> {
  const t = norm(text);
  const isCat = (tok: string) => words(tok).some((w) => CATEGORY_KEYS.some((k) => CATEGORY_WORDS[k].test(w)));
  const clauses: string[][] = [];
  let cur: string[] = [];
  let hasCat = false;
  let hasNum = false;
  let prevNum = false;
  for (const tok of t.split(/[\s،,؛;]+/).filter(Boolean)) {
    const cat = isCat(tok);
    const num = NUMBER_WORD(tok);
    if (hasCat && hasNum && (cat || (num && !prevNum))) {
      clauses.push(cur);
      cur = [];
      hasCat = false;
      hasNum = false;
    }
    cur.push(tok);
    hasCat ||= cat;
    hasNum ||= num;
    prevNum = num;
  }
  if (cur.length > 0) clauses.push(cur);
  const out: Partial<Record<CategoryKey, number>> = {};
  for (const c of clauses) {
    const line = c.join(" ");
    let cats = readCategories(line);
    // «سفر» names both travel and abroad; an amount next to it is travel spend.
    if (cats.length === 2 && cats.includes("travel") && cats.includes("international")) cats = ["travel"];
    const amount = readAmount(line);
    if (cats.length === 1 && amount != null && amount > 0) out[cats[0]] = (out[cats[0]] ?? 0) + amount;
  }
  return out;
}

// ------------------------------------------------------------------ reward wanted

/** The reward the visitor wants, from whole words only («جميل» is not «ميل», «فلوس» is not «لو»). */
export function readPreference(text: string): Preference | null {
  const t = norm(text);
  const ws = words(t);
  // Asking what a point is worth is a question, not a choice.
  if (/قيمه النقطه|كم تسوي|كم تساوي|وش تسوي|وش قيمه/.test(t)) return null;
  if (/(اعلي|اعلى) قيمه|اللي يرجع اكثر|ما يفرق|مايفرق|ما تفرق|مو مهم|موب مهم|اي شي|ايشي|اي حاجه|الافضل|اختار انت|انت اختار/.test(t)) return "best";
  if (ws.some((w) => /^(كاش|كاشباك|كاش_باك|cashback|cash|استرداد|نقدي|نقديه|فلوس)$/.test(w)) || /كاش ?باك|cash ?back/.test(t)) return "cash";
  if (ws.some((w) => /^(ميل|اميال|ميلز|miles|mile|الفرسان|فرسان|طيران|سكاي|افيوس|avios|skywards)$/.test(w))) return "miles";
  if (ws.some((w) => /^(نقاط|نقطه|points|point|بوينتس)$/.test(w))) return "points";
  return null;
}

// ------------------------------------------------------------------ conditions on the cards

const NEG = "(?:مو لازم|موب لازم|مب لازم|مو شرط|مو ضروري|ما يهم|مايهم|ما تهم|مو مهم|عادي|ما ابي|ولو|حتى لو|ما يحتاج|مايحتاج|لا تشترط)";
const NO_FEE = "(?:مجاني|مجانيه|ببلاش|بلاش رسوم|بدون رسوم|بلا رسوم|ما فيها رسوم|مافيها رسوم|ما عليها رسوم|ماعليها رسوم|رسومها صفر|رسوم صفر|بدون اشتراك|مدى الحياه)";
const ISLAMIC = "(?:اسلاميه|اسلامي|شرعيه|شرعي|متوافقه مع الشريعه|متوافق مع الشريعه|حلال|بدون ربا|ما فيها ربا|ربويه|فوايد ربويه|فوائد ربويه)";

export interface Constraints {
  /** true = only cards with no annual fee; false = the visitor lifted that condition. */
  noFee?: boolean;
  islamicOnly?: boolean;
  walletSize?: 1 | 2 | 3;
  groups?: GroupKey[][];
}

/**
 * «وحدة للمطاعم والبقالة ووحدة للسفر» → [[dining, groceries], [travel, international]]: the categories the
 * visitor wants on each card. Only returned when at least two cards get their own categories.
 */
export function readGroups(text: string): GroupKey[][] | undefined {
  const t = norm(text);
  const parts = t.split(/(?:^|\s)(?:و?واحده|و?وحده|و?بطاقه(?!تين)|و?الثانيه|و?ثانيه|و?الثالثه|و?ثالثه|و?الاولى|و?الاولي|و?الاول)(?=\s|$)/).slice(1);
  const groups = parts
    .map((part) => {
      const cats = new Set<GroupKey>(readCategories(part));
      // «ووحدة للباقي»: everything not named for another card.
      if (/الباقي|باقي|كل شي ثاني|الثاني كله|البقيه/.test(part)) cats.add("other");
      if (/سفر|سفريات/.test(part)) {
        cats.add("travel");
        cats.add("international");
      }
      return [...cats];
    })
    .filter((g) => g.length > 0);
  const seen = new Set<string>();
  const clean = groups.map((g) => g.filter((c) => !seen.has(c) && (seen.add(c), true))).filter((g) => g.length > 0);
  return clean.length >= 2 ? clean.slice(0, 3) : undefined;
}

/** Conditions the visitor puts on the cards; a negated condition comes back as `false` (lift it). */
export function readConstraints(text: string): Constraints {
  const t = norm(text);
  const out: Constraints = {};
  const near = (what: string) => new RegExp(`${NEG}\\s*(?:\\S+\\s+){0,2}?${what}`).test(t);
  // Negated first: «مو لازم إسلامية», «عادي فيها رسوم», «ولو فيها رسوم».
  if (near(ISLAMIC)) out.islamicOnly = false;
  if (near(NO_FEE) || /(عادي|ما يهم|مايهم|ولو|حتى لو) ?(فيها|عليها)? ?رسوم/.test(t)) out.noFee = false;
  const asking = isQuestion(text);
  // «السنة الأولى مجانية؟» asks about the first-year waiver; it is not a request for no-fee cards.
  const firstYear = /(السنه الاولى|اول سنه|السنه الاولي)\s*(مجاني|ببلاش|بدون رسوم)/.test(t);
  if (out.noFee === undefined && !asking && !firstYear && new RegExp(NO_FEE).test(t)) out.noFee = true;
  if (out.islamicOnly === undefined && !asking && new RegExp(ISLAMIC).test(t)) out.islamicOnly = true;

  if (asking) return out;
  // «عندي 3 بطاقات حاليا»: describing the visitor's own cards, not a request.
  const describing = /(^|\s)(عندي|معي|حاليا|حالياً|احمل)(\s|$)/.test(t) && !REQUEST_VERB.test(t);
  if (!describing) {
    if (/ما ابي (اكثر من|غير) (بطاقه|وحده)|(بطاقه|وحده) (بس|فقط)|(بس|فقط) (بطاقه|وحده)|بطاقه وحده|وحده تكفي/.test(t)) out.walletSize = 1;
    else if (/(ثلاث|ثلاثه|3) ?(بطاقات|بطايق)/.test(t)) out.walletSize = 3;
    else if (/بطاقتين|ثنتين|اثنتين|(^|\s)(اكثر من بطاقه|اكثر من وحده)/.test(t) && !/ما ابي (اكثر|بطاقتين)/.test(t)) out.walletSize = 2;
    const groups = readGroups(text);
    if (groups) {
      out.groups = groups;
      out.walletSize = groups.length as 2 | 3;
    }
  }
  return out;
}
