import { expect, test, type Page } from "@playwright/test";
import { fixtureAuth, setAccount } from "./fixtures/personal-offers";
import { fulfillLoyalty } from "./fixtures/loyalty";

// «وين أدفع اليوم؟» runs against intercepted catalogue and purchase answers so it
// never touches the development database. The fixture mirrors the engine
// contract: a cashback card that wins with an applicable offer, a points card,
// a miles card that is listed but never valued, and an unpublished rate.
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
  annualFee: 0,
  foreignTxFee: 2,
  cashbackRate: 1,
  cashbackMaxMonthly: null,
  pointsProgram: null,
  pointsPerRiyal: null,
  milesProgram: null as string | null,
  milesPerRiyal: null as number | null,
  loungeAccess: false,
  loungeVisitsPerYear: null,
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
  travelInsuranceAr: null,
  updatedAt: "2026-02-01T00:00:00.000Z",
  createdAt: "2026-01-01T00:00:00.000Z",
};
const cashback = { ...baseCard, id: 41, slug: "pay-fixture-cashback", nameAr: "بطاقة اختبار الاسترداد" };
const points = { ...baseCard, id: 42, slug: "pay-fixture-points", nameAr: "بطاقة اختبار النقاط" };
const miles = { ...baseCard, id: 43, slug: "pay-fixture-miles", nameAr: "بطاقة اختبار الأميال", milesProgram: "برنامج اختبار", milesPerRiyal: 1 };
const unknown = { ...baseCard, id: 44, slug: "pay-fixture-unknown", nameAr: "بطاقة اختبار غير المعلنة" };
const catalogue = [cashback, points, miles, unknown];

const store = {
  id: 7, slug: "pay-fixture-store", nameAr: "متجر الاختبار", nameEn: "Fixture Store", category: "delivery", brandColor: "#aa0000",
  logoUrl: null, logoAltAr: null, website: null, descriptionAr: null, offersCount: 1, maxDiscountPercent: 10, source: null,
  updatedAt: "2026-02-01T00:00:00.000Z", createdAt: "2026-01-01T00:00:00.000Z",
};
const offer = {
  id: 501, titleAr: "خصم 10% لحاملي بطاقة الاسترداد", expiresAt: "2026-12-31T00:00:00.000Z", minSpend: null, maxDiscount: 30,
};

const row = (card: typeof baseCard & { id: number }, extra: Record<string, unknown>) => ({
  card, status: "valued", rank: null, rewardKind: "cashback", ratePercent: null, rewardValue: null, pointsEarned: null, milesEarned: null,
  capApplied: false, monthlyCap: null, fxFeePercent: 2, fxCost: null, offer: null, offerSaving: null, offerMinSpendUnmet: false, totalValue: null, ...extra,
});

function answer(amount: number, ids: number[]) {
  const results = [
    row(cashback, { rank: 1, ratePercent: 5, rewardValue: amount * 0.05, offer, offerSaving: amount * 0.1, totalValue: amount * 0.15 }),
    row(points, { rank: 2, rewardKind: "points", ratePercent: 2, rewardValue: amount * 0.02, pointsEarned: amount * 2, totalValue: amount * 0.02 }),
    row(miles, { status: "miles", rewardKind: "miles", milesEarned: amount }),
    row(unknown, { status: "unknown" }),
  ].filter((r) => ids.includes(r.card.id));
  return {
    amount, category: "online", categoryLabelAr: "تسوق إلكتروني", categorySource: "company", company: store, results,
    disclaimerAr: "تقدير لعملية واحدة؛ تحقق من الشروط لدى البنك.", engine: "test",
  };
}

async function isolate(page: Page, wallets: Record<string, number[]> = {}) {
  const requests: { cardIds: number[]; amount: number; companySlug?: string; category?: string }[] = [];
  const control = { holdPurchase: null as Promise<void> | null };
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
    if (request.method() === "POST" && url.pathname === "/api/recommendations/purchase") {
      const payload = request.postDataJSON() as (typeof requests)[number];
      requests.push(payload);
      body = answer(payload.amount, payload.cardIds);
      await control.holdPurchase;
    } else if (request.method() !== "GET") {
      throw new Error(`Unexpected write in where-to-pay test: ${request.method()} ${url.pathname}`);
    } else if (url.pathname === "/api/cards") body = catalogue;
    else if (url.pathname === "/api/companies") body = [store];
    else if (url.pathname === "/api/me/cards") {
      const user = await page.evaluate(() => (window as unknown as { __fixtureUser: string | null }).__fixtureUser);
      body = (wallets[user ?? ""] ?? []).map((cardId, i) => ({ id: 9000 + i, cardId, card: catalogue.find((c) => c.id === cardId) }));
    } else if (url.pathname === "/api/me") body = { id: "fixture", role: "user" };
    else if (url.pathname === "/api/me/favorites") body = { items: [] };
    else if (url.pathname === "/api/me/email-digest") body = { enabled: false, email: "fixture@example.test", optedInAt: null, inviteShown: true, lastSentAt: null };
    else throw new Error(`Unmocked API request in where-to-pay test: ${url.pathname}`);
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
  });
  return { requests, events, control };
}

test("a signed-out visitor adds cards, picks a store and gets one card with the reason, kept on this device only", async ({ page }) => {
  const { requests, events, control } = await isolate(page);
  await fixtureAuth(page, null);
  await page.goto("/where-to-pay");
  await expect(page.getByText("أضف بطاقة واحدة على الأقل")).toBeVisible();

  for (const [query, id] of [["الاسترداد", 41], ["النقاط", 42], ["الأميال", 43], ["غير المعلنة", 44]] as const) {
    await page.getByTestId("input-pay-card-search").fill(query);
    await page.getByTestId(`button-pay-add-${id}`).click();
  }
  await expect(page.getByTestId("list-pay-cards").locator("li")).toHaveCount(4);
  await page.getByTestId("button-pay-store-pay-fixture-store").click();
  await page.getByRole("button", { name: "500", exact: true }).click();

  const answerCard = page.getByTestId("pay-answer");
  await expect(answerCard).toContainText("بطاقة اختبار الاسترداد");
  await expect(page.getByTestId("text-pay-reason")).toContainText("استرداد على تسوق إلكتروني");
  await expect(page.getByTestId("text-pay-reason")).toContainText("خصم 10%");
  await expect(page.getByTestId("text-pay-total")).toContainText("75");
  await expect(page.getByText("الترتيب: أعلى قيمة تقديرية لهذه العملية = المكافأة + خصم العرض")).toBeVisible();

  // Miles are listed but never priced; unpublished rates say so.
  await expect(page.getByTestId("pay-row-43")).toContainText("أميال");
  await expect(page.getByTestId("pay-row-43")).toContainText("لا نحوّل الأميال إلى ريالات");
  await expect(page.getByTestId("pay-row-44")).toContainText("غير معلن");

  // Editing the amount hides the old answer at once; it never sits next to the new inputs.
  let release!: () => void;
  control.holdPurchase = new Promise<void>((resolve) => { release = resolve; });
  await page.getByTestId("input-pay-amount").fill("300");
  await expect(page.getByTestId("pay-answer")).toHaveCount(0);
  release();
  control.holdPurchase = null;
  await expect(page.getByTestId("text-pay-total")).toContainText("45");
  await page.getByRole("button", { name: "500", exact: true }).click();
  await expect(page.getByTestId("text-pay-total")).toContainText("75");

  // The address carries the store and amount, never card ids.
  await expect(page).toHaveURL(/\/where-to-pay\?store=pay-fixture-store&amount=500$/);
  const last = requests.at(-1)!;
  expect(last).toEqual({ cardIds: [41, 42, 43, 44], amount: 500, companySlug: "pay-fixture-store" });
  expect(await page.evaluate(() => localStorage.getItem("rp-where-to-pay-cards"))).toBe("[41,42,43,44]");

  // The page fits a 390px phone without sideways scrolling.
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(await page.evaluate(() => window.innerWidth));

  // Analytics never carries the amount.
  expect(events.map((e) => e.name)).toEqual(expect.arrayContaining(["tool_opened", "where_to_pay_target", "calculator_result_shown"]));
  for (const e of events) expect(JSON.stringify(e.data ?? {})).not.toMatch(/500|amount/);

  // Coming back restores the cards from this device and answers straight away.
  await page.goto("/where-to-pay?store=pay-fixture-store&amount=200");
  await expect(page.getByTestId("text-pay-total")).toContainText("30");
});

test("a card page link adds that card, and an unknown store or no ranked card is answered honestly", async ({ page }) => {
  await isolate(page);
  await fixtureAuth(page, null);
  await page.goto("/where-to-pay?add=43&store=pay-fixture-store");
  await expect(page.getByTestId("list-pay-cards")).toContainText("بطاقة اختبار الأميال");
  await expect(page.getByText("لا نستطيع تقدير قيمة هذه العملية بالريال")).toBeVisible();
  await expect(page.getByTestId("pay-answer")).toHaveCount(0);
  await expect(page).toHaveURL(/\/where-to-pay\?store=pay-fixture-store$/);

  // The added card is remembered on this device right away, even before sign-in state loads.
  expect(await page.evaluate(() => localStorage.getItem("rp-where-to-pay-cards"))).toBe("[43]");
  await page.goto("/where-to-pay?store=not-in-directory");
  await expect(page.getByText("هذا المتجر غير موجود في دليلنا الآن")).toBeVisible();
});

test("signed in, the selection is the account's saved wallet (even when empty), never this device's picks, and follows account changes", async ({ page }) => {
  const { requests } = await isolate(page, { "fixture-a": [], "fixture-b": [41] });
  await fixtureAuth(page, "fixture-a");
  await page.addInitScript(() => { if (!sessionStorage.getItem("seeded")) { sessionStorage.setItem("seeded", "1"); localStorage.setItem("rp-where-to-pay-cards", "[42,43]"); } });
  await page.goto("/where-to-pay?store=pay-fixture-store");

  // An empty wallet replaces the device picks: nothing is ranked for cards this account does not hold.
  await expect(page.getByText("أضف بطاقة واحدة على الأقل")).toBeVisible();
  await expect(page.getByTestId("list-pay-cards")).toHaveCount(0);
  await expect(page.getByTestId("pay-answer")).toHaveCount(0);
  expect(requests).toEqual([]);

  // Another account in the same document gets its own wallet only.
  await setAccount(page, "fixture-b");
  await expect(page.getByTestId("text-pay-from-wallet")).toBeVisible();
  await expect(page.getByTestId("list-pay-cards").locator("li")).toHaveCount(1);
  await expect(page.getByTestId("pay-answer")).toContainText("بطاقة اختبار الاسترداد");
  expect(requests.every((r) => JSON.stringify(r.cardIds) === "[41]")).toBe(true);

  // Signing out brings back this device's picks; the signed-in wallet was never written to the device.
  await setAccount(page, null);
  await expect(page.getByTestId("list-pay-cards")).toContainText("بطاقة اختبار النقاط");
  await expect(page.getByTestId("list-pay-cards")).toContainText("بطاقة اختبار الأميال");
  await expect(page.getByTestId("list-pay-cards")).not.toContainText("بطاقة اختبار الاسترداد");
  expect(await page.evaluate(() => localStorage.getItem("rp-where-to-pay-cards"))).toBe("[42,43]");
});
