import type { Bank, CreditCard } from "@workspace/api-client-react";
import { BANK_SHORT_AR } from "./card-names";

/**
 * «بطاقة مدى» among the cards a visitor says he holds (1 Dec 2026, the owner: «نبي نضيف بطاقات مدى ضمن اختيار العميل
 * لبطاقاته اللي يستخدمها عشان المقارنة»).
 *
 * Most people here pay with the card of their own account, and until now the only answer they had was «ما عندي
 * بطاقة». A mada card is now a row under its bank, first, wherever he picks his cards. It is not a catalogue card:
 *
 *  - it returns nothing in our sums. No bank's rewards on mada are recorded here, so none is claimed; the page says
 *    «بدون عائد» and the card's own sheet says why;
 *  - it is never suggested, never offered to apply for, and the banks' card offers we read are for credit cards;
 *  - it is kept apart from the catalogue's ids (`WalletChoice.mada`, the bank's slug), so every page that asks the
 *    server about his cards goes on as before. On screen it is a card like the others: a drawn face in the bank's
 *    colour, an id below zero that no catalogue card has.
 *
 * The comparison it is for: «الحين، بمدى: 0 ريال» against the wallet we suggest for the same spend.
 */

/**
 * The banks whose accounts come with a mada card: the licensed banks in the catalogue. Not the wallets and fintechs
 * (their own cards are in the catalogue under their names) and not American Express. The server keeps the same list
 * (api-server/src/lib/account-wallet.ts).
 */
export const MADA_BANKS: readonly string[] = ["alrajhi", "snb", "riyad", "sab", "alinma", "albilad", "anb", "bsf", "aljazira", "saib", "gib", "enbd", "stcbank"];

const KNOWN = new Set(MADA_BANKS);

/** A mada card's id on screen: below zero, so it is never a catalogue card's and never sent as one. */
export const madaId = (bankId: number): number => -bankId;
export const isMadaId = (id: number): boolean => id < 0;
export const isMada = (card: Pick<CreditCard, "id">): boolean => isMadaId(card.id);

/** Whatever was stored, made safe: known banks only, each once, in the order he picked them. */
export function cleanMada(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return [...new Set(raw.filter((x): x is string => typeof x === "string" && KNOWN.has(x)))];
}

/** The bank's mada card as the pages draw a card. Every figure is unknown or nothing: it is valued nowhere. */
export function madaCard(bank: Bank): CreditCard {
  return {
    id: madaId(bank.id),
    slug: `mada-${bank.slug}`,
    bankId: bank.id,
    bank,
    nameAr: `بطاقة مدى ${BANK_SHORT_AR[bank.slug] ?? bank.shortNameAr ?? bank.nameAr}`,
    nameEn: `${bank.nameEn} mada`,
    imageUrl: null,
    imageAltAr: null,
    network: "mada",
    tier: null,
    cardArtColor: bank.brandColor,
    annualFee: null,
    firstYearFree: false,
    minSalary: null,
    cashbackRate: null,
    cashbackMaxMonthly: null,
    pointsProgram: null,
    pointsPerRiyal: null,
    pointValueSar: null,
    milesProgram: null,
    milesPerRiyal: null,
    loungeAccess: false,
    loungeVisitsPerYear: null,
    foreignTxFee: null,
    benefitsAr: [],
    travelBenefitsAr: [],
    insuranceBenefitsAr: [],
    welcomeBonusAr: null,
    currentOfferAr: null,
    categories: [],
    isIslamic: bank.isIslamic,
    summaryAr: null,
    prosAr: [],
    consAr: [],
    earnRates: null,
    rating: 0,
    computedRating: 0,
    popularityScore: 0,
    offersCount: 0,
    source: null,
    updatedAt: bank.updatedAt,
    createdAt: bank.updatedAt,
    cardType: "debit",
    status: "active",
    additionalCardFee: null,
    cashWithdrawalFeeAr: null,
    installmentAr: null,
    purchaseProtectionAr: null,
    travelInsuranceAr: null,
    applePay: null,
    samsungPay: null,
    digitalWalletsAr: [],
    eligibilityAr: null,
    salaryTransferRequired: null,
    applicantResidency: null,
    employerTypes: null,
    limitationsAr: [],
    termsUrl: null,
    applyUrl: null,
    sourceUrl: null,
    archivedAt: null,
  };
}

/**
 * One mada card for each bank of the list that the catalogue's cards name, in the order the banks first appear. A
 * bank whose own debit card is already a catalogue card keeps that one and gets no second.
 */
export function madaCards(cards: CreditCard[]): CreditCard[] {
  const banks = new Map<string, Bank>();
  const own = new Set<string>();
  for (const c of cards) {
    if (c.cardType === "debit") own.add(c.bank.slug);
    if (KNOWN.has(c.bank.slug) && !banks.has(c.bank.slug)) banks.set(c.bank.slug, c.bank);
  }
  return [...banks.values()].filter((b) => !own.has(b.slug)).map(madaCard);
}

/** The mada cards he holds, as cards, in the order he picked them; a bank the catalogue no longer names is left out. */
export function heldMada(slugs: readonly string[] | undefined, mada: CreditCard[]): CreditCard[] {
  return (slugs ?? []).map((slug) => mada.find((c) => c.bank.slug === slug)).filter((c): c is CreditCard => c != null);
}

/** A press on a mada row: in if it was out, out if it was in. */
export function toggleMada(slugs: readonly string[] | undefined, slug: string): string[] {
  const now = cleanMada(slugs ?? []);
  return now.includes(slug) ? now.filter((s) => s !== slug) : cleanMada([...now, slug]);
}

/**
 * What the bank itself publishes about rewards on its mada card (4 Dec 2026, the owner: «اقرأ صفحات البنوك وتأكد»,
 * then «عدل جملة بطاقة مدى حسب البنك»). Read from each bank's own site on 3 Dec 2026:
 *
 *  - alrajhi: mokafaa's earn table lists credit cards only (alrajhibank.com.sa/Personal/Programs/mokafaa);
 *  - riyad: Hassad's terms give points to credit and prepaid cards (riyadbank.com, TC-Hasad.pdf);
 *  - stcbank: cashback and Qitaf are for the Visa cards (stcbank.com.sa cards and cards-terms-conditions);
 *  - alinma: Akthr gives points on mada for international purchases only, the domestic column is «-»
 *    (alinma.com/Retail/Cards/Welcome-to-Akthr);
 *  - sab: ICSAB+ gives at most 1 point per 100 riyals on mada international spend, not in the EEA
 *    (sab.com/ar/personal/icsab-plus);
 *  - anb: 250 points for an e-commerce purchase of 1,000 riyals or more, nothing in shops (anb.com.sa/web/anb/anb-rewards);
 *  - bsf: the FAQ says mada earns Jana points and gives no rate on bsf.sa (bsf.sa/arabic/personal/faq).
 *
 * The others could not be read (snb and albilad would not open, aljazira forbids automated reading, saib, gib and
 * enbd were out of reach), so they keep the sentence that claims nothing. The sum stays zero for every bank: what a
 * bank gives is outside the Kingdom, or on one kind of purchase, or has no published rate, and the comparison is on
 * his everyday spend here.
 */
const MADA_NOTES: Record<string, string> = {
  alrajhi: "برنامج مكافأة عند الراجحي للبطاقات الائتمانية، ومدى ما تدخل فيه.",
  riyad: "نقاط حصاد عند بنك الرياض للبطاقات الائتمانية ومسبقة الدفع، ومدى ما تدخل فيها.",
  stcbank: "الكاش باك ونقاط قطاف عند stc bank لبطاقات فيزا، ومدى ما تدخل فيها.",
  alinma: "مدى الإنماء تعطي نقاط «أكثر» على مشترياتك برا السعودية فقط. داخل السعودية ما تعطي شيء.",
  sab: "مدى الأول تعطي نقاط «إكسب+» على مشترياتك برا السعودية فقط. داخل السعودية ما تعطي شيء.",
  anb: "مدى العربي تعطي نقاط فقط إذا اشتريت من متجر إلكتروني بألف ريال أو أكثر في العملية.",
  bsf: "الفرنسي يقول إن مدى تكسب نقاط «جنى»، وما نشر كم، فما دخلت في حسابنا.",
};

/** The sentences of a mada card's sheet under «0 ريال»: why it is counted at nothing, by what its bank publishes. */
export function madaNote(bankSlug: string): string[] {
  const own = MADA_NOTES[bankSlug];
  if (own) return ["مدى تسحب من حسابك مباشرة، وحسبناها صفر.", own];
  return ["مدى تسحب من حسابك مباشرة، وما سجّلنا لها عائد منشور من البنك، فحسبناها صفر.", "لو بنكك يعطيك نقاط على مدى، ما دخلت في حسابنا."];
}
