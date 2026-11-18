/**
 * «بدّل نقاطك» (/rewards), 18 Nov 2026 (Nasser, 21:05: «حط لنا صفحة لاستبدال النقاط، حط جوائز مرة قيمة»): what the
 * points will buy, as examples. No store or rewards supplier has signed yet, so every reward is marked «مثال» and none
 * can be taken. Each costs exactly its value at 100 points to the riyal, the rate the site publishes everywhere.
 */
export type RewardKind = "shop" | "travel" | "ride";

export interface RewardExample {
  id: string;
  /** The store whose logo the tile shows (data/stores.ts in the API). */
  storeSlug: string;
  nameAr: string;
  kind: RewardKind;
  valueSar: number;
}

export const POINTS_PER_SAR = 100;

export const REWARD_KIND_AR: Record<RewardKind, string> = { shop: "تسوّق", travel: "سفر", ride: "توصيل وتنقّل" };

/** Biggest first: the page opens on what the points can add up to. */
export const REWARD_EXAMPLES: readonly RewardExample[] = [
  { id: "almosafer-1000", storeSlug: "almosafer", nameAr: "رصيد سفر من المسافر", kind: "travel", valueSar: 1000 },
  { id: "booking-1000", storeSlug: "booking", nameAr: "رصيد حجوزات بوكينج", kind: "travel", valueSar: 1000 },
  { id: "jarir-1000", storeSlug: "jarir", nameAr: "بطاقة هدايا جرير", kind: "shop", valueSar: 1000 },
  { id: "extra-1000", storeSlug: "extra", nameAr: "بطاقة هدايا إكسترا", kind: "shop", valueSar: 1000 },
  { id: "ikea-500", storeSlug: "ikea", nameAr: "بطاقة هدايا ايكيا", kind: "shop", valueSar: 500 },
  { id: "noon-500", storeSlug: "noon", nameAr: "بطاقة هدايا نون", kind: "shop", valueSar: 500 },
  { id: "amazon-500", storeSlug: "amazon", nameAr: "بطاقة هدايا أمازون", kind: "shop", valueSar: 500 },
  { id: "agoda-500", storeSlug: "agoda", nameAr: "رصيد حجوزات أجودا", kind: "travel", valueSar: 500 },
  { id: "goldenscent-250", storeSlug: "goldenscent", nameAr: "بطاقة هدايا قولدن سنت", kind: "shop", valueSar: 250 },
  { id: "namshi-250", storeSlug: "namshi", nameAr: "بطاقة هدايا نمشي", kind: "shop", valueSar: 250 },
  { id: "hungerstation-100", storeSlug: "hungerstation", nameAr: "رصيد هنقرستيشن", kind: "ride", valueSar: 100 },
  { id: "careem-100", storeSlug: "careem", nameAr: "رصيد كريم", kind: "ride", valueSar: 100 },
];

export const rewardPoints = (r: Pick<RewardExample, "valueSar">): number => Math.round(r.valueSar * POINTS_PER_SAR);
