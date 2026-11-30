import { foldName, type CatKey } from "./my-wallet";

/**
 * «وين بتدفع؟» (26 Nov 2026): at the till he types where he is («بنده», «نون», «مطعم») and reads which of his own
 * cards to pay with. This file only turns what he typed into a kind of spending; the card and its rate are the
 * engine's own answer for his wallet (the `guide` of /api/advisor/holdings), never worked out here.
 *
 * The words are the ones the advisor already reads on the server (api-server/src/lib/advisor/reader.ts,
 * CATEGORY_WORDS), with a few of the same names in Latin letters. A name puts a place in a kind of spending as a
 * shopper would; the bank decides how it classifies each merchant, and the answer says so.
 */
export const PLACE_WORDS: Record<CatKey, string[]> = {
  dining: ["مطعم", "مطاعم", "كافيه", "كافيهات", "كوفي", "قهوه", "مقهى", "مقاهي", "ستاربكس", "فطور", "غداء", "عشاء", "starbucks"],
  groceries: ["بقاله", "بقالات", "سوبرماركت", "ماركت", "تموينات", "هايبر", "مقاضي", "كارفور", "دانوب", "بنده", "عثيم", "تميمي", "لولو", "نستو", "panda", "danube", "carrefour", "lulu", "tamimi", "othaim", "nesto"],
  fuel: ["بنزين", "وقود", "محطه", "محطات", "بترول", "ديزل", "ساسكو", "دريس", "sasco", "aldrees"],
  online: ["اونلاين", "توصيل", "تطبيقات", "امازون", "نون", "هنقرستيشن", "هنقر", "جاهز", "مرسول", "كيتا", "طلبات", "شيان", "amazon", "noon", "hungerstation", "jahez", "mrsool", "keeta", "shein"],
  shopping: ["ملابس", "مول", "مولات", "تسوق", "ازياء", "عطور", "اجهزه", "الكترونيات", "اكسترا", "جرير", "extra", "jarir"],
  travel: ["طيران", "تذاكر", "تذكره", "فندق", "فنادق", "حجز", "حجوزات", "سفر", "رحله", "رحلات", "خطوط", "اديل", "بوكنق", "booking", "flight", "hotel"],
  international: ["دولي", "دوليه", "دولار", "يورو"],
};

/** The order a tie is settled in: a brand under two kinds does not exist in the lists, so this only fixes the walk. */
const ORDER: CatKey[] = ["groceries", "fuel", "dining", "online", "shopping", "travel", "international"];

/** The least he must type before a name is read: two letters. */
export const PLACE_MIN = 2;

const bare = (w: string): string => (w.startsWith("ال") && w.length > 3 ? w.slice(2) : w);
/** Each typed word as written and without «ال»: «الكترونيات» is a word of its own, «الدانوب» is «دانوب». */
const wordsOf = (raw: string): string[] => [...new Set(foldName(raw).split(/[\s،,.\-_/]+/).filter(Boolean).flatMap((w) => [w, bare(w)]))];

/**
 * The kind of spending a typed place belongs to, or null. A whole word wins over the start of one, so «بنده» is
 * read at once and «بند» while he is still typing. «برا السعودية» and «خارج السعودية» are spending abroad.
 *
 * `typing` is for the box he is still writing in. A name that is already whole (a shop on a bank's message or a
 * statement) is read by whole words only: there «AL» is a word of half the shops in the country, and as the start
 * of «aldrees» it made each of them a petrol station (30 Nov 2026, found on a real statement).
 */
export function placeCategory(raw: string, typing = true): CatKey | null {
  const folded = foldName(raw);
  if (folded.replace(/\s+/g, "").length < PLACE_MIN) return null;
  if (/(برا|بره|خارج)\s*(السعوديه|المملكه|البلد)/.test(folded)) return "international";
  const typed = wordsOf(raw);
  for (const cat of ORDER) if (typed.some((t) => PLACE_WORDS[cat].includes(t))) return cat;
  if (!typing) return null;
  // Still typing: the start of exactly one kind's name.
  const starts = ORDER.filter((cat) => typed.some((t) => t.length >= PLACE_MIN && PLACE_WORDS[cat].some((w) => w.startsWith(t))));
  return starts.length === 1 ? starts[0] : null;
}

/** Does a store's name or address carry what he typed? */
export function storeMatches(raw: string, nameAr: string, slug: string): boolean {
  const q = foldName(raw);
  if (q.replace(/\s+/g, "").length < PLACE_MIN) return false;
  const name = foldName(nameAr);
  return name.includes(q) || bare(name).includes(bare(q)) || slug.toLowerCase().includes(raw.trim().toLowerCase());
}
