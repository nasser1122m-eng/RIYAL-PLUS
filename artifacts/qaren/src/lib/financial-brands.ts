/**
 * Institutions shown in the homepage logo strip.
 *
 * Edit this one array to add, remove or reorder logos. Rules:
 * - Only list institutions whose products are actually on Riyal Plus
 *   (banks with listed cards, investment platforms with a review page).
 * - Logos are the institutions' own artwork, bundled under public/assets/brands
 *   with provenance in public/assets/brands/sources.json. Never draw or
 *   generate a replacement mark.
 * - The strip says these are institutions we compare, not partners. Do not
 *   relabel it as partnerships unless a real commercial agreement exists.
 * - `width`/`height` are the file's intrinsic size, so the browser reserves
 *   the right space before the image loads (no layout shift).
 * - `showName` is for icon-only marks that would be unrecognisable alone.
 */
export type FinancialBrand = {
  key: string;
  nameAr: string;
  file: string;
  width: number;
  height: number;
  showName?: boolean;
};

export const FINANCIAL_BRANDS: readonly FinancialBrand[] = [
  { key: "alrajhi", nameAr: "مصرف الراجحي", file: "institutions/alrajhi.svg", width: 800, height: 285 },
  { key: "snb", nameAr: "البنك الأهلي السعودي", file: "institutions/snb.svg", width: 159, height: 42 },
  { key: "derayah", nameAr: "دراية المالية", file: "derayah.png", width: 352, height: 320, showName: true },
  { key: "riyad", nameAr: "بنك الرياض", file: "institutions/riyad.svg", width: 183, height: 55 },
  { key: "sahm", nameAr: "سهم كابيتال", file: "sahm.png", width: 436, height: 172 },
  { key: "sab", nameAr: "البنك السعودي الأول", file: "institutions/sab.svg", width: 197, height: 54 },
  { key: "lendo", nameAr: "لندو", file: "lendo.svg", width: 107, height: 35 },
  { key: "albilad", nameAr: "بنك البلاد", file: "institutions/albilad.svg", width: 156, height: 49 },
  { key: "raqamyah", nameAr: "رقمية", file: "raqamyah.png", width: 1112, height: 481 },
  { key: "alinma", nameAr: "مصرف الإنماء", file: "institutions/alinma.png", width: 200, height: 76 },
  { key: "manafa", nameAr: "منافع", file: "manafa.png", width: 128, height: 128, showName: true },
  { key: "anb", nameAr: "البنك العربي الوطني", file: "institutions/anb.png", width: 305, height: 160 },
  { key: "aseel", nameAr: "أصيل", file: "aseel.png", width: 250, height: 248, showName: true },
  { key: "bsf", nameAr: "البنك السعودي الفرنسي", file: "institutions/bsf.svg", width: 500, height: 155 },
  { key: "abyan", nameAr: "أبيان كابيتال", file: "abyan.svg", width: 119, height: 119, showName: true },
  { key: "alrajhi-capital", nameAr: "صناديق الراجحي المالية", file: "alrajhi-capital.png", width: 2832, height: 987 },
];

export function brandFileUrl(file: string): string {
  const base = import.meta.env.BASE_URL || "/";
  return `${base.endsWith("/") ? base : `${base}/`}assets/brands/${file}`;
}
