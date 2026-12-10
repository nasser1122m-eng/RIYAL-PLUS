// ريال+: partners' cashback, as a page for showing only (10 Dec 2026, the owner's word: «حطها بس عشان ناخذ صور
// لها»). The design tool's version read partners and claims from its own database and read a bill's photo with
// its AI service; the site has neither a partner nor that service yet. So this file answers with examples, every
// one of them said to be an example on the page, under names no shop carries. The design's own file is kept
// under .base44/lib/cashback-fns.js for the day there are partners.
import { createServerFn } from "@/app/shim/start";
import { requireUser } from "@/app/lib/auth-middleware";

const EXAMPLE_PARTNERS = [
  { id: "ex-1", name_ar: "مقهى (مثال)", category: "coffee", cashback_pct: 15, city: "الرياض", address_ar: "حي العليا", lat: 24.6949, lng: 46.6849, perk_ar: "" },
  { id: "ex-2", name_ar: "مطعم (مثال)", category: "food", cashback_pct: 10, city: "الرياض", address_ar: "حي الملقا", lat: 24.8105, lng: 46.6092, perk_ar: "" },
  { id: "ex-3", name_ar: "سوبرماركت (مثال)", category: "groceries", cashback_pct: 5, city: "الرياض", address_ar: "حي الياسمين", lat: 24.8263, lng: 46.6411, perk_ar: "" },
  { id: "ex-4", name_ar: "صيدلية (مثال)", category: "pharmacy", cashback_pct: 8, city: "الرياض", address_ar: "حي النخيل", lat: 24.7436, lng: 46.6171, perk_ar: "" },
  { id: "ex-5", name_ar: "محطة وقود (مثال)", category: "fuel", cashback_pct: 5, city: "الرياض", address_ar: "طريق الملك فهد", lat: 24.7311, lng: 46.6701, perk_ar: "" },
  { id: "ex-6", name_ar: "متجر (مثال)", category: "retail", cashback_pct: 20, city: "الرياض", address_ar: "حي حطين", lat: 24.7672, lng: 46.6018, perk_ar: "" },
];

// Bills as they would read after being claimed: the cashback is the partner's rate over the bill's total.
const EXAMPLE_CLAIMS = [
  { id: "c-1", partner_name: "مطعم (مثال)", category: "food", total: 240, cashback: 24, destination: "travel", status: "paid", created_date: "2026-12-08" },
  { id: "c-2", partner_name: "مقهى (مثال)", category: "coffee", total: 60, cashback: 9, destination: "travel", status: "paid", created_date: "2026-12-06" },
  { id: "c-3", partner_name: "سوبرماركت (مثال)", category: "groceries", total: 520, cashback: 26, destination: "home", status: "paid", created_date: "2026-12-03" },
  { id: "c-4", partner_name: "متجر (مثال)", category: "retail", total: 350, cashback: 70, destination: "car", status: "paid", created_date: "2026-11-29" },
  { id: "c-5", partner_name: "صيدلية (مثال)", category: "pharmacy", total: 125, cashback: 10, destination: "invest", status: "paid", created_date: "2026-11-27" },
];

export const getCashbackOverview = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async () => {
    const byDestination = { travel: 0, home: 0, car: 0, invest: 0 };
    let earned = 0;
    for (const claim of EXAMPLE_CLAIMS) {
      earned += claim.cashback;
      byDestination[claim.destination] += claim.cashback;
    }
    return {
      example: true,
      partners: EXAMPLE_PARTNERS,
      claims: EXAMPLE_CLAIMS,
      totals: { earned, count: EXAMPLE_CLAIMS.length, byDestination },
    };
  });
