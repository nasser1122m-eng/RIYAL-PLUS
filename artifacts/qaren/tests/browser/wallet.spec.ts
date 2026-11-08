import { expect, test, type Page } from "@playwright/test";
import { fulfillLoyalty } from "./fixtures/loyalty";

// «صمّم محفظتك» runs against an intercepted wallet plan so it never touches the
// development database. The fixture mirrors the real engine contract: a 2-card
// wallet that beats the best single card, FX charged to one card only, a miles
// card reported but never valued, and the honest «بطاقة واحدة تكفيك» verdict
// once the visitor forces the comparison.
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
  categories: ["cashback"],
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
const diner = { ...baseCard, id: 1, slug: "wallet-fixture-dining", nameAr: "بطاقة اختبار المطاعم", annualFee: 200, foreignTxFee: 2.75 };
const fxFree = { ...baseCard, id: 2, slug: "wallet-fixture-fx", nameAr: "بطاقة اختبار بلا رسوم عملات", annualFee: 0, foreignTxFee: 0 };
const miles = { ...baseCard, id: 3, slug: "wallet-fixture-miles", nameAr: "بطاقة اختبار الأميال", annualFee: 600, foreignTxFee: null, milesProgram: "برنامج اختبار", milesPerRiyal: 1.5 };

const twoCardWallet = {
  size: 2,
  netValue: 3970,
  yearlyRewards: 4320,
  totalFees: 200,
  totalForeignTxCost: 0,
  cards: [
    { card: diner, roleAr: "للمطاعم والبقالة", categories: ["dining", "groceries"], yearlyRewards: 2640, annualFee: 200, foreignTxCost: 0, netValue: 2440 },
    { card: fxFree, roleAr: "للمشتريات الدولية", categories: ["international"], yearlyRewards: 1680, annualFee: 0, foreignTxCost: 0, netValue: 1680 },
  ],
  assignments: [
    { category: "dining", labelAr: "مطاعم", monthlySpend: 2000, cardId: 1, ratePercent: 10, effectiveRatePercent: 10, yearlyValue: 2400 },
    { category: "groceries", labelAr: "بقالة", monthlySpend: 2000, cardId: 1, ratePercent: 1, effectiveRatePercent: 1, yearlyValue: 240 },
    { category: "international", labelAr: "مشتريات دولية", monthlySpend: 1000, cardId: 2, ratePercent: 1.5, effectiveRatePercent: 1.5, yearlyValue: 1680 },
  ],
  reasonsAr: ["تزيد 1,530 ر.س في السنة عن الاكتفاء ببطاقة اختبار المطاعم وحدها."],
};
const planFor = (size: string) => {
  const forcedSingle = size === "three";
  return {
    verdict: forcedSingle ? "none" : "two",
    recommended: forcedSingle ? null : twoCardWallet,
    singleBest: { card: diner, netValue: 2440 },
    gainOverSingle: forcedSingle ? null : 1530,
    alternatives: { two: twoCardWallet, three: null },
    milesCards: [miles],
    excludedUnknownCount: 1,
    candidateCount: 2,
    current: null,
    reasonsAr: forcedSingle
      ? ["لا توجد ثلاث بطاقات مؤهلة يمكن الجمع بينها لهذا الإنفاق.", "بطاقات الأميال لا تدخل في المحفظة لأن قيمة الميل بالريال غير متاحة."]
      : ["بطاقات الأميال لا تدخل في المحفظة لأن قيمة الميل بالريال غير متاحة."],
    minGainSar: 100,
    profileSummaryAr: "ملخص اختبار المحفظة",
    disclaimerAr: "إخلاء مسؤولية اختبار",
    engine: "test",
  };
};

async function isolateWallet(page: Page) {
  const requests: { profile: Record<string, number>; size: string; includeOwnedCards?: boolean }[] = [];
  await page.route("**/api/**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.pathname.startsWith("/api/__clerk/")) return route.continue();
    const loyalty = fulfillLoyalty(route, url);
    if (loyalty) return loyalty;
    let body: unknown;
    if (request.method() === "POST" && url.pathname === "/api/recommendations/wallet") {
      const payload = request.postDataJSON() as (typeof requests)[number];
      requests.push(payload);
      body = planFor(payload.size);
    } else if (request.method() !== "GET") {
      throw new Error(`Unexpected write in wallet test: ${request.method()} ${url.pathname}`);
    } else if (url.pathname === "/api/cards") body = [diner, fxFree, miles];
    else if (url.pathname === "/api/cards/compare") {
      const ids = (url.searchParams.get("ids") || "").split(",").map(Number);
      body = { cards: [diner, fxFree, miles].filter((card) => ids.includes(card.id)), highlights: { bestCashback: null, bestTravel: null, lowestFee: null, bestDining: null, bestGroceries: null } };
    } else throw new Error(`Unmocked API request in wallet test: ${url.pathname}`);
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
  });
  return requests;
}

test("the spending form plans a wallet, shows roles, per-category assignment, FX honesty and the compare hand-off", async ({ page }) => {
  const requests = await isolateWallet(page);
  await page.goto("/wallet");

  const verdict = page.getByTestId("wallet-verdict");
  await expect(verdict).toBeVisible();
  await expect(verdict).toHaveAttribute("data-verdict", "two");
  await expect(verdict).toContainText("محفظة من بطاقتين");
  await expect(page.getByTestId("wallet-net-value")).toContainText("3,970");
  await expect(page.getByTestId("wallet-gain")).toContainText("1,530");

  // The default request is the shared spending profile with the automatic size.
  expect(requests[0]?.size).toBe("auto");
  expect(requests[0]?.profile.monthlySalary).toBe(15000);
  // The wallet starts from the site-wide default spending (no travel or international spend).
  expect(requests[0]?.profile.international).toBe(0);
  expect(requests[0]?.profile.travel).toBe(0);
  expect(requests[0]?.includeOwnedCards).toBe(false);

  // Each card carries its role chip and the assignment table names the paying card per category.
  await expect(page.getByTestId("wallet-card-1")).toContainText("للمطاعم والبقالة");
  await expect(page.getByTestId("wallet-card-2")).toContainText("للمشتريات الدولية");
  // The cards come first; the per-category table waits behind «التفاصيل».
  await page.getByTestId("button-wallet-details").click();
  const assignments = page.getByTestId("wallet-assignments");
  await expect(assignments).toContainText("مشتريات دولية");
  await expect(assignments).toContainText("بطاقة اختبار بلا رسوم عملات");
  await expect(verdict).toContainText("لا شيء"); // no FX cost in this wallet

  // Miles cards are reported, not valued; unknown cards are counted honestly.
  await expect(page.getByTestId("notice-wallet-miles")).toContainText("بطاقة اختبار الأميال");
  await expect(page.getByText("استُبعدت 1 بطاقة")).toBeVisible();

  // An untouched planner keeps the clean URL; a signed-out visitor is offered sign-in to save the cards.
  await expect(page).toHaveURL(/\/wallet$/);
  await expect(page.getByTestId("link-wallet-sign-in")).toHaveAttribute("href", /\/sign-in\?redirect_url=.*wallet%3Fsalary%3D15000/);
  await expect(page.getByTestId("button-wallet-add-cards")).toHaveCount(0);

  // Comparing the wallet pre-fills the compare set with the wallet's cards.
  await page.getByTestId("link-wallet-compare").click();
  await expect(page).toHaveURL(/\/cards\/compare\?ids=1(,|%2C)2/);
  await expect(page.getByRole("columnheader", { name: /بطاقة اختبار المطاعم/ })).toBeVisible();
  await expect(page.getByRole("columnheader", { name: /بطاقة اختبار بلا رسوم عملات/ })).toBeVisible();
});

test("a shared wallet link restores the form, plans immediately, stays in the address bar and can be copied", async ({ page }) => {
  const requests = await isolateWallet(page);
  await page.addInitScript(() => {
    const copies: string[] = [];
    Object.defineProperty(window, "__copies", { value: copies });
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: async (text: string) => void copies.push(text) },
    });
  });
  await page.goto("/wallet?salary=20000&dining=3000&size=two");

  // The first plan request already carries the restored profile; untouched categories keep the planner defaults.
  await expect(page.getByTestId("wallet-verdict")).toHaveAttribute("data-verdict", "two");
  expect(requests).toHaveLength(1);
  expect(requests[0]?.size).toBe("two");
  expect(requests[0]?.profile.monthlySalary).toBe(20000);
  expect(requests[0]?.profile.dining).toBe(3000);
  expect(requests[0]?.profile.travel).toBe(0);
  expect(requests[0]?.profile.international).toBe(0);

  // The form shows the same figures (salary and dining are the first two sliders).
  const sliders = page.locator("[role=slider]");
  await expect(sliders.nth(0)).toHaveAttribute("aria-valuenow", "20000");
  await expect(sliders.nth(1)).toHaveAttribute("aria-valuenow", "3000");
  await expect(page.getByTestId("radio-wallet-size-two")).toBeChecked();

  // The address bar is rewritten to the full canonical wallet (every category + size).
  await expect(page).toHaveURL(/\/wallet\?salary=20000&dining=3000&travel=0&groceries=1500&fuel=500&online=1000&shopping=1000&international=0&other=1000&size=two$/);

  // Changing the wallet updates the link after the usual debounce, replacing the entry instead of piling up history.
  const historyBefore = await page.evaluate(() => window.history.length);
  await page.getByTestId("radio-wallet-size-auto").check();
  await expect(page).toHaveURL(/size=auto$/);
  await expect.poll(() => requests.length).toBe(2);
  expect(requests[1]?.size).toBe("auto");
  expect(await page.evaluate(() => window.history.length)).toBe(historyBefore);

  // Copying hands the visitor exactly the URL that reproduces this wallet.
  await page.getByTestId("button-wallet-copy-link").click();
  await expect(page.getByTestId("button-wallet-copy-link")).toContainText("تم نسخ الرابط");
  const copied = await page.evaluate(() => (window as unknown as { __copies: string[] }).__copies);
  expect(copied).toHaveLength(1);
  expect(copied[0]).toBe(page.url());
  expect(copied[0]).toMatch(/\/wallet\?salary=20000&dining=3000&.*&size=auto$/);

  // Opening the copied link brings the same wallet back.
  await page.goto(copied[0]!);
  await expect(page.getByTestId("radio-wallet-size-auto")).toBeChecked();
  await expect(sliders.nth(0)).toHaveAttribute("aria-valuenow", "20000");
  await expect(sliders.nth(1)).toHaveAttribute("aria-valuenow", "3000");
  await expect.poll(() => requests.length).toBe(3);
  expect(requests[2]?.profile.monthlySalary).toBe(20000);
  expect(requests[2]?.size).toBe("auto");
});

test("forcing three cards is answered honestly and the alternatives strip switches sizes", async ({ page }) => {
  const requests = await isolateWallet(page);
  await page.goto("/wallet");
  await expect(page.getByTestId("wallet-verdict")).toHaveAttribute("data-verdict", "two");

  await page.getByTestId("radio-wallet-size-three").check();
  await expect(page.getByTestId("wallet-verdict")).toHaveAttribute("data-verdict", "none");
  await expect(page.getByTestId("wallet-verdict")).toContainText("لا توجد ثلاث بطاقات مؤهلة");
  await expect.poll(() => requests.at(-1)?.size).toBe("three");

  // The strip still lists the two-card wallet and clicking it switches the size back.
  const strip = page.getByTestId("wallet-alternatives");
  await expect(strip).toContainText("لا توجد تركيبة مجدية بهذا العدد");
  await page.getByTestId("button-wallet-show-two").click();
  await expect(page.getByTestId("radio-wallet-size-two")).toBeChecked();
  await expect(page.getByTestId("wallet-verdict")).toHaveAttribute("data-verdict", "two");
  await expect.poll(() => requests.at(-1)?.size).toBe("two");

  // The planner is reachable from the calculators hub and links back to the single-card calculator.
  await page.getByTestId("link-wallet-best-card").click();
  await expect(page).toHaveURL(/\/best-card$/);
});
