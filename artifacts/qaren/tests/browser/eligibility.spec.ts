import { expect, test, type Page } from "@playwright/test";
import { fixtureAuth } from "./fixtures/personal-offers";
import { fulfillLoyalty } from "./fixtures/loyalty";

// «أتأهل لها» runs against intercepted catalogue and eligibility answers, so it
// never touches the development database. Card 71 is for Saudis only, card 72
// has no published conditions (unknown), card 73 accepts everyone.
const baseCard = {
  bankId: 1,
  bank: { id: 1, nameAr: "بنك الاختبار", shortNameAr: "الاختبار", website: "https://example.com/apply" },
  imageUrl: null, imageAltAr: null, network: null, tier: null, cardArtColor: "#123456", firstYearFree: false,
  minSalary: 5000, annualFee: 0, foreignTxFee: 2, cashbackRate: 1, cashbackMaxMonthly: null, pointsProgram: null, pointsPerRiyal: null,
  milesProgram: null, milesPerRiyal: null, loungeAccess: false, loungeVisitsPerYear: null,
  benefitsAr: [], travelBenefitsAr: [], insuranceBenefitsAr: [], welcomeBonusAr: null, currentOfferAr: null, categories: ["cashback"],
  isIslamic: false, summaryAr: null, prosAr: [], consAr: [], earnRates: null, rating: 0, computedRating: 0, offersCount: 0,
  source: null, sourceUrl: null, travelInsuranceAr: null, eligibilityAr: null,
  salaryTransferRequired: null as boolean | null, applicantResidency: null as string | null, employerTypes: null as string[] | null,
  updatedAt: "2026-02-01T00:00:00.000Z", createdAt: "2026-01-01T00:00:00.000Z",
};
const saudiOnly = { ...baseCard, id: 71, slug: "el-saudi-only", nameAr: "بطاقة للسعوديين فقط", applicantResidency: "saudi", salaryTransferRequired: true };
const unknown = { ...baseCard, id: 72, slug: "el-unknown", nameAr: "بطاقة بشروط غير معلنة" };
const open = { ...baseCard, id: 73, slug: "el-open", nameAr: "بطاقة للجميع", applicantResidency: "both", salaryTransferRequired: false, employerTypes: ["private", "government"] };
const catalogue = [saudiOnly, unknown, open];

const eligibility = {
  results: [
    { cardId: 71, status: "ineligible", failedAr: ["متاحة للسعوديين فقط"], unknownAr: [] },
    { cardId: 72, status: "unknown", failedAr: [], unknownAr: ["لم يعلن البنك إن كانت متاحة للسعوديين والمقيمين"] },
    { cardId: 73, status: "eligible", failedAr: [], unknownAr: [] },
  ],
  hiddenCount: 1,
  answered: true,
};

const rec = (card: typeof baseCard & { id: number }, rank: number, qualification: unknown) => ({
  card, rank, yearlyRewards: 1200, annualFee: 0, fxCost: 0, netValue: 1200 - rank, eligible: true, breakdown: [], reasonsAr: [], qualification,
});

async function isolate(page: Page) {
  const checks: unknown[] = [];
  const recommendations: Record<string, unknown>[] = [];
  const saves: unknown[] = [];
  await page.route("**/api/**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.pathname.startsWith("/api/__clerk/")) return route.continue();
    const loyalty = fulfillLoyalty(route, url);
    if (loyalty) return loyalty;
    let body: unknown;
    if (request.method() === "POST" && url.pathname === "/api/cards/eligibility") {
      checks.push(request.postDataJSON());
      body = eligibility;
    } else if (request.method() === "POST" && url.pathname === "/api/recommendations/cards") {
      const payload = request.postDataJSON() as Record<string, unknown> & { eligibility?: { showHidden?: boolean } | null };
      recommendations.push(payload);
      const filtered = !!payload.eligibility;
      // Hidden cards come back in their own list, never inside the ranking.
      const results = filtered
        ? [rec(open, 1, eligibility.results[2]), rec(unknown, 2, eligibility.results[1])]
        : [rec(saudiOnly, 1, null), rec(open, 2, null), rec(unknown, 3, null)];
      const hiddenResults = filtered && payload.eligibility?.showHidden ? [rec(saudiOnly, 1, eligibility.results[0])] : [];
      body = { results, hiddenResults, hiddenCount: filtered ? 1 : 0, profileSummaryAr: "إنفاق شهري تجريبي.", disclaimerAr: "تقدير تجريبي.", criterionAr: "صافي القيمة", engine: "test" };
    } else if (request.method() === "PUT" && url.pathname === "/api/me/situation") {
      saves.push(request.postDataJSON());
      body = { situation: request.postDataJSON(), updatedAt: "2026-10-22T10:00:00.000Z" };
    } else if (request.method() === "POST" && url.pathname === "/api/cards/values") {
      body = { results: [] };
    } else if (request.method() !== "GET") {
      throw new Error(`Unexpected write in eligibility test: ${request.method()} ${url.pathname}`);
    } else if (url.pathname === "/api/cards") body = catalogue;
    else if (url.pathname.startsWith("/api/cards/el-")) body = catalogue.find((c) => url.pathname.endsWith(c.slug));
    else if (url.pathname === "/api/banks") body = [baseCard.bank];
    else if (url.pathname === "/api/me/cards") body = [];
    else if (url.pathname === "/api/me/spending-profile") body = { profile: null, updatedAt: null };
    else if (url.pathname === "/api/me/situation") body = { situation: null, updatedAt: null };
    else if (url.pathname === "/api/me") body = { id: "fixture", role: "user" };
    else if (url.pathname === "/api/me/favorites") body = { items: [] };
    else body = [];
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
  });
  return { checks, recommendations, saves };
}

test("the cards list hides a card the visitor can't get, keeps unknown ones marked, and can show it again", async ({ page }) => {
  const { checks } = await isolate(page);
  await fixtureAuth(page, null);
  await page.goto("/cards");

  // Before any answer nothing is hidden and nothing is checked.
  await expect(page.getByTestId("card-row-71")).toBeVisible();
  await expect(page.getByTestId("qualify-bar")).toContainText("البطاقات التي تتأهل لها");
  expect(checks).toEqual([]);

  await page.getByTestId("button-open-situation").click();
  await page.getByTestId("situation-nationality-resident").check();
  await page.getByTestId("button-save-situation").click();

  await expect(page.getByTestId("text-situation-summary")).toContainText("وضعك: مقيم");
  await expect(page.getByTestId("text-hidden-count")).toContainText("أخفينا 1 بطاقة لا تنطبق شروطها عليك");
  await expect(page.getByTestId("card-row-71")).toHaveCount(0);
  await expect(page.getByTestId("card-row-73")).toBeVisible();
  await expect(page.getByTestId("qualify-mark-73")).toHaveCount(0);
  // Unknown never hides; it says to check with the bank.
  await expect(page.getByTestId("qualify-mark-72")).toContainText("تحقق من الشروط لدى البنك");
  expect(checks.at(-1)).toEqual({ nationality: "resident", employer: null, canTransferSalary: null, monthlySalary: null });

  // «أظهرها» lists the hidden card after the results, never inside them.
  await page.getByTestId("button-toggle-hidden").click();
  const hidden = page.getByTestId("hidden-cards");
  await expect(hidden.getByTestId("card-row-71")).toBeVisible();
  await expect(page.getByTestId("table-cards").getByTestId("card-row-71")).toHaveCount(0);
  await expect(page.getByTestId("qualify-mark-71")).toContainText("لا تنطبق عليك");
  await expect(page.getByTestId("qualify-mark-71")).toContainText("متاحة للسعوديين فقط");
  await page.getByTestId("button-toggle-hidden").click();
  await expect(page.getByTestId("hidden-cards")).toHaveCount(0);

  // Entered once: it survives a reload on this device.
  await page.reload();
  await expect(page.getByTestId("text-situation-summary")).toContainText("مقيم");
  await expect(page.getByTestId("card-row-71")).toHaveCount(0);

  // Clearing brings every card back.
  await page.getByTestId("button-open-situation").click();
  await page.getByTestId("button-clear-situation").click();
  await expect(page.getByTestId("card-row-71")).toBeVisible();
  await expect(page.getByTestId("qualify-bar")).toContainText("حدّد وضعك");
});

test("best-card ranks only the cards the visitor qualifies for and says how many were left out", async ({ page }) => {
  const { recommendations } = await isolate(page);
  await fixtureAuth(page, null);
  await page.addInitScript(() => {
    localStorage.setItem("rp.situation.v1", JSON.stringify({
      situation: { nationality: "resident", employer: null, canTransferSalary: null, monthlySalary: null },
      updatedAt: "2026-10-20T00:00:00.000Z", origin: "local",
    }));
  });
  await page.goto("/best-card");
  await expect(page.getByTestId("text-hidden-count")).toContainText("أخفينا 1 بطاقة");
  await expect(page.getByTestId("card-row-71")).toHaveCount(0);
  await expect(page.getByTestId("qualify-mark-72")).toContainText("تحقق من الشروط لدى البنك");
  expect(recommendations.at(-1)?.eligibility).toEqual({
    situation: { nationality: "resident", employer: null, canTransferSalary: null, monthlySalary: null },
    showHidden: false,
  });

  await page.getByTestId("button-toggle-hidden").click();
  await expect(page.getByTestId("hidden-cards").getByTestId("qualify-mark-71")).toContainText("لا تنطبق عليك");
  expect(recommendations.at(-1)?.eligibility).toMatchObject({ showHidden: true });
  // The ranking itself is unchanged: the hidden card has no rank among the results.
  await expect(page.getByText("الترتيب 3 ·")).toHaveCount(0);
});

test("a signed-in visitor's situation is saved to the account", async ({ page }) => {
  const { saves } = await isolate(page);
  await fixtureAuth(page, "user_eligibility_fixture");
  await page.addInitScript(() => { (window as unknown as { __fixtureToken: string }).__fixtureToken = "fixture-token"; });
  await page.goto("/cards");
  await page.getByTestId("button-open-situation").click();
  await page.getByTestId("situation-employer-private").check();
  await page.getByTestId("situation-transfer-false").check();
  await page.getByTestId("button-save-situation").click();
  await expect(page.getByTestId("text-situation-summary")).toContainText("قطاع خاص");
  await expect.poll(() => saves.at(-1)).toEqual({ nationality: null, employer: "private", canTransferSalary: false, monthlySalary: null });
});

test("the card page lists each published condition and «غير معلن» for the rest", async ({ page }) => {
  await isolate(page);
  await fixtureAuth(page, null);
  await page.goto("/cards/el-saudi-only");
  const block = page.getByTestId("card-eligibility");
  await expect(block).toContainText("تحويل الراتب");
  await expect(block).toContainText("مطلوب");
  await expect(block).toContainText("جهات العمل المقبولة");
  await expect(block).toContainText("غير معلن");
  await expect(page.getByTestId("card-eligibility-you")).toContainText("حدّد وضعك");
});
