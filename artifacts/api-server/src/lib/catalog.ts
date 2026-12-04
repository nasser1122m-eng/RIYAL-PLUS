/**
 * Loads the (small) public catalog — banks, cards, companies, offers and the
 * offer↔card relationships — and serializes rows into API shapes with all
 * derived fields (offer counts, eligibility text, days left, dynamic badges).
 *
 * Filtering/sorting for list endpoints happens in memory on top of this; at
 * MVP scale (hundreds of rows) this is a few milliseconds and keeps every
 * endpoint consistent about eligibility rules.
 */
import { and, eq, isNull } from "drizzle-orm";
import {
  db,
  banksTable,
  creditCardsTable,
  companiesTable,
  offersTable,
  offerCardsTable,
  type Bank as BankRow,
  type CreditCardRow,
  type CompanyRow,
  type OfferRow,
} from "@workspace/db";
import type {
  Bank,
  CreditCard,
  Company,
  Offer,
  CardRef,
  OfferBadge,
} from "@workspace/api-zod";
import { catalogObjectiveValue, deriveCatalogRating, type ScorableCard } from "./scoring";
import { categoryCapsFor, spendTiersFor } from "./advisor/programs";

export interface Catalog {
  banks: Bank[];
  cards: CreditCard[];
  companies: Company[];
  offers: Offer[]; // all statuses; use activeOffers for public views
  /** Active and unexpired offers. */
  activeOffers: Offer[];
  bankById: Map<number, Bank>;
  cardById: Map<number, CreditCard>;
  companyById: Map<number, Company>;
  offerById: Map<number, Offer>;
  /** offerId -> specific eligible card ids */
  offerCardIds: Map<number, number[]>;
}

export const DAY_MS = 86_400_000;

export function toDate(value: string | Date | null | undefined): Date | null {
  if (value == null) return null;
  return value instanceof Date ? value : new Date(value);
}

export function daysLeft(expiresAt: string | Date | null): number | null {
  const d = toDate(expiresAt);
  if (!d) return null;
  const end = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  const now = new Date();
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  return Math.round((end - today) / DAY_MS);
}

/** Does an offer apply to a given card? */
export function offerAppliesToCard(
  offer: { bankId: number | null },
  specificCardIds: number[],
  card: { id: number; bankId: number },
): boolean {
  if (specificCardIds.length > 0) return specificCardIds.includes(card.id);
  if (offer.bankId != null) return offer.bankId === card.bankId;
  return true;
}

export function serializeBank(row: BankRow, cardsCount: number): Bank {
  return {
    id: row.id,
    slug: row.slug,
    nameAr: row.nameAr,
    nameEn: row.nameEn,
    shortNameAr: row.shortNameAr,
    logoUrl: row.logoUrl,
    brandColor: row.brandColor,
    isIslamic: row.isIslamic,
    bankType: row.bankType,
    website: row.website,
    cardsCount,
    source: row.source,
    sourceUrl: row.sourceUrl,
    archivedAt: row.archivedAt,
    updatedAt: row.updatedAt,
  };
}

/**
 * Release A3 (19 Nov 2026, Data Analyst E3): «السنة الأولى مجاناً» means nothing on a card with no annual fee; on
 * three SAB cards it sat next to «مجانية مدى الحياة». A card whose fee is 0 is never marked first-year free; a card
 * whose fee isn't published keeps the bank's first-year line.
 */
export const firstYearFreeOf = (row: { firstYearFree: boolean; annualFee: number | null }): boolean => row.firstYearFree && row.annualFee !== 0;

export function serializeCard(
  row: CreditCardRow,
  bank: Bank,
  offersCount: number,
): CreditCard {
  const scorable = {
    id: row.id,
    nameAr: row.nameAr,
    annualFee: row.annualFee,
    firstYearFree: firstYearFreeOf(row),
    minSalary: row.minSalary,
    cashbackRate: row.cashbackRate,
    cashbackMaxMonthly: row.cashbackMaxMonthly,
    pointsProgram: row.pointsProgram,
    pointsPerRiyal: row.pointsPerRiyal,
    pointValueSar: row.pointValueSar,
    milesProgram: row.milesProgram,
    milesPerRiyal: row.milesPerRiyal,
    loungeAccess: row.loungeAccess,
    foreignTxFee: row.foreignTxFee,
    earnRates: row.earnRates,
    categories: row.categories,
    welcomeBonusAr: row.welcomeBonusAr,
    // The caps and spend tiers every other figure of the card is valued with (`toScorable` in the cards
    // routes): the figure on a card's row is then the figure the list is ordered by.
    categoryCapsMonthly: categoryCapsFor(row.nameAr),
    spendTiers: spendTiersFor(row.nameAr),
  } satisfies ScorableCard;
  const computedRating = deriveCatalogRating(scorable);
  const catalogNetValue = catalogObjectiveValue(scorable);
  return {
    id: row.id,
    slug: row.slug,
    bankId: row.bankId,
    bank,
    nameAr: row.nameAr,
    nameEn: row.nameEn,
    imageUrl: row.imageUrl,
    imageAltAr: row.imageAltAr,
    network: row.network,
    tier: row.tier,
    cardArtColor: row.cardArtColor,
    annualFee: row.annualFee,
    firstYearFree: firstYearFreeOf(row),
    minSalary: row.minSalary,
    cashbackRate: row.cashbackRate,
    cashbackMaxMonthly: row.cashbackMaxMonthly,
    pointsProgram: row.pointsProgram,
    pointsPerRiyal: row.pointsPerRiyal,
    pointValueSar: row.pointValueSar,
    milesProgram: row.milesProgram,
    milesPerRiyal: row.milesPerRiyal,
    loungeAccess: row.loungeAccess,
    loungeVisitsPerYear: row.loungeVisitsPerYear,
    foreignTxFee: row.foreignTxFee,
    benefitsAr: row.benefitsAr,
    travelBenefitsAr: row.travelBenefitsAr,
    insuranceBenefitsAr: row.insuranceBenefitsAr,
    welcomeBonusAr: row.welcomeBonusAr,
    currentOfferAr: row.currentOfferAr,
    categories: row.categories,
    isIslamic: row.isIslamic,
    summaryAr: row.summaryAr,
    prosAr: row.prosAr,
    consAr: row.consAr,
    earnRates: row.earnRates,
    rating: row.rating,
    computedRating,
    catalogNetValue,
    popularityScore: row.popularityScore,
    offersCount,
    cardType: row.cardType,
    status: row.status,
    additionalCardFee: row.additionalCardFee,
    cashWithdrawalFeeAr: row.cashWithdrawalFeeAr,
    installmentAr: row.installmentAr,
    purchaseProtectionAr: row.purchaseProtectionAr,
    travelInsuranceAr: row.travelInsuranceAr,
    applePay: row.applePay,
    samsungPay: row.samsungPay,
    digitalWalletsAr: row.digitalWalletsAr,
    eligibilityAr: row.eligibilityAr,
    salaryTransferRequired: row.salaryTransferRequired,
    applicantResidency: row.applicantResidency,
    // An empty list says nothing about who the bank accepts, so it reads as «غير معلن».
    employerTypes: row.employerTypes?.length ? row.employerTypes : null,
    limitationsAr: row.limitationsAr,
    termsUrl: row.termsUrl,
    applyUrl: row.applyUrl,
    source: row.source,
    sourceUrl: row.sourceUrl,
    archivedAt: row.archivedAt,
    updatedAt: row.updatedAt,
    createdAt: row.createdAt,
  };
}

export function cardRef(card: CreditCard): CardRef {
  return {
    id: card.id,
    slug: card.slug,
    nameAr: card.nameAr,
    bankId: card.bankId,
    bankNameAr: card.bank.nameAr,
    network: card.network,
    tier: card.tier,
    cardArtColor: card.cardArtColor,
  };
}

export function serializeCompany(
  row: CompanyRow,
  offersCount: number,
  maxDiscountPercent: number | null,
): Company {
  return {
    id: row.id,
    slug: row.slug,
    nameAr: row.nameAr,
    nameEn: row.nameEn,
    category: row.category,
    brandColor: row.brandColor,
    logoUrl: row.logoUrl,
    logoAltAr: row.logoAltAr,
    website: row.website,
    descriptionAr: row.descriptionAr,
    offersCount,
    maxDiscountPercent,
    source: row.source,
    sourceUrl: row.sourceUrl,
    archivedAt: row.archivedAt,
    updatedAt: row.updatedAt,
  };
}

export function serializeOffer(
  row: OfferRow,
  company: Company,
  bank: Bank | null,
  eligibleCards: CardRef[],
): Offer {
  const left = daysLeft(row.expiresAt);
  const badges: OfferBadge[] = [...row.badges];
  // Time-based badges are derived, never stored stale.
  const isExpired = row.status === "expired" || (left != null && left < 0);
  if (!isExpired && left != null && left <= 7 && !badges.includes("ending_soon")) {
    badges.push("ending_soon");
  }
  if (isExpired) {
    const i = badges.indexOf("ending_soon");
    if (i >= 0) badges.splice(i, 1);
  }
  const createdDaysAgo = (Date.now() - row.createdAt.getTime()) / DAY_MS;
  if (!isExpired && createdDaysAgo <= 14 && !badges.includes("new")) {
    badges.push("new");
  }
  return {
    id: row.id,
    companyId: row.companyId,
    company,
    titleAr: row.titleAr,
    imageUrl: row.imageUrl,
    imageAltAr: row.imageAltAr,
    descriptionAr: row.descriptionAr,
    category: row.category,
    discountType: row.discountType,
    discountPercent: row.discountPercent,
    discountValueAr: row.discountValueAr,
    bankId: row.bankId,
    bankNameAr: bank?.nameAr ?? null,
    eligibleCards,
    eligibilityAr: row.eligibilityAr,
    promoCode: row.promoCode,
    minSpend: row.minSpend,
    maxDiscount: row.maxDiscount,
    startsAt: toDate(row.startsAt),
    expiresAt: toDate(row.expiresAt),
    daysLeft: left,
    termsAr: row.termsAr,
    badges,
    status: isExpired ? "expired" : row.status,
    cashbackPercent: row.cashbackPercent,
    maxUses: row.maxUses,
    regionsAr: row.regionsAr,
    viewsCount: row.viewsCount,
    source: row.source,
    sourceUrl: row.sourceUrl,
    archivedAt: row.archivedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export interface CatalogOptions {
  /** Admin views may include soft-archived rows; the public site never does. */
  includeArchived?: boolean;
}

export async function loadCatalog(options: CatalogOptions = {}): Promise<Catalog> {
  const live = options.includeArchived
    ? undefined
    : {
        banks: isNull(banksTable.archivedAt),
        cards: and(
          isNull(creditCardsTable.archivedAt),
          eq(creditCardsTable.status, "active"),
        ),
        companies: isNull(companiesTable.archivedAt),
        offers: isNull(offersTable.archivedAt),
      };
  const [bankRows, cardRows, companyRows, offerRows, linkRows] =
    await Promise.all([
      db.select().from(banksTable).where(live?.banks),
      db.select().from(creditCardsTable).where(live?.cards),
      db.select().from(companiesTable).where(live?.companies),
      db.select().from(offersTable).where(live?.offers),
      db.select().from(offerCardsTable),
    ]);

  const offerCardIds = new Map<number, number[]>();
  for (const link of linkRows) {
    const list = offerCardIds.get(link.offerId) ?? [];
    list.push(link.cardId);
    offerCardIds.set(link.offerId, list);
  }

  const cardsPerBank = new Map<number, number>();
  for (const c of cardRows) {
    cardsPerBank.set(c.bankId, (cardsPerBank.get(c.bankId) ?? 0) + 1);
  }
  const bankById = new Map<number, Bank>();
  const banks = bankRows.map((b) => {
    const s = serializeBank(b, cardsPerBank.get(b.id) ?? 0);
    bankById.set(b.id, s);
    return s;
  });

  // Active, unexpired offer rows drive card/company counts.
  const liveOfferRows = offerRows.filter((o) => {
    if (o.status !== "active") return false;
    const left = daysLeft(o.expiresAt);
    return left == null || left >= 0;
  });

  const offersPerCard = new Map<number, number>();
  for (const c of cardRows) {
    let n = 0;
    for (const o of liveOfferRows) {
      if (offerAppliesToCard(o, offerCardIds.get(o.id) ?? [], c)) n++;
    }
    offersPerCard.set(c.id, n);
  }

  const cardById = new Map<number, CreditCard>();
  const cards = cardRows.map((c) => {
    const bank = bankById.get(c.bankId);
    if (!bank) throw new Error(`Card ${c.id} references missing bank ${c.bankId}`);
    const s = serializeCard(c, bank, offersPerCard.get(c.id) ?? 0);
    cardById.set(c.id, s);
    return s;
  });
  const offersPerCompany = new Map<number, number>();
  const maxDiscountPerCompany = new Map<number, number | null>();
  for (const o of liveOfferRows) {
    offersPerCompany.set(o.companyId, (offersPerCompany.get(o.companyId) ?? 0) + 1);
    if (o.discountPercent != null) {
      const cur = maxDiscountPerCompany.get(o.companyId) ?? null;
      if (cur == null || o.discountPercent > cur) {
        maxDiscountPerCompany.set(o.companyId, o.discountPercent);
      }
    }
  }
  const companyById = new Map<number, Company>();
  const companies = companyRows.map((c) => {
    const s = serializeCompany(
      c,
      offersPerCompany.get(c.id) ?? 0,
      maxDiscountPerCompany.get(c.id) ?? null,
    );
    companyById.set(c.id, s);
    return s;
  });

  const offerById = new Map<number, Offer>();
  const offers = offerRows.map((o) => {
    const company = companyById.get(o.companyId);
    if (!company) throw new Error(`Offer ${o.id} references missing company ${o.companyId}`);
    const bank = o.bankId != null ? (bankById.get(o.bankId) ?? null) : null;
    const eligible = (offerCardIds.get(o.id) ?? [])
      .map((id) => cardById.get(id))
      .filter((c): c is CreditCard => Boolean(c))
      .map(cardRef);
    const s = serializeOffer(o, company, bank, eligible);
    offerById.set(o.id, s);
    return s;
  });

  const liveOffers = offers.filter(
    (o) => o.status === "active" && (o.daysLeft == null || o.daysLeft >= 0),
  );
  const activeOffers = liveOffers;

  return {
    banks,
    cards,
    companies,
    offers,
    activeOffers,
    bankById,
    cardById,
    companyById,
    offerById,
    offerCardIds,
  };
}

/** Offers usable with a specific card (active only). */
// The rule itself is in lib/advisor/pool.ts, beside the one for debit and prepaid cards, where no database is needed.
export { isPersonalCreditCard } from "./advisor/pool";

export function offersForCard(catalog: Catalog, card: CreditCard): Offer[] {
  return catalog.activeOffers.filter((o) =>
    offerAppliesToCard(o, catalog.offerCardIds.get(o.id) ?? [], card),
  );
}

/** Load one serialized card by slug, or null. */
export async function findCardBySlug(
  catalog: Catalog,
  slug: string,
): Promise<CreditCard | null> {
  return catalog.cards.find((c) => c.slug === slug) ?? null;
}

export async function cardRowById(id: number): Promise<CreditCardRow | null> {
  const [row] = await db
    .select()
    .from(creditCardsTable)
    .where(eq(creditCardsTable.id, id))
    .limit(1);
  return row ?? null;
}

/** Simple Arabic/English substring matcher, diacritics/ال-insensitive enough for demo scale. */
export function normalizeText(s: string): string {
  return s
    .toLowerCase()
    .replace(/[\u064B-\u0652]/g, "") // harakat
    .replace(/[أإآ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .trim();
}

export function matches(q: string, ...fields: (string | null | undefined)[]): boolean {
  const needle = normalizeText(q);
  if (!needle) return true;
  return fields.some((f) => f && normalizeText(f).includes(needle));
}
