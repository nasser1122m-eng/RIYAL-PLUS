/**
 * The words of an offer tile (18 Nov 2026, release A2): Design's offer-row doc §1–2 and Head of Product's words §5.
 * Kept apart from the tile so they can be tested without a browser.
 */
import type { CreditCard } from "@workspace/api-client-react";
import type { BankOffer } from "./my-wallet";
import { BANK_SHORT_AR, cardShortName } from "./card-names";

/** Banks by the names people know them by, never one that reads as a place (Head of Product, 18 Nov 2026). */
export const OFFER_BANK_AR: Record<string, string> = {
  snb: "البنك الأهلي",
  alrajhi: "مصرف الراجحي",
  riyad: "بنك الرياض",
  sab: "البنك السعودي الأول",
  anb: "البنك العربي",
  alinma: "مصرف الإنماء",
  bsf: "البنك الفرنسي",
  aljazira: "بنك الجزيرة",
  albilad: "بنك البلاد",
  stcbank: "بنك إس تي سي",
  amex: "أمريكان إكسبريس",
};

/**
 * A bank's name as Head of Product's fixed list has it, else the bank's own full name. Never its short name, which can
 * read as a place («الرياض») or say little («العربي»). Design, 18 Nov 2026: one name for each bank on every screen.
 */
export const bankNameAr = (slug: string | null | undefined, fullNameAr: string): string => (slug ? OFFER_BANK_AR[slug] : undefined) ?? fullNameAr;

const NETWORK_AR: Record<string, string> = { visa: "فيزا", mastercard: "ماستركارد" };

/**
 * A card's short name for a tile or a row. With its bank (loop 1.2, 18 Nov 2026): the bank first, then the product and
 * the tier, as the Copywriter's pattern has it (lib/card-names.ts): «الراجحي بلاتينيوم», not «بلاتينيوم». Without a bank:
 * the name without «بطاقة» and «الائتمانية», 24 characters at most, as before.
 */
export function shortCardName(nameAr: string, bankSlug?: string | null): string {
  if (bankSlug && BANK_SHORT_AR[bankSlug]) return cardShortName(nameAr, bankSlug);
  const name = nameAr
    .replace(/(^|\s)بطاقة(?=\s|$)/g, " ")
    .replace(/(^|\s)(ال)?[اإ]ئتمانية(?=\s|$)/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (name.length <= 24) return name;
  const cut = name.slice(0, 24);
  const space = cut.lastIndexOf(" ");
  // Never end on a dash, a slash, a comma or an open bracket: «الأهلي الوسام الذهبي…», not «… الذهبي -…».
  return `${(space > 8 ? cut.slice(0, space) : cut).replace(/[\s\-–—/،,(]+$/u, "")}…`;
}

/**
 * What the offer gives, split as the tile shows it: the figure at the end of the merchant's line («خصم 10%»,
 * «خصم حتى 30%», «كاش باك 7%»), and what it applies to, when it isn't the whole store («على رسوم التسجيل»).
 *
 * 19 Nov 2026 (Innovation Scout's brief B3): an amount is a figure too: «خصم 100 ريال» on the merchant's line and
 * «عند شراء 400 ريال» under it, never one sentence. «يصل إلى» reads «حتى», and «استرداد نقدي» reads «كاش باك»
 * (the dictionary's word). An offer with no figure at all («حلى مجاني») keeps the bank's own words, on their own line.
 */
export function offerFigure(o: Pick<BankOffer, "titleAr" | "pct">): { figure: string | null; words: string | null; scope: string | null } {
  const t = o.titleAr.trim().replace(/\s+/g, " ");
  const tidy = (f: string) => f.replace(/\s+%/, "%").replace(/^استرداد نقدي/, "كاش باك");
  const rest = (x: string | undefined) => x?.trim() || null;
  const pct = /^((?:خصم|استرداد نقدي|كاش باك)(?: (?:حتى|إضافي))? \d+(?:\.\d+)? ?%) ?(.*)$/.exec(t);
  if (pct) return { figure: tidy(pct[1]!), words: null, scope: rest(pct[2]) };
  const upTo = /^خصم يصل (?:إلى|الى) (\d+(?:\.\d+)?) ?% ?(.*)$/.exec(t);
  if (upTo) return { figure: `خصم حتى ${upTo[1]}%`, words: null, scope: rest(upTo[2]) };
  const pctFirst = /^(\d+(?:\.\d+)?) ?% (خصم|كاش باك|استرداد نقدي) ?(.*)$/.exec(t);
  if (pctFirst) return { figure: tidy(`${pctFirst[2]} ${pctFirst[1]}%`), words: null, scope: rest(pctFirst[3]) };
  const amount = /^((?:خصم|وفّر|وفر)(?: حتى)? [\d,]+(?:\.\d+)? ?(?:ريال|دولار)) ?(.*)$/.exec(t);
  if (amount) return { figure: amount[1]!, words: null, scope: rest(amount[2]) };
  return { figure: null, words: t, scope: null };
}

/** The visitor's cards an offer covers: the same matching as «محفظتي» (its bank, and its network when the bank names one). */
export function coveredCards<C extends Pick<CreditCard, "network"> & { bank?: { slug?: string } | null }>(o: Pick<BankOffer, "bankSlug" | "network">, held: readonly C[]): C[] {
  return held.filter((c) => c.bank?.slug === o.bankSlug && (o.network == null || c.network === o.network));
}

/**
 * The card line (Design's offer-row doc §2, Head of Product's words §5), until offers are matched card by card:
 * the visitor's own card when the offer covers one; otherwise the bank's cards as the bank words them (all its credit
 * cards, one network, prepaid or mada when its page includes them). Never a card the bank doesn't name.
 */
export function offerCardLine(o: Pick<BankOffer, "bankSlug" | "network" | "cardsAr">, mine: readonly (Pick<CreditCard, "nameAr"> & { bank?: { slug?: string } | null })[], bankAr?: string | null): string {
  if (mine.length === 1) return `على بطاقتك: ${shortCardName(mine[0]!.nameAr, mine[0]!.bank?.slug)}`;
  if (mine.length === 2) return `على بطاقاتك: ${shortCardName(mine[0]!.nameAr, mine[0]!.bank?.slug)} و${shortCardName(mine[1]!.nameAr, mine[1]!.bank?.slug)}`;
  if (mine.length > 2) return `على بطاقاتك: ${shortCardName(mine[0]!.nameAr, mine[0]!.bank?.slug)} و${mine.length - 1} ثانية`;
  const bank = OFFER_BANK_AR[o.bankSlug] ?? bankAr ?? null;
  if (!bank) return `على ${o.cardsAr}`;
  const words = o.cardsAr;
  const credit = /الائتمانية/.test(words);
  const prepaid = /مسبقة الدفع/.test(words);
  const mada = /مدى/.test(words);
  const all = /^كل\s/.test(words);
  if (o.network && NETWORK_AR[o.network]) return `على بطاقات ${bank} ${NETWORK_AR[o.network]}${credit ? " الائتمانية" : ""}`;
  return `على ${all || credit ? "كل " : ""}بطاقات ${bank}${credit ? " الائتمانية" : ""}${prepaid ? " ومسبقة الدفع" : ""}${mada ? " ومدى" : ""}`;
}

const AR_MONTHS = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];
/** «31 ديسمبر», with the year when it isn't this year's. */
export function dayMonthAr(iso: string, today: string): string {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  if (!y || !m || !d) return iso;
  return `${d} ${AR_MONTHS[m - 1]}${String(y) === today.slice(0, 4) ? "" : ` ${y}`}`;
}
