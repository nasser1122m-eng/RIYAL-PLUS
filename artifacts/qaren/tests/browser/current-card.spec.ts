import { expect, test, type Page } from "@playwright/test";
import { fixtureAuth } from "./fixtures/personal-offers";
import { fulfillLoyalty } from "./fixtures/loyalty";

// «هل بطاقتك الحالية تخسّرك؟» runs against intercepted catalogue and check
// answers, so it never touches the development database. The fixture mirrors
// the engine contract: a card that loses to the best card, the best card
// itself, and a miles card whose riyal value is never invented.
const baseCard = {
  bankId: 1,
  bank: { id: 1, nameAr: "بنك الاختبار", shortNameAr: "الاختبار", website: "https://example.com/apply" },
  imageUrl: null, imageAltAr: null, network: null, tier: null, cardArtColor: "#123456", firstYearFree: false,
  minSalary: 5000, annualFee: 0, foreignTxFee: 2, cashbackRate: 1, cashbackMaxMonthly: null, pointsProgram: null, pointsPerRiyal: null,
  milesProgram: null as string | null, milesPerRiyal: null as number | null, loungeAccess: false, loungeVisitsPerYear: null,
  benefitsAr: [], travelBenefitsAr: [], insuranceBenefitsAr: [], welcomeBonusAr: null, currentOfferAr: null, categories: ["cashback"],
  isIslamic: false, summaryAr: null, prosAr: [], consAr: [], earnRates: null, rating: 0, computedRating: 0, offersCount: 0,
  source: null, sourceUrl: null, travelInsuranceAr: null, updatedAt: "2026-02-01T00:00:00.000Z", createdAt: "2026-01-01T00:00:00.000Z",
};
const flat = { ...baseCard, id: 61, slug: "cc-fixture-flat", nameAr: "بطاقة اختبار الاسترداد الثابت", annualFee: 200 };
const best = { ...baseCard, id: 62, slug: "cc-fixture-best", nameAr: "بطاقة اختبار المطاعم" };
const miles = { ...baseCard, id: 63, slug: "cc-fixture-miles", nameAr: "بطاقة اختبار الأميال", milesProgram: "برنامج اختبار", milesPerRiyal: 1 };
const catalogue = [flat, best, miles];

const estimate = (card: typeof baseCard & { id: number }, netValue: number | null, extra: Record<string, unknown> = {}) => ({
  card, rank: null, yearlyRewards: netValue == null ? null : netValue + card.annualFee, annualFee: card.annualFee, fxCost: 0, netValue,
  eligible: true, breakdown: [], reasonsAr: [], ...extra,
});

function answer(cardId: number) {
  const current = catalogue.find((c) => c.id === cardId)!;
  const top = estimate(best, 1880, { rank: 1 });
  const common = { best: top, compared: top, mode: "best", marginSar: 100, criterionAr: "صافي القيمة السنوية لإنفاقك (المكافآت − الرسوم السنوية − رسوم العملات الأجنبية)", profileSummaryAr: "إنفاق شهري تجريبي.", disclaimerAr: "تقدير تجريبي؛ تحقق من الشروط لدى البنك.", engine: "test" };
  if (cardId === best.id) {
    return { ...common, current: { ...estimate(best, 1880), status: "valued", missingAr: [] }, isCurrentBest: true, gap: 0, verdict: "best", reasons: [] };
  }
  if (cardId === miles.id) {
    return { ...common, current: { ...estimate(miles, null), status: "miles", missingAr: ["بطاقة أميال، ولا نحوّل الأميال إلى ريالات"] }, isCurrentBest: false, gap: null, verdict: "unvalued", reasons: [] };
  }
  return {
    ...common,
    current: { ...estimate(current, 680), status: "valued", missingAr: [] },
    isCurrentBest: false, gap: 1200, verdict: "gap",
    reasons: [
      { kind: "category", category: "dining", labelAr: "مطاعم", current: 120, best: 1200, impact: 1080, currentRatePercent: 1, bestRatePercent: 10 },
      { kind: "annual_fee", category: null, labelAr: "الرسوم السنوية", current: 200, best: 0, impact: 200, currentRatePercent: null, bestRatePercent: null },
      { kind: "category", category: "groceries", labelAr: "بقالة", current: 180, best: 100, impact: -80, currentRatePercent: 1, bestRatePercent: 0.5 },
    ],
  };
}

async function isolate(page: Page) {
  const checks: { cardId: number; compareCardId: number | null; profile: Record<string, number> }[] = [];
  const saves: unknown[] = [];
  const events: { name: string; data?: Record<string, unknown> }[] = [];
  await page.exposeFunction("__recordEvent", (name: string, data?: Record<string, unknown>) => { events.push({ name, data }); });
  await page.addInitScript(() => {
    (window as unknown as { umami: unknown }).umami = {
      track: (name: string, data?: Record<string, unknown>) => (window as unknown as { __recordEvent: (n: string, d?: unknown) => void }).__recordEvent(name, data),
    };
  });
  await page.route("**/api/**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.pathname.startsWith("/api/__clerk/")) return route.continue();
    const loyalty = fulfillLoyalty(route, url);
    if (loyalty) return loyalty;
    let body: unknown;
    let status = 200;
    if (request.method() === "POST" && url.pathname === "/api/recommendations/current-card") {
      const payload = request.postDataJSON() as (typeof checks)[number];
      checks.push(payload);
      body = answer(payload.cardId);
    } else if (request.method() === "POST" && url.pathname === "/api/me/cards") {
      saves.push(request.postDataJSON());
      body = { id: 9100, cardId: (request.postDataJSON() as { cardId: number }).cardId };
      status = 201;
    } else if (request.method() !== "GET") {
      throw new Error(`Unexpected write in current-card test: ${request.method()} ${url.pathname}`);
    } else if (url.pathname === "/api/cards") body = catalogue;
    else if (url.pathname === "/api/me/cards") body = [];
    else if (url.pathname === "/api/me/spending-profile") body = { profile: null, updatedAt: null };
    else if (url.pathname === "/api/me") body = { id: "fixture", role: "user" };
    else if (url.pathname === "/api/me/favorites") body = { items: [] };
    else if (url.pathname === "/api/me/email-digest") body = { enabled: false, email: "fixture@example.test", optedInAt: null, inviteShown: true, lastSentAt: null };
    else throw new Error(`Unmocked API request in current-card test: ${url.pathname}`);
    await route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
  });
  return { checks, saves, events };
}

// The site-wide default (src/lib/spending.ts): best-card, the wallet and card pages start here too.
const SITE_DEFAULT = { monthlySalary: 15000, dining: 1000, travel: 0, groceries: 1500, fuel: 500, online: 1000, shopping: 1000, international: 0, monthlySpend: 6000 };

test("picking a card that loses shows the yearly gap with its criterion and reasons, and a link that restores it", async ({ page }) => {
  const { checks, events } = await isolate(page);
  await fixtureAuth(page, null);
  await page.goto("/current-card");
  await expect(page.getByText("اختر البطاقة التي تستخدمها اليوم")).toBeVisible();
  expect(checks).toEqual([]);

  await page.getByTestId("input-cc-card-search").fill("الثابت");
  await page.getByTestId("button-cc-pick-61").click();

  const result = page.getByTestId("cc-result");
  await expect(result).toHaveAttribute("data-verdict", "gap");
  await expect(page.getByTestId("cc-answer")).toContainText("تخسر نحو");
  await expect(page.getByTestId("text-cc-gap")).toContainText("1,200");
  await expect(page.getByTestId("cc-answer")).toContainText("مقارنة بـبطاقة اختبار المطاعم");
  await expect(page.getByTestId("text-cc-current-net")).toContainText("680");
  await expect(page.getByTestId("text-cc-best-net")).toContainText("1,880");
  await expect(page.getByTestId("text-cc-criterion")).toContainText("صافي القيمة السنوية لإنفاقك");
  const reasons = page.getByTestId("cc-reasons");
  await expect(reasons).toContainText("مطاعم");
  await expect(reasons).toContainText("الرسوم السنوية");
  await expect(reasons).toContainText("وتتفوق بطاقتك في: بقالة");
  await expect(page.getByTestId("link-cc-apply")).toHaveAttribute("href", "https://example.com/apply");
  await expect(page.getByTestId("link-cc-details")).toHaveAttribute("href", "/cards/cc-fixture-best");
  // Signed out, there is nothing to save to.
  await expect(page.getByTestId("button-cc-save")).toHaveCount(0);

  // The unified default spending was sent, and the address carries the whole state.
  expect(checks.at(-1)).toEqual({ cardId: 61, compareCardId: null, profile: SITE_DEFAULT });
  await expect(page).toHaveURL(/\/current-card\?card=cc-fixture-flat&salary=15000&dining=1000&travel=0&groceries=1500&fuel=500&online=1000&shopping=1000&international=0&other=1000$/);

  // The page fits a 390px phone without sideways scrolling.
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(await page.evaluate(() => window.innerWidth));

  // Analytics: started, shown with a bucket, next action — never an amount.
  await page.getByTestId("button-cc-share").click();
  const names = events.map((e) => e.name);
  expect(names).toEqual(expect.arrayContaining(["current_card_check_started", "current_card_result_shown", "current_card_next_action"]));
  expect(events.find((e) => e.name === "current_card_result_shown")?.data).toMatchObject({ verdict: "gap", gap_bucket: "1000_2000", mode: "best" });
  for (const e of events) expect(JSON.stringify(e.data ?? {})).not.toMatch(/1200|1,200|680|1880|15000/);

  // Opening the shared link answers straight away with the same inputs.
  const shared = page.url().replace("dining=1000", "dining=3000");
  await page.goto(shared);
  await expect(page.getByTestId("cc-result")).toHaveAttribute("data-verdict", "gap");
  expect(checks.at(-1)).toEqual({ cardId: 61, compareCardId: null, profile: { ...SITE_DEFAULT, dining: 3000, monthlySpend: 8000 } });
});

test("a card that is already the best is praised, with no apply push", async ({ page }) => {
  await isolate(page);
  await fixtureAuth(page, null);
  await page.goto("/current-card?card=cc-fixture-best");
  await expect(page.getByTestId("cc-result")).toHaveAttribute("data-verdict", "best");
  await expect(page.getByTestId("cc-answer")).toContainText("بطاقتك هي الأفضل لإنفاقك");
  await expect(page.getByTestId("cc-answer")).toContainText("اختيار موفّق");
  await expect(page.getByTestId("link-cc-apply")).toHaveCount(0);
  await expect(page.getByTestId("button-cc-compare")).toHaveCount(0);
  await expect(page.getByTestId("text-cc-gap")).toHaveCount(0);
});

test("missing data on the chosen card is named and no gap is invented; a card page compares with itself", async ({ page }) => {
  const { checks } = await isolate(page);
  await fixtureAuth(page, null);
  await page.goto("/current-card?card=cc-fixture-miles");
  await expect(page.getByTestId("cc-result")).toHaveAttribute("data-verdict", "unvalued");
  await expect(page.getByTestId("text-cc-missing")).toContainText("لا نحوّل الأميال إلى ريالات");
  await expect(page.getByTestId("text-cc-current-net")).toContainText("أميال");
  await expect(page.getByTestId("text-cc-gap")).toHaveCount(0);
  await expect(page.getByTestId("link-cc-apply")).toHaveCount(0);

  // «قارن بطاقتك الحالية بهذه» from a card page sends that card as the comparison.
  await page.goto("/current-card?vs=cc-fixture-best");
  await expect(page.getByTestId("cc-vs-card")).toContainText("بطاقة اختبار المطاعم");
  await page.getByTestId("input-cc-card-search").fill("الثابت");
  await page.getByTestId("button-cc-pick-61").click();
  await expect(page.getByTestId("cc-result")).toBeVisible();
  expect(checks.at(-1)).toMatchObject({ cardId: 61, compareCardId: 62 });
  await expect(page).toHaveURL(/card=cc-fixture-flat&vs=cc-fixture-best&/);

  // «لا أملك بطاقة» goes to best-card with the same spending.
  await page.getByTestId("button-cc-change-card").click();
  await expect(page.getByTestId("link-cc-no-card")).toHaveAttribute("href", /^\/best-card\?salary=15000&dining=1000/);
});

test("signed in, the current card is saved to «بطاقاتي» in one tap", async ({ page }) => {
  const { saves } = await isolate(page);
  await fixtureAuth(page, "fixture-a");
  await page.goto("/current-card?card=cc-fixture-flat");
  await page.getByTestId("button-cc-save").click();
  await expect(page.getByTestId("text-cc-owned")).toContainText("في بطاقاتي");
  expect(saves).toEqual([{ cardId: 61 }]);
});
