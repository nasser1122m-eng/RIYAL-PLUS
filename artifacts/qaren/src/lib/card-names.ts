/**
 * A card's short name (Copywriter, 18 Nov 2026, `claude/riyal-plus-default-card-words-and-short-names-2026-11-18.md`
 * §2): the bank's short name, then the product's name, then the tier. «الراجحي بلاتينيوم», never «بلاتينيوم» alone.
 *
 * Rules, in order:
 * 1. Start with the bank's short name from the fixed list below («السعودي للاستثمار», never «الاستثمار» alone).
 * 2. Drop «بطاقة», «الائتمانية», «البطاقة», and the bank's name where the card's name repeats it.
 * 3. Keep the tier, and «مسبقة الدفع».
 * 4. Keep the network only where the bank's name for the card is the network and a tier, or where two of the bank's
 *    cards would otherwise read the same.
 * 5. Partner cards keep the partner: «الأول نون», «الأهلي UEFA Champions League».
 * Where: tiles, rows and lines. The card page's title and the compare header keep the bank's full name.
 */

/** Head of Product's fixed list of the banks' short names (with the fintechs by brand). */
export const BANK_SHORT_AR: Record<string, string> = {
  snb: "الأهلي",
  alrajhi: "الراجحي",
  sab: "الأول",
  riyad: "الرياض",
  alinma: "الإنماء",
  bsf: "الفرنسي",
  aljazira: "الجزيرة",
  albilad: "البلاد",
  anb: "العربي",
  saib: "السعودي للاستثمار",
  stcbank: "إس تي سي بنك",
  enbd: "الإمارات دبي الوطني",
  amex: "أمريكان إكسبريس",
  gib: "ميم",
  mobilypay: "موبايلي باي",
  alinmapay: "الإنماء باي",
  urpay: "urpay",
  tiqmo: "تيكمو",
  barq: "برق",
  d360: "D360",
  sifi: "ساي فاي",
};

/** Other ways a card's name may carry its own bank, dropped before the short name goes in front. */
const BANK_IN_NAME: Record<string, string[]> = {
  snb: ["البنك الأهلي", "الأهلي"],
  alrajhi: ["مصرف الراجحي", "الراجحي"],
  sab: ["الأول", "ساب"],
  riyad: ["بنك الرياض"],
  alinma: ["مصرف الإنماء", "الإنماء"],
  bsf: ["البنك السعودي الفرنسي", "الفرنسي"],
  aljazira: ["بنك الجزيرة", "الجزيرة"],
  albilad: ["بنك البلاد", "البلاد"],
  anb: ["البنك العربي الوطني", "anb", "العربي"],
  saib: ["البنك السعودي للاستثمار", "السعودي للاستثمار", "الاستثمار"],
  stcbank: ["إس تي سي بنك", "بنك إس تي سي"],
  enbd: ["الإمارات دبي الوطني"],
  amex: ["أمريكان إكسبريس"],
  gib: ["ميم"],
  mobilypay: ["موبايلي باي"],
  alinmapay: ["الإنماء باي"],
  urpay: ["urpay"],
  tiqmo: ["تيكمو"],
  barq: ["برق"],
  d360: ["حساب D360", "D360"],
  sifi: ["ساي فاي"],
};

const NETWORK = /^(فيزا|ماستركارد|ماستر|Visa|Mastercard|VISA|MasterCard)$/;
/** Words that only say the card's level, its network or that it's Islamic: a name made of these alone needs its network. */
const TIER = /^(بلاتينيوم|بلاتينوم|كلاسيك|ذهبية|فضية|سيجنتشر|سيغنتشر|سيقنتشر|سيجنيتشر|إنفينيت|انفينيت|انفينت|إنفينت|وورلد|إيليت|ايليت|تيتانيوم|الإسلامية|الاسلامية|بلس|ديجيتال|بلاك|كارد)$/;

/** Two of a bank's cards that read the same once the network is dropped (live catalogue, 18 Nov 2026). */
const KEEP_NETWORK = new Set<string>(["aljazira:مكافآتي بلاتينيوم"]);

const words = (s: string): string[] => s.split(/\s+/).filter(Boolean);

function tidy(nameAr: string): string {
  return (
    nameAr
      .replace(/[«»"*®™]/g, " ")
      .replace(/\s+من\s+(مصرف|بنك|البنك)\s+.*$/u, " ")
      // «(فيزا)», «(الاستثمار)», «(الحسم الشهري)»: the words stay, the brackets go.
      .replace(/[()]/g, " ")
      .replace(/[-–—_]/g, " ")
      .replace(/(^|\s)(لل|ال)?استرداد\s+النقدي(?=\s|$)/gu, " كاش باك ")
      .replace(/(^|\s)(بطاقات|بطاقة|البطاقة)(?=\s|$)/gu, " ")
      .replace(/(^|\s)(ال)?[اإ]ئتمانية(?=\s|$)/gu, " ")
      .replace(/(^|\s)البلاتينية(?=\s|$)/gu, " بلاتينيوم ")
      .replace(/(^|\s)الكلاسيكية(?=\s|$)/gu, " كلاسيك ")
      .replace(/(^|\s)الذهبية(?=\s|$)/gu, " ذهبية ")
      .replace(/(^|\s)الفضية(?=\s|$)/gu, " فضية ")
      .replace(/(^|\s)ماستر\s+كارد(?=\s|$)/gu, " ماستركارد ")
      .replace(/\s+/g, " ")
      .trim()
  );
}

/**
 * The short name of a card of `bankSlug`. Without a bank (or for a bank not on the list), the card's own name without
 * «بطاقة» and «الائتمانية», as before.
 */
export function cardShortName(nameAr: string, bankSlug?: string | null): string {
  let name = tidy(nameAr);
  const prefix = bankSlug ? BANK_SHORT_AR[bankSlug] : undefined;
  if (!prefix || !bankSlug) return name;
  for (const own of BANK_IN_NAME[bankSlug] ?? []) {
    name = name.replace(new RegExp(`(^|\\s)${own.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?=\\s|$)`, "gu"), " ").replace(/\s+/g, " ").trim();
  }
  let rest = words(name);
  const withoutNetwork = rest.filter((w) => !NETWORK.test(w));
  const bare = withoutNetwork.every((w) => TIER.test(w));
  if (!bare && !KEEP_NETWORK.has(`${bankSlug}:${withoutNetwork.join(" ")}`)) rest = withoutNetwork;
  if (rest.length === 0) return prefix;
  return `${prefix} ${rest.join(" ")}`;
}
