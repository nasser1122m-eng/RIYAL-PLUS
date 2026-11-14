/**
 * «ريال بلس» — answers about any card in the catalogue, not only the three on screen.
 *
 * A question is read without a language model: which banks, cards and programmes it names, and what it
 * asks about (FX fees, lounges, annual fee, welcome offer, the best card for something, what a balance of
 * miles or points is worth). The cards that answer it are picked from the whole catalogue, each fact is
 * copied from the card's record, and every figure that needs arithmetic is worked out here. The result
 * carries a ready answer in Arabic, the facts it rests on (for the model to rephrase, under the number
 * guard) and the cards and sources to show under it.
 *
 * Every «أفضل» states how it was ranked. Salary and approval are never discussed.
 */
import type { CreditCard } from "@workspace/api-zod";
import type { ScorableCard } from "../scoring";
import { extractNumbers } from "../../ai/llm";
import { ALFURSAN_SOURCES, ALFURSAN_ZONES, alfursanOptions, alfursanZone } from "./awards";
import { MILE_VALUE_HIGH_SAR, MILE_VALUE_SAR, POINTS_PROGRAMS, pointsProgramFor, pointsValue, type PointsProgramFacts } from "./programs";
import { norm, readAmount, readCategories, readConstraints, type CategoryKey } from "./reader";
import { advise, CATEGORY_AR, rewardKind, twoYearNet, type AdvisorPreference, type AdvisorSpend, type CardRewards } from "./rewards";

// ------------------------------------------------------------------ shapes

export interface KnowCatalog {
  /** Every active card, any type. */
  cards: CreditCard[];
  scorable: (c: CreditCard) => ScorableCard;
  /** Cards the calculator can rank (personal credit and charge cards). */
  isCredit: (c: CreditCard) => boolean;
}

export interface KnowContext {
  /** The visitor's own monthly spend, when they gave one. */
  spend?: AdvisorSpend | null;
}

export interface KnowCard {
  id: number;
  slug: string;
  nameAr: string;
  bankNameAr: string | null;
  imageUrl: string | null;
  imageAltAr: string | null;
  cardArtColor: string;
  isIslamic: boolean | null;
  applyUrl: string | null;
  sourceUrl: string | null;
  termsUrl: string | null;
  /** When our record of the card was last updated (ISO). */
  updatedAt: string | null;
  /** The one fact about this card that answers the question. */
  factAr: string;
}

export interface KnowSource {
  titleAr: string;
  url: string;
}

export type KnowTopic = "eligibility" | "units" | "compare" | "card" | "bank" | "abroad" | "lounge" | "welcome" | "insurance" | "value" | "redeem";

export interface KnowResult {
  topic: KnowTopic;
  /** What Rayyan says. The cards it rests on are shown under it, so it names the first and does not list them all. */
  answerAr: string;
  /** The same answer with every card written out, for the model and for places that show no cards. */
  fullAr: string;
  /** How «أفضل» / «أقل» was decided, when the answer ranks cards. */
  criterionAr: string | null;
  cards: KnowCard[];
  sources: KnowSource[];
  /** Questions that follow naturally; each stands on its own. */
  suggestions: string[];
  /** The figures used a typical spend, so the visitor's own spend would sharpen them. */
  askSpend: boolean;
  /** What the model may rephrase from, and the numbers it may say. */
  factsAr: string;
  allowed: Set<string>;
  byCard: { nameAr: string; allowed: Set<string> }[];
  /** False for answers that are pure arithmetic: the model is not asked to rephrase them. */
  phrase: boolean;
  /** The question reaches beyond the cards on screen (names a bank, a card, a programme, a trip…). */
  general: boolean;
}

// ------------------------------------------------------------------ words

const fmt = (n: number) => Math.round(n).toLocaleString("en-US");
const money = (n: number) => (Number.isInteger(n) ? fmt(n) : n.toLocaleString("en-US", { maximumFractionDigits: 2 }));
const sar = (n: number) => `${money(n)} ريال`;
const pct = (n: number) => `${Math.round(n * 100) / 100}%`;
const num = (n: number) => `${Math.round(n * 100) / 100}`;
const join = (parts: string[]) => (parts.length <= 1 ? parts.join("") : `${parts.slice(0, -1).join("، ")} و${parts[parts.length - 1]}`);
const cardsAr = (n: number) => (n === 1 ? "بطاقة وحدة" : n === 2 ? "بطاقتين" : n <= 10 ? `${n} بطاقات` : `${n} بطاقة`);
const visitsAr = (n: number) => (n === 1 ? "زيارة وحدة بالسنة" : n === 2 ? "زيارتين بالسنة" : n <= 10 ? `${n} زيارات بالسنة` : `${n} زيارة بالسنة`);
const tripsAr = (k: number) => (k === 1 ? "رحلة وحدة ذهاب وعودة" : k === 2 ? "رحلتين ذهاب وعودة" : k <= 10 ? `${k} رحلات ذهاب وعودة` : `${k} رحلة ذهاب وعودة`);

const NETWORK_AR: Record<string, string> = { visa: "فيزا", mastercard: "ماستركارد", amex: "أمريكان إكسبريس", mada: "مدى" };
const TYPE_AR: Record<string, string> = { prepaid: "مسبقة الدفع", debit: "بطاقة خصم" };

const SPLIT = /[\s،,.؛;:!؟?()«»"'“”*®™\-–—/+|]+/;
/** A word without a joined و or the article: how card names are compared. */
const bare = (w: string) => w.replace(/^و(?=...)/, "").replace(/^(بال|وال|فال|لل|ال)(?=..)/, "");
const tokens = (text: string): string[] => norm(text).split(SPLIT).filter(Boolean);

/** Words that say what kind of thing a card is, never which card. */
const GENERIC = new Set("بطاقه بطاقات ائتمانيه ائتمان فيزا ماستركارد ماستر كارد مدي بنك مصرف من مع في فيه علي الي عن او credit card cards visa mastercard the of and for bank".split(" "));
/** Ordinary words inside card names: they tell two cards apart, but nobody names a card by them. */
const WEAK = new Set("حسم شهري حد منخفض متعدده ذات فئه مميزه نقدي للاسترداد monthly low limit".split(" "));
/** One spelling for each tier, in both languages. */
const TIER_SPELLINGS: Record<string, string> = {};
for (const [tier, spellings] of Object.entries({
  platinum: "بلاتينيوم بلاتينوم بلاتينيه بلاتيني بلاتنيوم platinum",
  signature: "سيجنتشر سيجنيتشر سيغنتشر سيغنيتشر سيقنتشر سجنتشر signature",
  infinite: "انفينيت انفينت infinite",
  world: "وورلد ورلد world",
  elite: "ايليت اليت elite",
  titanium: "تيتانيوم titanium",
  gold: "ذهبيه ذهبي gold",
  silver: "فضيه فضي silver",
  classic: "كلاسيك كلاسيكيه classic",
  plus: "بلس plus",
  digital: "ديجيتال رقميه digital",
  islamic: "اسلاميه اسلامي islamic",
})) for (const w of spellings.split(" ")) TIER_SPELLINGS[w] = tier;
const canon = (w: string) => TIER_SPELLINGS[w] ?? w;
/** Tier words: they narrow a bank's cards, but never name a card on their own. */
const TIER = new Set(Object.values(TIER_SPELLINGS));
/** Words of card names that are also what people ask about. */
const TOPICAL = new Set(
  "كاش باك كاشباك cashback cash back استرداد نقاط نقطه اميال ميل سفر مسافر ترافل travel تسوق اونلاين مطاعم بنزين مكافات مكافاه مكافاتي عملات عمله اكثر لك عالم مطار فرسان alfursan rewards طيران ناس خطوط جويه امارات emirates اقساط aqsat".split(" "),
);

interface BankRule {
  slug: RegExp;
  q: RegExp;
}
/** How people name each bank. Short names that are also ordinary words need «بنك» or «بطاقة» beside them. */
const BANK_RULES: BankRule[] = [
  { slug: /rajhi/, q: /راجحي|rajhi/ },
  { slug: /alinmapay/, q: /انماء باي|alinma ?pay/ },
  { slug: /^alinma$/, q: /انماء(?! باي)|alinma(?! ?pay)/ },
  { slug: /^anb$/, q: /(^|\s)(العربي|للعربي|بالعربي)(\s|$)|عربي الوطني|\banb\b/ },
  { slug: /riyad/, q: /(بنك|بطاقه|بطاقات|مصرف) الرياض|riyad bank/ },
  { slug: /bsf/, q: /فرنسي|\bbsf\b|fransi/ },
  { slug: /jazira/, q: /الجزيره|jazira/ },
  { slug: /^sab$/, q: /(^|\s)ساب(\s|$)|\bsab\b|السعودي الاول|(بنك|بطاقه|بطاقات) الاول(\s|$)|awwal/ },
  { slug: /albilad/, q: /(بنك|بطاقه|بطاقات|مصرف) البلاد|albilad/ },
  { slug: /^snb$/, q: /الاهلي|\bsnb\b|\bncb\b|سامبا/ },
  { slug: /saib/, q: /السعودي للاستثمار|\bsaib\b|بنك الاستثمار/ },
  { slug: /stc/, q: /stc|اس تي سي/ },
  { slug: /amex/, q: /امريكان|اكسبريس|amex|american express|امكس/ },
  { slug: /enbd/, q: /الامارات دبي|enbd|بنك الامارات/ },
  { slug: /^gib$/, q: /الخليج الدولي|\bgib\b|(^|\s)ميم(\s|$)|meem/ },
  { slug: /mobily/, q: /موبايلي/ },
  { slug: /urpay/, q: /urpay|يور ?باي/ },
  { slug: /tiqmo/, q: /tiqmo|تيكمو/ },
  { slug: /barq/, q: /barq|(^|\s)برق(\s|$)/ },
  { slug: /d360/, q: /d360|دي ?360/ },
  { slug: /sifi/, q: /sifi|ساي ?فاي/ },
];

const MILES_PROGRAMS = [
  { key: "alfursan", nameAr: "الفرسان", q: /فرسان|fursan|الخطوط السعوديه|saudia/, card: /fursan|فرسان|saudia/i },
  { key: "nasmiles", nameAr: "ناس مايلز", q: /ناس ?مايلز|nasmiles|طيران ناس|فلاي ?ناس|flynas/, card: /nasmiles|طيران ناس/i },
  { key: "skywards", nameAr: "سكاي واردز", q: /سكاي ?واردز|skywards|طيران الامارات/, card: /skywards/i },
  { key: "avios", nameAr: "أفيوس", q: /افيوس|avios|القطريه|qatar/, card: /avios|qatar/i },
] as const;
type MilesProgram = (typeof MILES_PROGRAMS)[number];

/** Places outside Saudi Arabia, as whole words. */
const PLACES = new Set(
  "لندن بريطانيا دبي ابوظبي الامارات تركيا اسطنبول طرابزون مصر القاهره شرم باريس فرنسا امريكا نيويورك اوروبا ماليزيا كوالالمبور جورجيا تبليسي تايلند بانكوك اندونيسيا بالي المالديف البحرين الكويت قطر الدوحه مسقط الاردن المغرب اسبانيا ايطاليا روما المانيا سويسرا اذربيجان باكو البوسنه الهند اليابان طوكيو الصين كوريا سنغافوره روسيا موسكو استراليا كندا".split(" "),
);
const TRIP = new Set("مسافر اسافر بسافر سافرت نسافر سفره سفرتي رحلتي سياحه مبتعث ابتعاث".split(" "));
const OUTSIDE = /(^|\s)(برا|بره|بالخارج|الخارج|للخارج|دولي|دوليه|الدوليه|دوليا)(\s|$)|خارج (السعوديه|المملكه|البلد)/;
const FX = /رسوم (ال)?(عمله|عملات|تحويل|صرف)|تحويل (ال)?عمل|(عمله|عملات) اجنبي|فرق (ال)?عمله|foreign|(^|\s)fx(\s|$)/;
const GENERAL =
  /(افضل|احسن|انسب|اقوي|ارخص|اعلي) (بطاقه|بطاقات|وحده|كرت|كاش|عرض)|اي بطاقه|وش البطاقه|ايش البطاقه|بطاقه (فيها|بدون|تعطي|ترجع|تجمع|مجانيه|اسلاميه)|بطاقات (فيها|بدون|ال)|في السوق|كل البطاقات|غيرها|غير هذي|بطاقه ثانيه|فيه بطاقه|في بطاقه/;

// ------------------------------------------------------------------ index of the catalogue

interface Index {
  banks: { id: number; nameAr: string; shortAr: string; q: RegExp | null; alias: string | null }[];
  /** Per card: words that name it on their own, and words that only narrow a bank's cards. */
  names: Map<number, { distinct: string[]; soft: string[]; full: string; size: number }>;
}
const indexes = new WeakMap<CreditCard[], Index>();

function indexOf(cards: CreditCard[]): Index {
  const hit = indexes.get(cards);
  if (hit) return hit;
  const banks = new Map<number, Index["banks"][number]>();
  for (const c of cards) {
    const b = c.bank;
    if (banks.has(b.id)) continue;
    const rule = BANK_RULES.find((r) => r.slug.test(b.slug));
    const short = norm(b.shortNameAr ?? b.nameAr);
    banks.set(b.id, { id: b.id, nameAr: b.nameAr, shortAr: b.shortNameAr ?? b.nameAr, q: rule?.q ?? null, alias: rule ? null : short.length >= 4 ? short : null });
  }
  const bankWords = new Set<string>();
  for (const b of banks.values()) for (const w of tokens(`${b.nameAr} ${b.shortAr}`)) bankWords.add(bare(w));
  const raw = new Map<number, string[]>();
  const freq = new Map<string, number>();
  for (const c of cards) {
    const ws = [...new Set(tokens(`${c.nameAr} ${c.nameEn ?? ""}`).map((w) => canon(bare(w))).filter((w) => w.length >= 3 && !GENERIC.has(w)))];
    raw.set(c.id, ws);
    for (const w of ws) freq.set(w, (freq.get(w) ?? 0) + 1);
  }
  const names: Index["names"] = new Map();
  for (const c of cards) {
    const ws = raw.get(c.id)!;
    const soft = ws.filter((w) => TIER.has(w) || TOPICAL.has(w) || bankWords.has(w) || (freq.get(w) ?? 0) > 6);
    // The Arabic name alone says how much of the card a question left unnamed.
    const size = new Set(tokens(c.nameAr).map((w) => canon(bare(w))).filter((w) => w.length >= 3 && !GENERIC.has(w) && !bankWords.has(w))).size;
    names.set(c.id, { distinct: ws.filter((w) => !soft.includes(w) && !WEAK.has(w)), soft, full: norm(c.nameAr), size });
  }
  const out = { banks: [...banks.values()], names };
  indexes.set(cards, out);
  return out;
}

/** The words that name cards on their own, for review and tests. */
export function distinctiveWords(cards: CreditCard[]): string[] {
  return [...new Set([...indexOf(cards).names.values()].flatMap((n) => n.distinct))].sort();
}

// ------------------------------------------------------------------ reading the question

type Want = "fx" | "abroad" | "lounge" | "fee" | "noFee" | "islamic" | "welcome" | "cash" | "miles" | "points" | "insurance" | "best" | "redeem" | "eligibility";

interface Understood {
  q: string;
  words: Set<string>;
  bankIds: Set<number>;
  named: CreditCard[];
  miles: MilesProgram | null;
  points: PointsProgramFacts | null;
  units: { n: number; kind: "miles" | "points" } | null;
  category: CategoryKey | null;
  /** A riyal amount the visitor plans to spend abroad. */
  abroadSpend: number | null;
  wants: Record<Want, boolean>;
  general: boolean;
}

function readUnits(q: string, raw: string, said: (...ws: string[]) => boolean): Understood["units"] {
  const m = /(\d+(?:\.\d+)?)\s*(الف|الاف|k)?\s*(ميل|اميال|نقطه|نقاط|نقط)(?=\s|$)/.exec(q);
  if (m) return { n: Number(m[1]) * (m[2] ? 1000 : 1), kind: /ميل|اميال/.test(m[3]) ? "miles" : "points" };
  const unit = said("ميل", "اميال") ? "miles" : said("نقطه", "نقاط") ? "points" : null;
  // «خمسين ألف ميل»: a spoken number beside the unit, not a spend.
  if (unit && !/(صرفي|اصرف|مصروفي|ريال)/.test(q)) {
    const n = readAmount(raw);
    if (n != null && n >= 100) return { n, kind: unit };
  }
  return null;
}

function understand(question: string, catalog: KnowCatalog): Understood {
  // Punctuation would glue itself to the last word («برا؟»); a dot stays only inside a number.
  const q = norm(question)
    .replace(/[؟?!،,؛;:«»"()]/g, " ")
    .replace(/(?<!\d)\.|\.(?!\d)/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const has = (re: RegExp) => re.test(q);
  const ix = indexOf(catalog.cards);
  /** Words as written, minus a joined و/ف and a joined ب/ل: «للندن» → «لندن». The article stays. */
  const words = new Set<string>();
  /** The same words without the article, for card names. */
  const nameWords = new Set<string>();
  for (const w of q.split(SPLIT).filter(Boolean)) {
    for (const f of [w, w.replace(/^[وف](?=...)/, ""), w.replace(/^[وف]?[بل](?=...)/, "")]) words.add(f);
    nameWords.add(w);
    nameWords.add(canon(bare(w)));
  }

  /** A whole word of the question, with or without the article. */
  const said = (...ws: string[]) => ws.some((w) => nameWords.has(w));
  const best = has(/افضل|احسن|انسب|اقوي|اعلي|ارخص|تنصح|تنصحني|وش اخذ|ايش اخذ|اختار/);
  const bankIds = new Set<number>();
  for (const b of ix.banks) if (b.q ? b.q.test(q) : b.alias != null && q.includes(b.alias)) bankIds.add(b.id);

  // Cards named: a distinctive word of the name anywhere, or (with the bank named) the tier or product word.
  // «أفضل كاش باك من الراجحي» asks for a ranking, so product words do not pick cards there.
  const score = (c: CreditCard) => {
    const n = ix.names.get(c.id)!;
    if (n.full.length >= 10 && q.includes(n.full)) return 20;
    const d = n.distinct.filter((w) => nameWords.has(w)).length;
    const s = n.soft.filter((w) => nameWords.has(w) && (TIER.has(w) || (!best && TOPICAL.has(w)))).length;
    if (d + s === 0 || (d === 0 && !bankIds.has(c.bank.id))) return 0;
    // Of two cards that match the same words, the one with less left unnamed is the one meant.
    return d * 3 + s + Math.min(1, (d + s) / Math.max(1, n.size)) / 2;
  };
  const scored = catalog.cards.map((c) => ({ c, s: score(c) })).filter((x) => x.s > 0);
  const named: CreditCard[] = [];
  // The best matches inside each named bank, then the best matches by name alone.
  for (const id of bankIds) {
    const mine = scored.filter((x) => x.c.bank.id === id);
    const top = Math.max(0, ...mine.map((x) => x.s));
    for (const x of mine) if (top - x.s < 0.01) named.push(x.c);
  }
  const others = scored.filter((x) => !bankIds.has(x.c.bank.id) && x.s >= 3);
  const topOther = Math.max(0, ...others.map((x) => x.s));
  for (const x of others) if (topOther - x.s < 0.01) named.push(x.c);

  const miles = MILES_PROGRAMS.find((p) => p.q.test(q)) ?? null;
  const units = readUnits(q, question, said);
  const aboutPoints = said("نقطه", "نقاط", "نقط", "بوينتس", "points") || units?.kind === "points";
  let points: PointsProgramFacts | null = null;
  if (aboutPoints) {
    points = POINTS_PROGRAMS.find((p) => p.match.test(question) || p.match.test(q)) ?? null;
    // «10 آلاف نقطة في الأهلي»: the bank's own programme.
    if (!points && bankIds.size > 0) {
      const card = catalog.cards.find((c) => bankIds.has(c.bank.id) && c.pointsProgram);
      points = card ? pointsProgramFor(card.pointsProgram, card.nameAr) : null;
    }
  }

  const cats = readCategories(question);
  const place = [...words].some((w) => PLACES.has(w));
  // «للسفر» with no booking named is about travelling, not about buying tickets.
  const booking = has(/طيران|تذاكر|تذكره|فندق|فنادق|حجز|حجوزات/);
  const trip = [...words].some((w) => TRIP.has(w)) || (said("سفر") && !booking);
  const outside = has(OUTSIDE);
  const fx = has(FX) || (outside && has(/رسوم|عموله|نسبه/));
  const abroad = fx || outside || place || trip || cats.includes("international");
  const constraints = readConstraints(question);
  const amount = abroad && !units ? readAmount(question) : null;
  const wants: Understood["wants"] = {
    fx,
    abroad,
    lounge: has(/صالات|صاله|لاونج|lounge/),
    fee: !fx && has(/رسوم|رسومها|سنويه|كم تكلف|كم سعر|بكم/),
    noFee: constraints.noFee === true,
    islamic: constraints.islamicOnly === true || has(/اسلامي|شرعي|متوافق|حلال/),
    welcome: has(/ترحيب|بونص|bonus|هديه التسجيل/),
    cash: has(/كاش ?باك|cash ?back|استرداد نقدي|استرجاع نقدي|(^|\s)كاش(\s|$)/),
    miles: said("ميل", "اميال", "ميلز", "miles") || miles != null,
    points: aboutPoints,
    insurance: has(/تامين/),
    best,
    redeem: has(/وين اروح|استبدل|استبدال|استخدم|استفيد|تسوي|تساوي|قيمتها|كم تجيب|توديني|تكفي|تكفيني|اصرف (ال)?(نقاط|اميال)/),
    eligibility: has(/راتب|رواتب|يقبلون|يقبلوني|ينقبل|اهليه|شروط القبول|(^|\s)سمه(\s|$)|سجل ائتماني|تصنيف ائتماني|يوافقون|الموافقه/),
  };
  const category = cats.find((c) => c !== "international" && (c !== "travel" || booking)) ?? null;
  const general = bankIds.size > 0 || named.length > 0 || units != null || miles != null || place || trip || has(GENERAL) || wants.lounge || wants.eligibility || fx;
  return { q, words, bankIds, named: named.slice(0, 4), miles, points, units, category, abroadSpend: amount != null && amount >= 100 ? amount : null, wants, general };
}

// ------------------------------------------------------------------ card facts

const bankAr = (c: CreditCard) => c.bank.shortNameAr ?? c.bank.nameAr;
const title = (c: CreditCard) => `«${c.nameAr}» من ${bankAr(c)}`;

function feeAr(c: CreditCard): string {
  if (c.annualFee == null) return "رسومها السنوية غير معلنة";
  if (c.annualFee === 0) return "بدون رسوم سنوية";
  return `رسومها السنوية ${sar(c.annualFee)}${c.firstYearFree ? " وأول سنة مجانية" : ""}`;
}
const fxAr = (c: CreditCard) =>
  c.foreignTxFee == null ? "رسوم العملة الأجنبية غير معلنة" : c.foreignTxFee === 0 ? "بدون رسوم عملة أجنبية" : `رسوم العملة الأجنبية ${pct(c.foreignTxFee)}`;
const loungeAr = (c: CreditCard) => (c.loungeAccess ? `فيها دخول صالات المطارات${c.loungeVisitsPerYear ? ` (${visitsAr(c.loungeVisitsPerYear)})` : ""}` : "ما فيها دخول صالات");

function rewardAr(c: CreditCard, catalog: KnowCatalog): string {
  const kind = catalog.isCredit(c) ? rewardKind(catalog.scorable(c)) : null;
  if (kind === "cash") return c.cashbackRate ? `كاش باك ${pct(c.cashbackRate)}` : "كاش باك";
  if (kind === "miles") return `تجمع أميال ${c.milesProgram}${c.milesPerRiyal ? ` (${num(c.milesPerRiyal)} ميل لكل ريال)` : ""}`;
  if (kind === "points") return `تجمع نقاط ${c.pointsProgram ?? ""}${c.pointsPerRiyal ? ` (${num(c.pointsPerRiyal)} نقطة لكل ريال)` : ""}`.trim();
  return "ما لها برنامج مكافآت منشور عندنا";
}

/** Everything Rayyan may say about one card, on one line. */
function factLine(c: CreditCard, catalog: KnowCatalog, extra: string[] = []): string {
  const parts = [
    TYPE_AR[c.cardType as string] ?? null,
    rewardAr(c, catalog),
    feeAr(c),
    fxAr(c),
    loungeAr(c),
    c.isIslamic ? "متوافقة مع الشريعة" : null,
    c.network ? `شبكتها ${NETWORK_AR[c.network] ?? c.network}` : null,
    c.welcomeBonusAr ? `العرض الترحيبي: ${c.welcomeBonusAr.trim().slice(0, 180)}` : null,
    c.travelBenefitsAr.length > 0 ? `مزايا السفر: ${c.travelBenefitsAr.slice(0, 2).join("، ").slice(0, 200)}` : null,
    c.insuranceBenefitsAr.length > 0 ? `التأمين: ${c.insuranceBenefitsAr.slice(0, 2).join("، ").slice(0, 160)}` : null,
    ...extra,
  ].filter(Boolean);
  return `${title(c)}: ${parts.join("؛ ")}.`;
}

function view(c: CreditCard, factAr: string): KnowCard {
  const updated = (c as CreditCard & { updatedAt?: string | Date | null }).updatedAt;
  return {
    id: c.id,
    slug: c.slug,
    nameAr: c.nameAr,
    bankNameAr: c.bank.nameAr,
    imageUrl: c.imageUrl,
    imageAltAr: c.imageAltAr,
    cardArtColor: c.cardArtColor,
    isIslamic: c.isIslamic,
    applyUrl: c.applyUrl ?? null,
    sourceUrl: c.sourceUrl ?? null,
    termsUrl: c.termsUrl ?? null,
    updatedAt: updated ? new Date(updated).toISOString() : null,
    factAr,
  };
}

// ------------------------------------------------------------------ ranking by value

const NO_SPEND = { dining: 0, groceries: 0, fuel: 0, online: 0, shopping: 0, travel: 0, international: 0 };
/** The usual mix inside Saudi Arabia, used only when the visitor gave no spend; always named in the answer. */
const TYPICAL: AdvisorSpend = { monthlyTotal: 5000, dining: 750, groceries: 1000, fuel: 400, online: 600, shopping: 600, travel: 0, international: 0 };
const CATEGORY_DEFAULT = 2000;

interface Basis {
  spend: AdvisorSpend;
  /** «صرفك 8,000 ريال بالشهر» / «صرف 2,000 ريال بالشهر على المطاعم». */
  ar: string;
  own: boolean;
}

function basisFor(ctx: KnowContext, category: CategoryKey | null): Basis {
  const own = ctx.spend && ctx.spend.monthlyTotal > 0 ? ctx.spend : null;
  if (category) {
    const mine = own?.[category] ?? 0;
    const amount = mine > 0 ? mine : CATEGORY_DEFAULT;
    return { spend: { ...NO_SPEND, monthlyTotal: amount, [category]: amount }, ar: `${mine > 0 ? "صرفك" : "صرف"} ${sar(amount)} بالشهر على ${CATEGORY_AR[category]}`, own: mine > 0 };
  }
  if (own) return { spend: own, ar: `صرفك ${sar(own.monthlyTotal)} بالشهر`, own: true };
  return { spend: TYPICAL, ar: `صرف ${sar(TYPICAL.monthlyTotal)} بالشهر متوزّع على المصاريف المعتادة داخل السعودية`, own: false };
}

function ranked(catalog: KnowCatalog, pool: CreditCard[], spend: AdvisorSpend, pref: AdvisorPreference, limit: number) {
  const byId = new Map(pool.map((c) => [c.id, c]));
  const res = advise(pool.filter(catalog.isCredit).map(catalog.scorable), spend, pref, limit);
  return { rows: res.picks.map((r) => ({ card: byId.get(r.cardId)!, r })), unvalued: res.unvaluedCount };
}

const valueAr = (r: CardRewards) => {
  const two = twoYearNet(r);
  return two >= 0 ? `يبقى لك ${sar(two)} على سنتين بعد الرسوم` : `رسومها أعلى من عائدها بـ${sar(-two)} على سنتين`;
};

// ------------------------------------------------------------------ building a result

interface Draft {
  topic: KnowTopic;
  /** What Rayyan says. */
  lines: string[];
  /** Said after the cards, when the answer is read as plain text. */
  tail?: string[];
  criterionAr?: string | null;
  cards: { card: CreditCard; factAr: string; extra?: string[] }[];
  facts?: string[];
  sources?: KnowSource[];
  suggestions?: string[];
  askSpend?: boolean;
  phrase?: boolean;
}

function finish(d: Draft, u: Understood, question: string, catalog: KnowCatalog): KnowResult {
  const answerAr = [...d.lines, ...(d.tail ?? [])].filter(Boolean).join("\n");
  const listed = d.cards.map((x) => `${title(x.card)}: ${x.factAr}.`);
  const fullAr = [...d.lines, ...(d.cards.length > 1 ? listed : []), ...(d.tail ?? [])].filter(Boolean).join("\n");
  const cardFacts = d.cards.map((x) => ({ nameAr: x.card.nameAr, line: factLine(x.card, catalog, [x.factAr, ...(x.extra ?? [])]) }));
  const factsAr = [...cardFacts.map((f) => f.line), ...(d.facts ?? [])].join("\n");
  const common = new Set<string>([...extractNumbers(question), ...extractNumbers(d.criterionAr ?? ""), ...extractNumbers((d.facts ?? []).join("\n")), "1", "2", "3"]);
  const allowed = new Set<string>([...common, ...extractNumbers(factsAr), ...extractNumbers(fullAr)]);
  // A card's own numbers: its fact line, and the lines of the ready answer that name it.
  const byCard = cardFacts.map((f) => {
    const mine = fullAr.split("\n").filter((l) => l.includes(f.nameAr)).join("\n");
    return { nameAr: f.nameAr, allowed: new Set<string>([...common, ...extractNumbers(f.line), ...extractNumbers(mine)]) };
  });
  return {
    topic: d.topic,
    answerAr,
    fullAr,
    criterionAr: d.criterionAr ?? null,
    cards: d.cards.slice(0, 3).map((x) => view(x.card, x.factAr)),
    sources: d.sources ?? [],
    suggestions: d.suggestions ?? [],
    askSpend: d.askSpend === true,
    factsAr,
    allowed,
    byCard,
    phrase: d.phrase !== false && d.cards.length > 0,
    general: u.general,
  };
}

// ------------------------------------------------------------------ answers

function unitsAnswer(u: Understood): Draft {
  const { n, kind } = u.units!;
  if (kind === "miles") {
    const low = n * MILE_VALUE_SAR;
    const high = n * MILE_VALUE_HIGH_SAR;
    const lines = [`${fmt(n)} ميل قيمتها بحسبتنا من ${sar(low)} إلى ${sar(high)} لو حجزت فيها تذاكر: الأقل في السياحي والأعلى في درجة الأعمال.`];
    const sources: KnowSource[] = [];
    const alfursan = u.miles?.key === "alfursan" || (u.miles == null && /سعوديه/.test(u.q));
    if (alfursan) {
      const options = alfursanOptions(n);
      const asked = alfursanZone(u.words);
      const zone = asked && asked.key !== "domestic" ? asked : null;
      if (options.length === 0) {
        lines.push(`ما تكفي لتذكرة بأميال الفرسان الحين: أقل تذكرة داخلية سياحي ${fmt(ALFURSAN_ZONES[0].economy)} ميل للاتجاه.`);
      } else if (zone) {
        const o = options.find((x) => x.zone.key === zone.key);
        const price = `${zone.nameAr} سياحي بمستوى Reward يطلب ${fmt(zone.economy)} ميل للاتجاه`;
        lines.push(!o ? `${price}، وأميالك ما توصل.` : o.economyReturns >= 1 ? `${price}، فأميالك تكفي ${tripsAr(o.economyReturns)}.` : `${price}، فأميالك تكفي اتجاه واحد بس.`);
        if (o) lines.push(`ودرجة الأعمال ${fmt(zone.business)} ميل للاتجاه، ${o.businessOneWays >= 1 ? "وتكفيك" : "وما تكفي"}.`);
      } else {
        // The farthest zone a return trip reaches, Europe, and home.
        const reach = options.filter((o) => o.economyReturns >= 1);
        const pick = [reach[reach.length - 1], reach.find((o) => o.zone.key === "europe"), reach[0]].filter((o, i, a): o is (typeof reach)[number] => o != null && a.findIndex((x) => x?.zone.key === o.zone.key) === i);
        if (pick.length > 0)
          lines.push(`بمستوى Reward (الأرخص، ومقاعده محدودة) تكفيك سياحي: ${pick.map((o) => `${tripsAr(o.economyReturns)} ${o.zone.key === "domestic" ? o.zone.nameAr : `إلى ${o.zone.nameAr}`}`).join("، أو ")}.`);
        else lines.push(`بمستوى Reward تكفيك اتجاه واحد سياحي ${options[options.length - 1].zone.nameAr} (${fmt(options[options.length - 1].zone.economy)} ميل).`);
        const biz = [...options].reverse().find((o) => o.businessOneWays >= 1 && o.zone.key !== "domestic");
        if (biz) lines.push(`وتكفي مقعد درجة أعمال باتجاه واحد إلى ${biz.zone.nameAr} (${fmt(biz.zone.business)} ميل).`);
      }
      lines.push("مستوى Reward+ يطلب الضعف. الضرائب والرسوم تندفع كاش، وتأكد من تطبيق السعودية قبل ما تحجز.");
      sources.push(...ALFURSAN_SOURCES);
    } else {
      lines.push(u.miles ? `جدول الاستبدال في ${u.miles.nameAr} عند شركة الطيران نفسها، وما هو عندنا.` : "قل لي أميال أي برنامج (مثل الفرسان) وأقول لك وش تكفي.");
    }
    const program = alfursan ? MILES_PROGRAMS[0] : u.miles;
    return { topic: "units", lines, sources, cards: [], suggestions: program ? [`وش أفضل بطاقة تجمع أميال ${program.nameAr}؟`] : [], phrase: false };
  }
  const f = u.points;
  if (!f) return { topic: "units", lines: [`قل لي ${fmt(n)} نقطة في أي برنامج أو أي بنك (مثل «مكافأة الراجحي» أو «أكثر الإنماء») وأحسب لك كم تسوى بالريال.`], cards: [], phrase: false };
  const v = pointsValue(f);
  if (!v) return { topic: "units", lines: [`برنامج ${f.nameAr} ما ينشر كم تسوى النقطة بالريال، فما أقدر أحسب لك قيمة ${fmt(n)} نقطة.`, f.bestUseAr], cards: [], phrase: false };
  const low = n * v.lowSar;
  const high = n * v.highSar;
  const range = high > low * 1.02 ? `من ${sar(low)} (${v.lowLabelAr}) إلى ${sar(high)} (${v.highLabelAr})` : `حوالي ${sar(low)}`;
  return {
    topic: "units",
    lines: [`${fmt(n)} نقطة في ${f.nameAr} تسوى ${range}.`, f.bestUseAr],
    sources: f.sourceUrl ? [{ titleAr: `قيمة نقاط ${f.nameAr}`, url: f.sourceUrl }] : [],
    cards: [],
    phrase: false,
  };
}

function cardAnswer(c: CreditCard, u: Understood, ctx: KnowContext, catalog: KnowCatalog): Draft {
  const w = u.wants;
  const said: string[] = [];
  if (w.fx || w.abroad) said.push(`${c.network ? `شبكتها ${NETWORK_AR[c.network] ?? c.network} فتنقبل برا السعودية، و` : ""}${fxAr(c)}`);
  if (w.fee || w.noFee) said.push(feeAr(c));
  if (w.lounge) {
    const detail = c.loungeAccess ? c.travelBenefitsAr.find((t) => /صال/.test(t)) : null;
    said.push(detail ? `${loungeAr(c)}: ${detail}` : loungeAr(c));
  }
  if (w.welcome) said.push(c.welcomeBonusAr ? `عرضها الترحيبي: ${c.welcomeBonusAr.trim()}` : "ما عليها عرض ترحيبي معلن الحين");
  if (w.islamic) said.push(c.isIslamic ? "البنك يصنّفها متوافقة مع الشريعة" : "البنك ما يصنّفها إسلامية");
  if (w.insurance) said.push(c.insuranceBenefitsAr.length > 0 ? `التأمين عليها: ${c.insuranceBenefitsAr.slice(0, 3).join("، ")}` : "ما عندنا مزايا تأمين مسجّلة لها");
  const overview = said.length === 0;
  if (overview) said.push(join([rewardAr(c, catalog), feeAr(c), fxAr(c), loungeAr(c)]));
  const lines = [`${title(c)}: ${said[0]}.`, ...said.slice(1).map((s) => `${s}.`)];
  if ((w.fx || w.abroad) && u.abroadSpend != null && c.foreignTxFee != null) lines.push(`يعني على ${sar(u.abroadSpend)} برا تدفع ${sar((u.abroadSpend * c.foreignTxFee) / 100)} رسوم عملة.`);
  let askSpend = false;
  if (overview || w.best || w.cash || w.miles || w.points) {
    const b = basisFor(ctx, u.category);
    const row = ranked(catalog, [c], b.spend, "best", 1).rows[0];
    if (row) {
      lines.push(`على ${b.ar}: ${valueAr(row.r)}.`);
      askSpend = !b.own;
    }
  }
  return {
    topic: "card",
    lines,
    cards: [{ card: c, factAr: w.fx || w.abroad ? fxAr(c) : w.lounge ? loungeAr(c) : feeAr(c) }],
    suggestions: [`وش أفضل بطاقات ${bankAr(c)}؟`, w.fx || w.abroad ? "أي بطاقة أقل رسوم عملة؟" : "أي بطاقة فيها صالات مطارات؟"],
    askSpend,
  };
}

function compareAnswer(cards: CreditCard[], u: Understood, ctx: KnowContext, catalog: KnowCatalog): Draft {
  const b = basisFor(ctx, u.category);
  const rows = ranked(catalog, cards, b.spend, "best", cards.length).rows;
  const lines =
    rows.length >= 2
      ? [`على ${b.ar}: ${rows.map((x) => `«${x.card.nameAr}» ${valueAr(x.r)}`).join("، و")}.`]
      : rows.length === 1
        ? [`على ${b.ar}: «${rows[0].card.nameAr}» ${valueAr(rows[0].r)}، والباقي ما نقدر نحسب قيمته بالريال.`]
        : ["ما نقدر نحسب قيمة هالبطاقات بالريال، فهذي مواصفاتها جنب بعض:"];
  return {
    topic: "compare",
    lines,
    criterionAr: rows.length > 0 ? `المقارنة على اللي يبقى لك على سنتين بعد الرسوم، على ${b.ar}.` : null,
    cards: cards.map((c) => ({ card: c, factAr: join([rewardAr(c, catalog), feeAr(c), fxAr(c), loungeAr(c)]) })),
    askSpend: rows.length > 0 && !b.own,
  };
}

const prefOf = (u: Understood): AdvisorPreference => (u.wants.cash ? "cash" : u.wants.miles ? "miles" : u.wants.points ? "points" : "best");

/** Cards ranked by what they leave over two years, inside a pool, with the conditions the visitor named. */
function valueAnswer(pool: CreditCard[], scopeAr: string, u: Understood, ctx: KnowContext, catalog: KnowCatalog, topic: KnowTopic, leadAr = ""): Draft {
  const w = u.wants;
  let cards = pool;
  const conditions: string[] = [];
  if (w.noFee) {
    cards = cards.filter((c) => c.annualFee === 0);
    conditions.push("بدون رسوم سنوية");
  }
  if (w.islamic) {
    cards = cards.filter((c) => c.isIslamic);
    conditions.push("متوافقة مع الشريعة");
  }
  if (u.miles) {
    cards = cards.filter((c) => c.milesProgram && u.miles!.card.test(c.milesProgram));
    conditions.push(`تجمع أميال ${u.miles.nameAr}`);
  }
  const pref = prefOf(u);
  const prefAr = { cash: "كاش باك", miles: u.miles ? "" : "أميال", points: "نقاط", best: "" }[pref];
  const b = basisFor(ctx, u.category);
  const { rows, unvalued } = ranked(catalog, cards, b.spend, pref, 3);
  const what = [prefAr, ...conditions].filter(Boolean).join("، ");
  if (rows.length === 0) {
    return {
      topic,
      lines: [`ما لقيت ${scopeAr}${what ? ` (${what})` : ""} بطاقة نقدر نحسب قيمتها بالريال.${unvalued > 0 ? " بعض بطاقات النقاط بنوكها ما تنشر كم تسوى النقطة." : ""}`],
      cards: [],
      phrase: false,
    };
  }
  const top = rows[0];
  // «للمطاعم», «لحجوزات السفر».
  const forAr = u.category ? ` ${CATEGORY_AR[u.category].startsWith("ال") ? `لل${CATEGORY_AR[u.category].slice(2)}` : `ل${CATEGORY_AR[u.category]}`}` : "";
  const lead = leadAr ? `${leadAr} الأعلى منها${forAr}` : `الأعلى ${scopeAr}${forAr}`;
  return {
    topic,
    lines: [`${lead}${what ? ` (${what})` : ""}: ${title(top.card)}، ${valueAr(top.r)}${top.r.kind !== "cash" && top.r.firstYearUnits > 0 ? ` (تجمع ${fmt(top.r.firstYearUnits)} ${top.r.unitAr} أول سنة)` : ""}.`],
    criterionAr: `مرتّبة على اللي يبقى لك على سنتين بعد الرسوم، على ${b.ar}.`,
    cards: rows.map((x) => ({
      card: x.card,
      factAr: `${valueAr(x.r)}${x.r.kind !== "cash" && x.r.firstYearUnits > 0 ? `، تجمع ${fmt(x.r.firstYearUnits)} ${x.r.unitAr} أول سنة` : ""}، ${feeAr(x.card)}`,
    })),
    suggestions: w.noFee ? [] : ["وش أفضل بطاقة بدون رسوم سنوية؟"],
    askSpend: !b.own,
  };
}

interface Scope {
  /** «عندنا» / «من الراجحي». */
  from: string;
  /** «البطاقات الائتمانية عندنا» / «بطاقات الراجحي». */
  subject: string;
}

function fxAnswer(pool: CreditCard[], scope: Scope, u: Understood, topic: KnowTopic): Draft | null {
  const known = pool.filter((c) => c.foreignTxFee != null);
  if (known.length === 0) return null;
  const sorted = [...known].sort((a, b) => a.foreignTxFee! - b.foreignTxFee! || (a.annualFee ?? 1e9) - (b.annualFee ?? 1e9));
  const top = sorted.slice(0, 3);
  const count = (fee: number) => known.filter((c) => c.foreignTxFee === fee).length;
  const fees = [...new Set(known.map((c) => c.foreignTxFee!))].sort((a, b) => a - b);
  const most = [...fees].sort((a, b) => count(b) - count(a))[0];
  const lines: string[] = [];
  if (topic === "bank") {
    const nets = [...new Set(pool.map((c) => c.network).filter((n): n is NonNullable<typeof n> => n != null))];
    if (nets.length > 0 && nets.every((n) => n !== "mada")) lines.push(`${scope.subject} على شبكة ${join(nets.map((n) => NETWORK_AR[n] ?? n))}، فتنقبل برا السعودية.`);
  }
  const lowest = fees[0];
  if (fees.length === 1) lines.push(`${scope.subject} ${known.length === 1 ? "" : "كلها "}رسوم عملتها الأجنبية ${pct(lowest)}.`);
  else {
    const n = count(lowest);
    const which = n === 1 ? title(top[0]) : `${cardsAr(n)}، أقلها رسوم سنوية ${title(top[0])}`;
    lines.push(`${lowest === 0 ? `بدون رسوم عملة أجنبية ${scope.from}` : `أقل رسوم عملة أجنبية ${scope.from} ${pct(lowest)}`}: ${which} (${feeAr(top[0])}). أغلب البطاقات ${pct(most)}.`);
  }
  if (u.abroadSpend != null) {
    const cost = (fee: number) => sar((u.abroadSpend! * fee) / 100);
    lines.push(
      fees.length === 1
        ? `يعني على ${sar(u.abroadSpend)} برا تدفع ${cost(most)} رسوم عملة.`
        : `على ${sar(u.abroadSpend)} برا: بطاقة ${pct(most)} تكلّفك ${cost(most)} رسوم عملة، و«${top[0].nameAr}» ${lowest === 0 ? "ما تكلّفك شي" : `تكلّفك ${cost(lowest)}`}.`,
    );
  }
  return {
    topic,
    lines,
    tail: u.abroadSpend == null && u.wants.abroad && !u.wants.fx ? ["قل لي كم بتصرف برا تقريباً وأحسب لك الفرق بالريال."] : [],
    criterionAr: fees.length > 1 ? "مرتّبة على أقل رسوم عملة أجنبية، ثم أقل رسوم سنوية." : null,
    cards: top.map((c) => ({ card: c, factAr: `${fxAr(c)}، ${feeAr(c)}${c.loungeAccess ? "، وفيها دخول صالات المطارات" : ""}` })),
    suggestions: [u.abroadSpend == null ? "لو صرفت 10 آلاف برا كم تكلّفني رسوم العملة؟" : null, "أي بطاقة فيها صالات مطارات؟"].filter((s): s is string => s != null),
  };
}

function loungeAnswer(pool: CreditCard[], scope: Scope, topic: KnowTopic): Draft {
  const have = pool.filter((c) => c.loungeAccess);
  if (have.length === 0) return { topic, lines: [`ما عندنا ${scope.from} بطاقة مسجّل لها دخول صالات المطارات.`], cards: [], phrase: false };
  const top = [...have].sort((a, b) => (a.annualFee ?? 1e9) - (b.annualFee ?? 1e9) || (b.loungeVisitsPerYear ?? 0) - (a.loungeVisitsPerYear ?? 0)).slice(0, 3);
  return {
    topic,
    lines: [`عندنا ${cardsAr(have.length)} ${scope.from === "عندنا" ? "ائتمانية" : scope.from} فيها دخول صالات المطارات. أقلها رسوم سنوية ${title(top[0])}: ${feeAr(top[0])}${top[0].loungeVisitsPerYear ? `، ${visitsAr(top[0].loungeVisitsPerYear)}` : ""}.`],
    tail: ["عدد الزيارات والمرافقين يختلف من بطاقة لبطاقة، وتفاصيله في صفحة كل بطاقة."],
    criterionAr: "مرتّبة على أقل رسوم سنوية بين البطاقات اللي فيها دخول صالات.",
    cards: top.map((c) => ({ card: c, factAr: `${loungeAr(c)}، ${feeAr(c)}` })),
    suggestions: ["أي بطاقة أقل رسوم عملة؟"],
  };
}

function welcomeAnswer(pool: CreditCard[], scope: Scope, u: Understood, ctx: KnowContext, catalog: KnowCatalog, topic: KnowTopic): Draft {
  const b = basisFor(ctx, null);
  const { rows } = ranked(catalog, pool.filter((c) => c.welcomeBonusAr), b.spend, prefOf(u), 80);
  const worth = (r: CardRewards) => r.welcomeCashSar + (r.unitValueSar ?? 0) * r.welcomeUnits;
  const counted = rows.filter((x) => worth(x.r) > 0).sort((x, y) => worth(y.r) - worth(x.r)).slice(0, 3);
  if (counted.length === 0) return { topic, lines: [`ما لقيت ${scope.from} عرض ترحيبي يوصل شرطه على ${b.ar}.`], cards: [], phrase: false, askSpend: !b.own };
  const clause = (c: CreditCard) => c.welcomeBonusAr!.trim().split(/[،؛]/)[0].slice(0, 140);
  return {
    topic,
    lines: [`أعلى عرض ترحيبي ${scope.from} يوصل شرطه على ${b.ar}: ${title(counted[0].card)}، حسبنا منه ما يعادل ${sar(worth(counted[0].r))}.`],
    criterionAr: `مرتّبة على قيمة العرض الترحيبي بالريال، للعروض اللي يوصل شرطها على ${b.ar}.`,
    cards: counted.map((x) => ({ card: x.card, factAr: `${clause(x.card)} (حسبنا منه ما يعادل ${sar(worth(x.r))})` })),
    askSpend: !b.own,
  };
}

function insuranceAnswer(pool: CreditCard[], scope: Scope, topic: KnowTopic): Draft | null {
  const travel = (c: CreditCard) => [...c.insuranceBenefitsAr, ...c.travelBenefitsAr].find((t) => /تأمين|تامين/.test(t) && /سفر/.test(t)) ?? null;
  const have = pool.filter((c) => travel(c) != null);
  if (have.length === 0) return null;
  const top = [...have].sort((a, b) => (a.annualFee ?? 1e9) - (b.annualFee ?? 1e9)).slice(0, 3);
  return {
    topic,
    lines: [`عندنا ${cardsAr(have.length)} ${scope.from === "عندنا" ? "ائتمانية" : scope.from} مسجّل لها تأمين سفر. أقلها رسوم سنوية ${title(top[0])}: ${feeAr(top[0])}.`],
    criterionAr: "مرتّبة على أقل رسوم سنوية بين البطاقات اللي فيها تأمين سفر.",
    cards: top.map((c) => ({ card: c, factAr: `${travel(c)}، ${feeAr(c)}` })),
  };
}

// ------------------------------------------------------------------ entry

/** Answer a question from the catalogue, or null when it is not about anything Rayyan holds. */
export function know(question: string, catalog: KnowCatalog, ctx: KnowContext = {}): KnowResult | null {
  const u = understand(question, catalog);
  const w = u.wants;
  const done = (d: Draft | null) => (d ? finish(d, u, question, catalog) : null);

  if (w.eligibility) {
    return done({
      topic: "eligibility",
      lines: ["شروط القبول يحددها البنك، وريال بلس ما يدخل فيها: يحسب لك كم ترجع لك البطاقة من صرفك بس.", "الشروط المنشورة تلقاها في صفحة كل بطاقة مع رابط البنك، والقرار النهائي للبنك."],
      cards: [],
      phrase: false,
    });
  }
  if (u.units) return done(unitsAnswer(u));
  if (u.named.length >= 2) return done(compareAnswer(u.named.slice(0, 3), u, ctx, catalog));
  if (u.named.length === 1) return done(cardAnswer(u.named[0], u, ctx, catalog));

  const credit = catalog.cards.filter(catalog.isCredit);
  if (u.bankIds.size > 0) {
    // «بطاقة الراجحي» means its credit cards; prepaid and debit cards come in only when asked for, or when
    // the bank has nothing else.
    const every = catalog.cards.filter((c) => u.bankIds.has(c.bank.id));
    const creditOnly = every.filter(catalog.isCredit);
    const narrowed = creditOnly.length > 0 && creditOnly.length < every.length && !/مسبق|prepaid|شحن|(^|\s)مدي(\s|$)|خصم مباشر/.test(u.q);
    const pool = narrowed ? creditOnly : every;
    const names = join([...new Set(pool.map(bankAr))]);
    const scope: Scope = { from: `${narrowed ? "ائتمانية " : ""}من ${names}`, subject: `بطاقات ${names}${narrowed ? " الائتمانية" : ""}` };
    if (w.fx || (w.abroad && !w.best)) {
      const d = fxAnswer(pool, scope, u, "bank");
      if (d) return done(d);
    }
    if (w.lounge) return done(loungeAnswer(pool, scope, "bank"));
    if (w.welcome) return done(welcomeAnswer(pool, scope, u, ctx, catalog, "bank"));
    if (w.insurance) {
      const d = insuranceAnswer(pool, scope, "bank");
      if (d) return done(d);
    }
    const d = valueAnswer(pool, scope.from, u, ctx, catalog, "bank", `عندنا ${cardsAr(pool.length)} ${scope.from}.`);
    if (d.cards.length > 0) return done(d);
    // A bank whose cards the calculator cannot value (prepaid wallets): show them by fee instead.
    const top = [...pool].sort((a, b) => (a.annualFee ?? 1e9) - (b.annualFee ?? 1e9)).slice(0, 3);
    return done({
      topic: "bank",
      lines: [`عندنا ${cardsAr(pool.length)} ${scope.from}، وما نقدر نحسب عائدها بالريال. أقلها رسوم سنوية ${title(top[0])}: ${feeAr(top[0])}.`],
      criterionAr: "مرتّبة على أقل رسوم سنوية.",
      cards: top.map((c) => ({ card: c, factAr: join([feeAr(c), fxAr(c)]) })),
    });
  }

  if (w.redeem && (w.miles || w.points) && !w.best) {
    return done({
      topic: "redeem",
      lines: w.miles
        ? ["أعلى قيمة للأميال في تذاكر درجة الأعمال للرحلات الطويلة، وأقلها في الرحلات الداخلية القصيرة أو المشتريات.", "قل لي كم ميل عندك وفي أي برنامج، مثل «عندي 50 ألف ميل الفرسان»، وأقول لك وش تكفي."]
        : [u.points ? u.points.bestUseAr : "قيمة النقطة تختلف من بنك لبنك، وغالباً قسائم الشركاء أعلى من الكاش.", "قل لي كم نقطة عندك وفي أي بنك، مثل «عندي 20 ألف نقطة مكافأة»، وأحسب لك كم تسوى بالريال."],
      cards: [],
      phrase: false,
    });
  }
  const all: Scope = { from: "عندنا", subject: "البطاقات الائتمانية عندنا" };
  if (w.fx || (w.abroad && !u.category && !w.cash && !w.miles && !w.points && !w.lounge && !w.insurance && !w.noFee && !w.islamic)) return done(fxAnswer(credit, all, u, "abroad"));
  if (w.lounge) return done(loungeAnswer(credit, all, "lounge"));
  if (w.welcome) return done(welcomeAnswer(credit, all, u, ctx, catalog, "welcome"));
  if (w.insurance) return done(insuranceAnswer(credit, all, "insurance"));
  if (w.best || u.category || w.cash || w.miles || w.points || w.noFee || w.islamic) {
    const category = u.category ?? (w.abroad ? ("international" as CategoryKey) : null);
    return done(valueAnswer(credit, all.from, { ...u, category }, ctx, catalog, "value"));
  }
  return null;
}

/**
 * The model's wording is kept only if every number it states is one Rayyan worked out, every card it
 * quotes is in the facts, and a line about one card uses that card's numbers only.
 */
export function guardWording(text: string, r: KnowResult): boolean {
  for (const m of text.matchAll(/«([^»]{3,80})»/g)) if (!r.factsAr.includes(m[1]) && !r.fullAr.includes(m[1])) return false;
  for (const line of text.split(/\n+/)) {
    const about = r.byCard.filter((c) => line.includes(c.nameAr));
    const ok = about.length === 1 ? about[0].allowed : r.allowed;
    for (const n of extractNumbers(line)) if (!ok.has(n)) return false;
  }
  return true;
}
