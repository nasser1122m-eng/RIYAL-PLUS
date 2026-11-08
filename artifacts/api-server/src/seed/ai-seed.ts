import { and, eq, isNull, sql } from "drizzle-orm";
import {
  db,
  banksTable,
  cardBenefitsTable,
  cardFeesTable,
  cardRewardsTable,
  companiesTable,
  comparisonRulesTable,
  creditCardsTable,
  investmentPlatformFeesTable,
  investmentPlatformsTable,
  sourcesTable,
} from "@workspace/db";
import { DEFAULT_COMPARISON_RULES } from "../ai/comparison-rules";
import { logger } from "../lib/logger";

type Counts = {
  rules: number;
  sources: number;
  fees: number;
  benefits: number;
  rewards: number;
  platformFees: number;
};

const countFor = async (
  table: typeof cardFeesTable,
  column: typeof cardFeesTable.cardId,
  id: number,
): Promise<number> => {
  const [row] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(table)
    .where(eq(column, id));
  return row?.n ?? 0;
};

/** Add the AI team's deterministic defaults without overwriting owner edits. */
export async function seedAiTeamDefaults(): Promise<void> {
  const inserted: Counts = {
    rules: 0,
    sources: 0,
    fees: 0,
    benefits: 0,
    rewards: 0,
    platformFees: 0,
  };

  for (const rule of DEFAULT_COMPARISON_RULES) {
    const rows = await db
      .insert(comparisonRulesTable)
      .values({
        key: rule.key,
        nameAr: rule.nameAr,
        descriptionAr: rule.descriptionAr,
        weights: rule.weights,
        isActive: true,
      })
      .onConflictDoNothing({ target: comparisonRulesTable.key })
      .returning({ id: comparisonRulesTable.id });
    inserted.rules += rows.length;
  }

  const [banks, companies, cards, platforms] = await Promise.all([
    db.select().from(banksTable).where(isNull(banksTable.archivedAt)),
    db.select().from(companiesTable).where(isNull(companiesTable.archivedAt)),
    db
      .select()
      .from(creditCardsTable)
      .where(isNull(creditCardsTable.archivedAt)),
    db
      .select()
      .from(investmentPlatformsTable)
      .where(isNull(investmentPlatformsTable.archivedAt)),
  ]);

  const addSources = async (
    entityType: "bank" | "company" | "card" | "platform",
    entityId: number,
    rows: Array<typeof sourcesTable.$inferInsert>,
  ): Promise<void> => {
    if (!rows.length) return;
    const [existing] = await db
      .select({ id: sourcesTable.id })
      .from(sourcesTable)
      .where(
        and(
          eq(sourcesTable.entityType, entityType),
          eq(sourcesTable.entityId, entityId),
        ),
      )
      .limit(1);
    if (!existing) {
      const created = await db
        .insert(sourcesTable)
        .values(rows)
        .returning({ id: sourcesTable.id });
      inserted.sources += created.length;
    }
  };

  for (const bank of banks) {
    await addSources(
      "bank",
      bank.id,
      bank.website
        ? [
            {
              entityType: "bank",
              entityId: bank.id,
              nameAr: `الموقع الرسمي — ${bank.nameAr}`,
              url: bank.website,
              sourceType: "official_website",
              isListing: true,
              notes:
                "أُضيف تلقائياً من حقل الموقع؛ عدّل الرابط إلى صفحة البطاقات إن لزم.",
            },
          ]
        : [],
    );
  }
  for (const company of companies) {
    await addSources(
      "company",
      company.id,
      company.website
        ? [
            {
              entityType: "company",
              entityId: company.id,
              nameAr: `صفحة العروض الرسمية — ${company.nameAr}`,
              url: company.website,
              sourceType: "official_website",
              isListing: true,
              notes:
                "أُضيف تلقائياً من حقل الموقع؛ عدّل الرابط إلى صفحة العروض إن لزم.",
            },
          ]
        : [],
    );
  }
  for (const card of cards) {
    const rows: Array<typeof sourcesTable.$inferInsert> = [];
    if (card.sourceUrl) {
      rows.push({
        entityType: "card",
        entityId: card.id,
        nameAr: `الصفحة الرسمية — ${card.nameAr}`,
        url: card.sourceUrl,
        sourceType: "official_website",
      });
    }
    if (card.termsUrl && card.termsUrl !== card.sourceUrl) {
      rows.push({
        entityType: "card",
        entityId: card.id,
        nameAr: `الشروط والأحكام — ${card.nameAr}`,
        url: card.termsUrl,
        sourceType: "official_terms",
      });
    }
    await addSources("card", card.id, rows);

    const meta = {
      cardId: card.id,
      sourceUrl: card.sourceUrl,
    };
    if ((await countFor(cardFeesTable, cardFeesTable.cardId, card.id)) === 0) {
      const fees: Array<typeof cardFeesTable.$inferInsert> = [
        {
          ...meta,
          feeType: "annual",
          labelAr: "الرسوم السنوية",
          valueAr:
            card.annualFee == null
              ? "غير معلنة"
              : card.annualFee === 0
                ? "مجاناً"
                : `${card.annualFee} ر.س`,
          amountSar: card.annualFee,
        },
      ];
      if (card.additionalCardFee != null) {
        fees.push({
          ...meta,
          feeType: "additional_card",
          labelAr: "رسوم البطاقة الإضافية",
          valueAr:
            card.additionalCardFee === 0
              ? "مجاناً"
              : `${card.additionalCardFee} ر.س`,
          amountSar: card.additionalCardFee,
        });
      }
      fees.push({
        ...meta,
        feeType: "foreign_tx",
        labelAr: "رسوم العمليات الدولية",
        valueAr:
          card.foreignTxFee == null ? "غير معلنة" : `${card.foreignTxFee}%`,
        percent: card.foreignTxFee,
      });
      if (card.cashWithdrawalFeeAr) {
        fees.push({
          ...meta,
          feeType: "cash_withdrawal",
          labelAr: "رسوم السحب النقدي",
          valueAr: card.cashWithdrawalFeeAr,
        });
      }
      const made = await db
        .insert(cardFeesTable)
        .values(fees)
        .returning({ id: cardFeesTable.id });
      inserted.fees += made.length;
    }

    const [benefitCount] = await db
      .select({ n: sql<number>`count(*)::int` })
      .from(cardBenefitsTable)
      .where(eq(cardBenefitsTable.cardId, card.id));
    if ((benefitCount?.n ?? 0) === 0) {
      const benefits: Array<typeof cardBenefitsTable.$inferInsert> = [];
      const addBenefit = (
        benefitType: typeof cardBenefitsTable.$inferInsert.benefitType,
        titleAr: string,
        detailAr?: string | null,
      ) =>
        benefits.push({
          ...meta,
          benefitType,
          titleAr,
          detailAr: detailAr ?? null,
        });
      if (card.loungeAccess) {
        addBenefit(
          "lounge",
          "دخول صالات المطارات",
          card.loungeVisitsPerYear == null
            ? "عدد الزيارات غير محدد"
            : `${card.loungeVisitsPerYear} زيارة سنوياً`,
        );
      }
      if (card.travelInsuranceAr)
        addBenefit("travel_insurance", "تأمين السفر", card.travelInsuranceAr);
      else if (card.insuranceBenefitsAr.length)
        addBenefit(
          "travel_insurance",
          "مزايا التأمين",
          card.insuranceBenefitsAr.join("، "),
        );
      if (card.purchaseProtectionAr)
        addBenefit(
          "purchase_protection",
          "حماية المشتريات",
          card.purchaseProtectionAr,
        );
      if (card.installmentAr)
        addBenefit("installments", "برنامج التقسيط", card.installmentAr);
      const wallets = [
        card.applePay ? "Apple Pay" : null,
        card.samsungPay ? "Samsung Pay" : null,
        ...card.digitalWalletsAr,
      ].filter((v): v is string => Boolean(v));
      if (wallets.length)
        addBenefit(
          "wallet",
          "المحافظ الرقمية",
          [...new Set(wallets)].join("، "),
        );
      if (benefits.length) {
        const made = await db
          .insert(cardBenefitsTable)
          .values(benefits)
          .returning({ id: cardBenefitsTable.id });
        inserted.benefits += made.length;
      }
    }

    const [rewardCount] = await db
      .select({ n: sql<number>`count(*)::int` })
      .from(cardRewardsTable)
      .where(eq(cardRewardsTable.cardId, card.id));
    if ((rewardCount?.n ?? 0) === 0) {
      const rewards: Array<typeof cardRewardsTable.$inferInsert> = [];
      if (card.cashbackRate != null) {
        rewards.push({
          ...meta,
          rewardType: "cashback",
          categoryAr: "عام",
          rate: card.cashbackRate,
          rateUnitAr: "%",
          capAr:
            card.cashbackMaxMonthly == null
              ? null
              : `حتى ${card.cashbackMaxMonthly} ر.س شهرياً`,
        });
      }
      if (card.pointsPerRiyal != null) {
        rewards.push({
          ...meta,
          rewardType: "points",
          programAr: card.pointsProgram,
          categoryAr: "عام",
          rate: card.pointsPerRiyal,
          rateUnitAr: "نقطة/ريال",
        });
      }
      if (card.milesPerRiyal != null) {
        rewards.push({
          ...meta,
          rewardType: "miles",
          programAr: card.milesProgram,
          categoryAr: "عام",
          rate: card.milesPerRiyal,
          rateUnitAr: "ميل/ريال",
        });
      }
      if (rewards.length) {
        const made = await db
          .insert(cardRewardsTable)
          .values(rewards)
          .returning({ id: cardRewardsTable.id });
        inserted.rewards += made.length;
      }
    }
  }

  for (const platform of platforms) {
    const url = platform.sourceUrl ?? platform.website;
    await addSources(
      "platform",
      platform.id,
      url
        ? [
            {
              entityType: "platform",
              entityId: platform.id,
              nameAr: `الموقع الرسمي — ${platform.nameAr}`,
              url,
              sourceType: "official_website",
            },
          ]
        : [],
    );
    const [feeCount] = await db
      .select({ n: sql<number>`count(*)::int` })
      .from(investmentPlatformFeesTable)
      .where(eq(investmentPlatformFeesTable.platformId, platform.id));
    if (
      (feeCount?.n ?? 0) === 0 &&
      (platform.feePercent != null || Boolean(platform.feesAr))
    ) {
      const [made] = await db
        .insert(investmentPlatformFeesTable)
        .values({
          platformId: platform.id,
          feeType: "management",
          labelAr: "رسوم الإدارة",
          valueAr: platform.feesAr,
          percent: platform.feePercent,
          sourceUrl: platform.sourceUrl,
        })
        .returning({ id: investmentPlatformFeesTable.id });
      if (made) inserted.platformFees++;
    }
  }

  logger.info(inserted, "اكتملت تهيئة بيانات فريق الذكاء الاصطناعي");
}
