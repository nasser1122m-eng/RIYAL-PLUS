import { eq } from "drizzle-orm";
import { db, loyaltyRewardsTable, sampleDataStateTable } from "@workspace/db";
import type { LoyaltyRewardCategory } from "@workspace/db";

/**
 * Example «نجوم ريال+» rewards so the vault and the market show a full shelf.
 * Every row is `isExample` (labelled «مثال» / «عرض تجريبي»), never a real
 * partner voucher. Seeded once per database: the marker row means "already
 * done", so rewards the owner later edits or deletes are never re-added.
 */
export const LOYALTY_REWARDS_SAMPLE_SCOPE = "loyalty_rewards_examples_seeded";

type RewardSeed = {
  nameAr: string;
  descriptionAr: string;
  category: LoyaltyRewardCategory;
  faceValueSar: number;
  pointsCost: number;
  stock: number;
  regularPointsCost?: number;
  /** Deal length from the seeding day. */
  endsInDays?: number;
};

const NOTE = "عرض تجريبي لتجربة السوق.";

export const SAMPLE_REWARDS: RewardSeed[] = [
  { nameAr: "قسيمة تسوق إلكترونية بقيمة 50 ر.س", descriptionAr: "قسيمة رقمية تصلك في «نقاطي» بعد الإرسال. " + NOTE, category: "shopping", faceValueSar: 50, pointsCost: 1500, stock: 19 },
  { nameAr: "قسيمة مقهى بقيمة 100 ر.س", descriptionAr: "رمز يُستخدم في فروع المقهى المشارك. " + NOTE, category: "dining", faceValueSar: 100, pointsCost: 3000, regularPointsCost: 3500, endsInDays: 8, stock: 10 },
  { nameAr: "قسيمة سفر بقيمة 300 ر.س", descriptionAr: "رصيد حجوزات فنادق أو طيران. " + NOTE, category: "travel", faceValueSar: 300, pointsCost: 8000, stock: 5 },
  { nameAr: "رصيد شحن جوال بقيمة 30 ر.س", descriptionAr: "يُضاف إلى رقمك لدى أي شركة اتصالات سعودية. " + NOTE, category: "telecom", faceValueSar: 30, pointsCost: 900, stock: 25 },
  { nameAr: "قسيمة وقود بقيمة 75 ر.س", descriptionAr: "تُستخدم في محطات الوقود المشاركة. " + NOTE, category: "fuel", faceValueSar: 75, pointsCost: 2000, regularPointsCost: 2400, endsInDays: 2, stock: 12 },
  { nameAr: "قسيمة مطعم بقيمة 40 ر.س", descriptionAr: "وجبة لشخصين في المطاعم المشاركة. " + NOTE, category: "dining", faceValueSar: 40, pointsCost: 1200, stock: 8 },
  { nameAr: "ليلة فندقية بقيمة 400 ر.س", descriptionAr: "ليلة واحدة في فندق مشارك داخل المملكة. " + NOTE, category: "travel", faceValueSar: 400, pointsCost: 11000, regularPointsCost: 13000, endsInDays: 19, stock: 3 },
  { nameAr: "بطاقة هدايا متجر إلكتروني بقيمة 100 ر.س", descriptionAr: "رصيد يُستخدم في متجر إلكتروني مشارك. " + NOTE, category: "shopping", faceValueSar: 100, pointsCost: 3000, stock: 15 },
  { nameAr: "قسيمة تسوق بقيمة 200 ر.س", descriptionAr: "تُستخدم في فروع متجر مشارك داخل المملكة. " + NOTE, category: "shopping", faceValueSar: 200, pointsCost: 5800, regularPointsCost: 6500, endsInDays: 9, stock: 6 },
  { nameAr: "باقة بيانات جوال بقيمة 60 ر.س", descriptionAr: "باقة إنترنت شهرية تُضاف إلى رقمك. " + NOTE, category: "telecom", faceValueSar: 60, pointsCost: 1800, stock: 20 },
  { nameAr: "قسيمة وقود بقيمة 150 ر.س", descriptionAr: "تكفي لعدة تعبئات في المحطات المشاركة. " + NOTE, category: "fuel", faceValueSar: 150, pointsCost: 4300, stock: 10 },
  { nameAr: "قسيمة توصيل طعام بقيمة 60 ر.س", descriptionAr: "رصيد في تطبيق توصيل مشارك. " + NOTE, category: "dining", faceValueSar: 60, pointsCost: 1800, stock: 18 },
  { nameAr: "تذكرتا سينما بقيمة 90 ر.س", descriptionAr: "تذكرتان لأي عرض في دور السينما المشاركة. " + NOTE, category: "other", faceValueSar: 90, pointsCost: 2700, regularPointsCost: 3000, endsInDays: 5, stock: 14 },
  { nameAr: "اشتراك بث ترفيهي لشهر بقيمة 45 ر.س", descriptionAr: "شهر كامل في منصة بث مشاركة. " + NOTE, category: "other", faceValueSar: 45, pointsCost: 1350, stock: 30 },
  { nameAr: "ترقية مقعد طيران بقيمة 500 ر.س", descriptionAr: "ترقية مقعد في رحلة داخلية على ناقل مشارك. " + NOTE, category: "travel", faceValueSar: 500, pointsCost: 14000, stock: 2 },
];

export async function seedSampleRewards(now = new Date()): Promise<number> {
  const [done] = await db.select({ scope: sampleDataStateTable.scope }).from(sampleDataStateTable).where(eq(sampleDataStateTable.scope, LOYALTY_REWARDS_SAMPLE_SCOPE));
  if (done) return 0;
  return db.transaction(async (tx) => {
    const existing = await tx.select({ nameAr: loyaltyRewardsTable.nameAr }).from(loyaltyRewardsTable);
    const have = new Set(existing.map((r) => r.nameAr));
    const rows = SAMPLE_REWARDS.filter((r) => !have.has(r.nameAr)).map(({ endsInDays, ...r }, index) => ({
      ...r,
      isExample: true,
      status: "active" as const,
      sortOrder: 10 + index,
      endsAt: endsInDays ? new Date(now.getTime() + endsInDays * 86_400_000) : null,
    }));
    if (rows.length > 0) await tx.insert(loyaltyRewardsTable).values(rows);
    // The table's timestamp column is named for the purge scope; here it records when the examples were settled.
    await tx.insert(sampleDataStateTable).values({ scope: LOYALTY_REWARDS_SAMPLE_SCOPE }).onConflictDoNothing();
    return rows.length;
  });
}

/**
 * «متجر المكافآت» for «نقاط ريال+» (17 Nov 2026): gift cards at face value, 100 points to the riyal. They stay
 * `isExample` (labelled «مثال») until a rewards supplier (Resal or similar) is signed; the owner switches each one to
 * real in the admin page then. Seeded once per database. The older «نجوم ريال+» examples (priced for another value
 * of a point) are paused, never deleted.
 */
export const SHOP_REWARDS_SCOPE = "shop_rewards_2026_11_seeded";

export const SHOP_REWARDS: RewardSeed[] = [
  { nameAr: "بطاقة هدايا نون بقيمة 50 ريال", descriptionAr: "رمز يصلك في «نقاطي» وعلى إيميلك.", category: "shopping", faceValueSar: 50, pointsCost: 5000, stock: 50 },
  { nameAr: "بطاقة هدايا أمازون بقيمة 100 ريال", descriptionAr: "رمز يصلك في «نقاطي» وعلى إيميلك.", category: "shopping", faceValueSar: 100, pointsCost: 10000, stock: 50 },
  { nameAr: "بطاقة هدايا جرير بقيمة 200 ريال", descriptionAr: "رمز يصلك في «نقاطي» وعلى إيميلك.", category: "shopping", faceValueSar: 200, pointsCost: 20000, stock: 30 },
  { nameAr: "بطاقة هدايا إكسترا بقيمة 300 ريال", descriptionAr: "رمز يصلك في «نقاطي» وعلى إيميلك.", category: "shopping", faceValueSar: 300, pointsCost: 30000, stock: 20 },
  { nameAr: "تذاكر سينما بقيمة 100 ريال", descriptionAr: "رصيد تذاكر يصلك رمزه في «نقاطي».", category: "other", faceValueSar: 100, pointsCost: 10000, stock: 30 },
  { nameAr: "تبرّع بـ 50 ريال عبر منصة إحسان", descriptionAr: "نتبرّع بقيمتها باسمك، ونرسل لك الإيصال.", category: "other", faceValueSar: 50, pointsCost: 5000, stock: 1000 },
  { nameAr: "بطاقة هدايا جرير بقيمة 1,000 ريال", descriptionAr: "الهدف الكبير. رمز يصلك في «نقاطي» وعلى إيميلك.", category: "shopping", faceValueSar: 1000, pointsCost: 100000, stock: 5 },
];

export async function seedShopRewards(): Promise<number> {
  const [done] = await db.select({ scope: sampleDataStateTable.scope }).from(sampleDataStateTable).where(eq(sampleDataStateTable.scope, SHOP_REWARDS_SCOPE));
  if (done) return 0;
  return db.transaction(async (tx) => {
    const old = new Set(SAMPLE_REWARDS.map((r) => r.nameAr));
    const existing = await tx.select({ id: loyaltyRewardsTable.id, nameAr: loyaltyRewardsTable.nameAr, isExample: loyaltyRewardsTable.isExample }).from(loyaltyRewardsTable);
    for (const r of existing) {
      if (r.isExample && old.has(r.nameAr)) await tx.update(loyaltyRewardsTable).set({ status: "paused", updatedAt: new Date() }).where(eq(loyaltyRewardsTable.id, r.id));
    }
    const have = new Set(existing.map((r) => r.nameAr));
    const rows = SHOP_REWARDS.filter((r) => !have.has(r.nameAr)).map(({ endsInDays: _e, ...r }, index) => ({
      ...r,
      isExample: true,
      status: "active" as const,
      sortOrder: index,
      endsAt: null,
    }));
    if (rows.length > 0) await tx.insert(loyaltyRewardsTable).values(rows);
    await tx.insert(sampleDataStateTable).values({ scope: SHOP_REWARDS_SCOPE }).onConflictDoNothing();
    return rows.length;
  });
}

let shopSeed: Promise<number> | null = null;
/** The last attempt, for the program endpoint: added rows, or the (shortened) reason it failed. */
export const shelfState: { added: number | null; error: string | null; at: string | null } = { added: null, error: null, at: null };
/**
 * The rewards-shop seed, once per process, on the first request that lists rewards. It does not wait on the
 * start-up chain (a slow or failed earlier seed there must not leave the old examples on the shelf).
 */
export function ensureShopRewards(): Promise<number> {
  shopSeed ??= seedShopRewards().then(
    (added) => {
      Object.assign(shelfState, { added, error: null, at: new Date().toISOString() });
      return added;
    },
    (err: unknown) => {
      shopSeed = null;
      const msg = err instanceof Error ? err.message : String(err);
      Object.assign(shelfState, { added: null, error: msg.slice(0, 240), at: new Date().toISOString() });
      console.warn(`[rewards] could not set up the rewards shop: ${msg}`);
      return 0;
    },
  );
  return shopSeed;
}
