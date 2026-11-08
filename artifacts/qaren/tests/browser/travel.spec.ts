import { expect, test, type Page } from "@playwright/test";
import { fulfillLoyalty } from "./fixtures/loyalty";

// «جاهز للسفر» runs against intercepted catalogue data so it never reads or
// writes the development database. Three cards cover the honest edge cases:
// a 0% FX card with unlimited lounges, a 2% FX card, and a miles card with an
// unpublished FX fee that must appear only in the facts-only miles group.
const baseCard = {
  bankId: 1,
  bank: { id: 1, nameAr: "بنك الاختبار", website: "https://example.com" },
  imageUrl: null,
  imageAltAr: null,
  network: null,
  tier: null,
  cardArtColor: "#123456",
  firstYearFree: false,
  minSalary: 5000,
  cashbackRate: 1,
  cashbackMaxMonthly: null,
  pointsProgram: null,
  pointsPerRiyal: null,
  milesProgram: null as string | null,
  milesPerRiyal: null as number | null,
  loungeAccess: false,
  loungeVisitsPerYear: null as number | null,
  benefitsAr: [],
  travelBenefitsAr: [],
  insuranceBenefitsAr: [],
  welcomeBonusAr: null,
  currentOfferAr: null,
  categories: ["travel"],
  isIslamic: false,
  summaryAr: null,
  prosAr: [],
  consAr: [],
  earnRates: null,
  rating: 0,
  computedRating: 0,
  offersCount: 0,
  source: null,
  sourceUrl: null,
  travelInsuranceAr: null as string | null,
  updatedAt: "2026-02-01T00:00:00.000Z",
  createdAt: "2026-01-01T00:00:00.000Z",
};
const cards = [
  { ...baseCard, id: 1, slug: "travel-fixture-zero-fx", nameAr: "بطاقة اختبار بلا رسوم عملات", annualFee: 400, foreignTxFee: 0, loungeAccess: true, loungeVisitsPerYear: null, travelInsuranceAr: "تغطية طبية حتى 100,000 دولار" },
  { ...baseCard, id: 2, slug: "travel-fixture-two-fx", nameAr: "بطاقة اختبار برسوم 2%", annualFee: 0, foreignTxFee: 2, updatedAt: "2026-03-01T00:00:00.000Z" },
  { ...baseCard, id: 3, slug: "travel-fixture-miles", nameAr: "بطاقة اختبار الأميال", annualFee: 600, foreignTxFee: null, milesProgram: "برنامج اختبار", milesPerRiyal: 1.5, loungeAccess: true, loungeVisitsPerYear: 4 },
];
const recommendation = {
  results: [
    { rank: 1, card: cards[0], score: 90, yearlyRewards: 520, annualFee: 400, netValue: 120, eligible: true, breakdown: [], reasonsAr: ["بدون رسوم على المشتريات الدولية."] },
    { rank: 2, card: cards[1], score: 70, yearlyRewards: 160, annualFee: 0, netValue: -160, eligible: true, breakdown: [], reasonsAr: [] },
  ],
  profileSummaryAr: "ملخص اختبار",
  disclaimerAr: "إخلاء مسؤولية اختبار",
  engine: "test",
};
const offer = (id: number, category: string, titleAr: string) => ({
  id,
  companyId: 10,
  company: { id: 10, slug: "fixture-airline", nameAr: "طيران الاختبار", category: "flights", brandColor: "#0a6", logoUrl: null, offersCount: 2 },
  titleAr,
  imageUrl: null,
  imageAltAr: null,
  descriptionAr: null,
  category,
  discountType: "percent",
  discountPercent: 15,
  discountValueAr: null,
  bankId: 1,
  bankNameAr: "بنك الاختبار",
  eligibleCards: [{ id: 1, slug: cards[0].slug, nameAr: cards[0].nameAr, bankId: 1, bankNameAr: "بنك الاختبار", network: null, tier: null, cardArtColor: "#123456" }],
  eligibilityAr: null,
  promoCode: null,
  minSpend: null,
  maxDiscount: null,
  startsAt: "2026-01-01T00:00:00.000Z",
  expiresAt: "2027-01-01T00:00:00.000Z",
  daysLeft: 300,
  termsAr: null,
  badges: [],
  status: "active",
  viewsCount: 0,
  source: null,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
});
const offers = [offer(1, "flights", "خصم تذاكر اختبار"), offer(2, "hotels", "خصم فنادق اختبار"), offer(3, "dining", "خصم مطاعم اختبار")];
const companies = [
  { id: 10, slug: "fixture-airline", nameAr: "طيران الاختبار", nameEn: "Fixture Air", category: "flights", brandColor: "#0a6", logoUrl: null, logoAltAr: null, website: null, descriptionAr: null, offersCount: 2, maxDiscountPercent: 15, source: null, updatedAt: "2026-01-01T00:00:00.000Z" },
  { id: 11, slug: "fixture-diner", nameAr: "مطعم الاختبار", nameEn: "Fixture Diner", category: "dining", brandColor: "#a06", logoUrl: null, logoAltAr: null, website: null, descriptionAr: null, offersCount: 1, maxDiscountPercent: 10, source: null, updatedAt: "2026-01-01T00:00:00.000Z" },
];

async function isolateTravel(page: Page) {
  const profiles: Record<string, number>[] = [];
  await page.route("**/api/**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.pathname.startsWith("/api/__clerk/")) return route.continue();
    const loyalty = fulfillLoyalty(route, url);
    if (loyalty) return loyalty;
    let body: unknown;
    if (request.method() === "POST" && url.pathname === "/api/recommendations/cards") {
      profiles.push(request.postDataJSON() as Record<string, number>);
      body = recommendation;
    } else if (request.method() !== "GET") {
      throw new Error(`Unexpected write in travel test: ${request.method()} ${url.pathname}`);
    } else if (url.pathname === "/api/cards") body = cards;
    else if (url.pathname === "/api/offers") body = offers;
    else if (url.pathname === "/api/companies") body = companies;
    else if (url.pathname === "/api/cards/compare") {
      const ids = (url.searchParams.get("ids") || "").split(",").map(Number);
      body = { cards: ids.map((id) => cards.find((card) => card.id === id)).filter(Boolean), highlights: { bestCashback: null, bestTravel: null, lowestFee: null, bestDining: null, bestInternational: null } };
    } else throw new Error(`Unmocked API request in travel test: ${url.pathname}`);
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
  });
  return profiles;
}

test("the trip form produces a boarding pass, FX ranking, lounges, miles group and travel-only offers", async ({ page }) => {
  const profiles = await isolateTravel(page);
  await page.goto("/travel");

  // The default trip (8,000 × 2 trips, 6,000 flights & hotels) is sent to the server engine automatically.
  const pass = page.getByTestId("travel-pass");
  await expect(pass).toBeVisible();
  expect(profiles.length).toBeGreaterThan(0);
  expect(profiles[0]).toMatchObject({ international: 1333, travel: 500, dining: 0, monthlySalary: 15000 });

  await expect(page.getByTestId("text-travel-best-name")).toHaveText(cards[0].nameAr);
  await expect(page.getByTestId("text-travel-fx-cost")).toHaveText("بدون رسوم");
  await expect(page.getByTestId("link-travel-best-details")).toHaveAttribute("href", /\/cards\/travel-fixture-zero-fx$/);
  await expect(page.getByTestId("travel-runner-up-2")).toContainText("بطاقة اختبار برسوم 2%");
  await expect(page.getByTestId("travel-runner-up-2")).toContainText("≈ 160 ر.س");

  // Miles cards stay out of the riyal ranking but are never hidden.
  const miles = page.getByTestId("travel-miles-group");
  await expect(miles).toContainText("بطاقة اختبار الأميال");
  await expect(miles).toContainText("خارج ترتيب الريالات");
  await expect(page.getByTestId("travel-runner-up-3")).toHaveCount(0);

  // FX ranking: the 0% card first with its chip; the unknown-fee card is reported, not ranked.
  const fxRows = page.locator("[data-testid^=fx-row-]");
  await expect(fxRows).toHaveCount(2);
  await expect(fxRows.first()).toContainText("بدون رسوم عملات");
  await expect(fxRows.nth(1)).toContainText("160 ر.س");
  await expect(fxRows.nth(1)).toContainText("320 ر.س");
  await expect(page.getByText("رسومها «غير متوفر» ولم تدخل الترتيب")).toContainText("بطاقة اختبار الأميال");

  // Lounge cards: unlimited access first.
  const lounges = page.locator("[data-testid^=card-row-]");
  await expect(lounges).toHaveCount(2);
  await expect(lounges.first()).toContainText("بطاقة اختبار بلا رسوم عملات");

  // Offers: flights + hotels only, dining excluded; the flights partner is linked.
  await expect(page.locator("[data-testid^=offer-row-]")).toHaveCount(2);
  await expect(page.getByText("خصم مطاعم اختبار")).toHaveCount(0);
  await expect(page.getByTestId("link-travel-partner-fixture-airline")).toHaveAttribute("href", /\/companies\/fixture-airline$/);
  await expect(page.getByTestId("link-travel-partner-fixture-diner")).toHaveCount(0);

  // «آخر تحديث» comes from the newest shown card.
  await expect(page.getByTestId("travel-trust")).toContainText("آخر تحديث");
});

test("the explicit button re-submits and the pass adds a card to the comparison tray", async ({ page }) => {
  const profiles = await isolateTravel(page);
  await page.goto("/travel");
  await expect(page.getByTestId("travel-pass")).toBeVisible();
  const before = profiles.length;
  await page.getByTestId("button-travel-calculate").click();
  await expect.poll(() => profiles.length).toBeGreaterThan(before);

  await page.getByTestId("button-travel-compare-1").click();
  await expect(page.getByTestId("card-compare-tray")).toBeVisible();
  await expect(page.getByTestId("button-travel-compare-1")).toHaveAttribute("aria-pressed", "true");
});
