import { expect, test, type Page } from "@playwright/test";
import { fulfillLoyalty } from "./fixtures/loyalty";

// Intercept every API call: this test must never read or write the development catalogue.
// These deliberately unique cards make the side-by-side result distinguishable from the list.
const cards = Array.from({ length: 5 }, (_, i) => {
  const id = i + 1;
  return {
    id,
    slug: `compare-fixture-${id}`,
    bankId: 1,
    bank: { id: 1, nameAr: "بنك الاختبار", website: "https://example.com" },
    nameAr: `بطاقة اختبار ${id}`,
    imageUrl: null,
    imageAltAr: null,
    network: null,
    tier: null,
    cardArtColor: "#123456",
    annualFee: id * 100,
    firstYearFree: false,
    minSalary: 5000,
    cashbackRate: 1,
    cashbackMaxMonthly: null,
    pointsProgram: null,
    pointsPerRiyal: null,
    milesProgram: null,
    milesPerRiyal: null,
    loungeAccess: false,
    loungeVisitsPerYear: null,
    foreignTxFee: 2,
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
    updatedAt: "2026-01-01T00:00:00.000Z",
    createdAt: "2026-01-01T00:00:00.000Z",
  };
});

async function isolateCatalogue(page: Page) {
  await page.route("**/api/**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    // Clerk's proxy shares /api but is not catalogue data.
    if (url.pathname.startsWith("/api/__clerk/")) return route.continue();
    const loyalty = fulfillLoyalty(route, url);
    if (loyalty) return loyalty;
    if (request.method() !== "GET") {
      throw new Error(`Unexpected write in read-only comparison test: ${request.method()} ${url.pathname}`);
    }
    let body: unknown;
    if (url.pathname === "/api/cards") body = cards;
    else if (url.pathname === "/api/banks") body = [cards[0].bank];
    else if (url.pathname === "/api/cards/compare") {
      const ids = (url.searchParams.get("ids") || "").split(",").map(Number);
      body = {
        cards: ids.map((id) => cards.find((card) => card.id === id)).filter(Boolean),
        highlights: { bestCashback: null, bestTravel: null, lowestFee: null, bestDining: null, bestInternational: null },
      };
    } else if (/^\/api\/cards\/compare-fixture-\d+$/.test(url.pathname)) {
      body = cards.find((card) => card.slug === url.pathname.split("/").at(-1));
    } else if (/^\/api\/cards\/compare-fixture-\d+\/offers$/.test(url.pathname)) body = [];
    else {
      throw new Error(`Unmocked API request in comparison test: ${url.pathname}`);
    }
    await route.fulfill({ status: body === undefined ? 404 : 200, contentType: "application/json", body: JSON.stringify(body) });
  });
}


async function tapWhereItIs(page: Page, testId: string) {
  const target = page.getByTestId(testId);
  await target.evaluate((el) => el.scrollIntoView({ block: "center" }));
  await expect(target).toBeInViewport({ ratio: 1 });
  const box = (await target.boundingBox())!;
  const hitsTarget = await target.evaluate((el, point) => {
    const hit = document.elementFromPoint(point.x, point.y);
    return !!hit && el.contains(hit);
  }, { x: box.x + box.width / 2, y: box.y + box.height / 2 });
  expect(hitsTarget, `${testId} must be the element under the pointer, not an overlay`).toBe(true);
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
}

test("Compare remains reachable from list and detail, with one mobile tray and a four-card limit", async ({ page }) => {
  await isolateCatalogue(page);
  await page.goto("/cards");
  await expect(page.getByTestId("card-row-1")).toBeVisible();

  await page.getByTestId("button-compare-card-1").check();
  const tray = page.getByTestId("card-compare-tray");
  await expect(tray).toHaveCount(1);
  await expect(tray.getByRole("button", { name: "قارن الآن", exact: true })).toBeDisabled();
  await expect(page.getByTestId("link-compare-now")).toHaveCount(0);

  await page.getByTestId("link-card-2").click();
  await expect(page).toHaveURL(/\/cards\/compare-fixture-2$/);
  await page.getByTestId("card-row-2").getByTestId("button-compare-card-2").check();
  await expect(tray).toHaveCount(1);
  const compareNow = page.getByTestId("link-compare-now");
  await expect(compareNow).toBeVisible();
  await expect(compareNow).toHaveAttribute("href", /\/cards\/compare\?ids=1,2$/);

  const nav = page.locator(".rp-mobile-nav");
  await expect(nav).toBeVisible();
  const trayBox = await tray.boundingBox();
  const navBox = await nav.boundingBox();
  expect(trayBox).not.toBeNull();
  expect(navBox).not.toBeNull();
  expect(trayBox!.y + trayBox!.height).toBeLessThanOrEqual(navBox!.y + 2);
  expect(trayBox!.y).toBeGreaterThanOrEqual(0);

  await compareNow.click();
  await expect(page).toHaveURL(/\/cards\/compare\?ids=1(,|%2C)2$/);
  await expect(page.getByTestId("card-compare-tray")).toHaveCount(0);
  await expect(page.getByTestId("button-remove-card-1")).toBeVisible();
  await expect(page.getByTestId("button-remove-card-2")).toBeVisible();
  await expect(page.getByRole("rowheader", { name: "الرسوم السنوية" })).toBeVisible();
  await expect(page.getByTestId("compare-verdict")).toBeVisible();

  // The verdict card now sits above the table, so on a phone the header row starts under the fixed
  // bottom nav. Playwright's own scroll-into-view cycles between the sticky header, the bottom nav and
  // the sticky corner cell in this RTL table, so scroll it to the middle ourselves and tap where it is.
  await tapWhereItIs(page, "button-remove-card-1");
  await expect(page).toHaveURL(/\/cards$/);
  await expect(tray).toContainText("1 من 4");
  await tray.getByRole("button", { name: /إزالة بطاقة اختبار 2 من المقارنة/ }).click();
  await expect(tray).toHaveCount(0);

  for (const id of [1, 2, 3, 4]) {
    await page.getByTestId(`button-compare-card-${id}`).check();
  }
  await expect(tray).toContainText("4 من 4");
  // A capped selection intentionally refuses to become checked; .check() would throw.
  await page.getByTestId("button-compare-card-5").click();
  await expect(tray).toContainText("4 من 4");
  await expect(page.getByTestId("button-compare-card-5")).not.toBeChecked();
  await expect(page.getByTestId("link-compare-now")).toHaveAttribute("href", /ids=1,2,3,4$/);
  await tray.getByRole("button", { name: /إزالة بطاقة اختبار 3 من المقارنة/ }).click();
  await expect(tray).toContainText("3 من 4");
  await tray.getByRole("button", { name: "مسح الكل" }).click();
  await expect(tray).toHaveCount(0);
  await expect(page.getByTestId("button-compare-card-1")).not.toBeChecked();
});

test("Card selections survive reload in this session, but removed, stale, and unrelated selections do not", async ({ page, browser }) => {
  // Six full reloads plus a second browser context; the default 30s budget is too tight for the dev server.
  test.setTimeout(90_000);
  await isolateCatalogue(page);
  await page.goto("/cards");
  await expect(page.getByTestId("card-row-1")).toBeVisible();
  await page.getByTestId("button-compare-card-1").check();
  await page.getByTestId("button-compare-card-2").check();
  await expect(page.getByTestId("card-compare-tray")).toContainText("2 من 4");

  await page.reload();
  await expect(page.getByTestId("card-compare-tray")).toContainText("2 من 4");
  await expect(page.getByTestId("button-compare-card-1")).toBeChecked();
  await page.getByTestId("link-card-2").click();
  await page.reload();
  await expect(page.getByTestId("card-compare-tray")).toContainText("2 من 4");
  await page.getByTestId("card-compare-tray").getByRole("button", { name: /إزالة بطاقة اختبار 1 من المقارنة/ }).click();
  await page.reload();
  await expect(page.getByTestId("card-compare-tray")).toContainText("1 من 4");
  await page.getByTestId("card-compare-tray").getByRole("button", { name: "مسح الكل" }).click();
  await page.reload();
  await expect(page.getByTestId("card-compare-tray")).toHaveCount(0);

  // A new browser context is a separate session; corrupt or retired IDs are not restored.
  const unrelated = await browser.newContext();
  try {
    const otherPage = await unrelated.newPage();
    await isolateCatalogue(otherPage);
    await otherPage.goto("/cards");
    await expect(otherPage.getByTestId("card-row-1")).toBeVisible();
    await expect(otherPage.getByTestId("card-compare-tray")).toHaveCount(0);
  } finally {
    await unrelated.close();
  }

  await page.evaluate(() => sessionStorage.setItem("rp-compare-card-ids", JSON.stringify([999, 2, -1, 2, 1, 3, 4, 5])));
  await page.reload();
  await expect(page.getByTestId("card-compare-tray")).toContainText("3 من 4");
  await expect(page.getByTestId("link-compare-now")).toHaveAttribute("href", /ids=2,1,3$/);
  await expect.poll(() => page.evaluate(() => sessionStorage.getItem("rp-compare-card-ids"))).toBe("[2,1,3]");
});

test("A shared comparison selects only existing cards, respects the limit, and stays editable while browsing", async ({ page }) => {
  await isolateCatalogue(page);
  await page.goto("/cards/compare?ids=2,999,3,bad,1e0,0");
  await expect(page.getByTestId("button-remove-card-2")).toBeVisible();
  await expect(page.getByTestId("button-remove-card-3")).toBeVisible();
  await page.getByTestId("link-add-another-card").click();
  await expect(page.getByTestId("card-compare-tray")).toContainText("2 من 4");
  await expect(page.getByTestId("button-compare-card-2")).toBeChecked();
  await expect(page.getByTestId("button-compare-card-3")).toBeChecked();
  await expect(page.getByTestId("button-compare-card-1")).not.toBeChecked();
  await page.getByTestId("button-compare-card-4").check();
  await expect(page.getByTestId("link-compare-now")).toHaveAttribute("href", /ids=2,3,4$/);
  await expect.poll(() => page.evaluate(() => sessionStorage.getItem("rp-compare-card-ids"))).toBe("[2,3,4]");

  await page.goto("/cards/compare?ids=1,2,3,4,5");
  await expect(page.getByTestId("button-remove-card-4")).toBeVisible();
  await page.getByTestId("link-add-another-card").click();
  await expect(page.getByTestId("card-compare-tray")).toContainText("4 من 4");
  await expect(page.getByTestId("button-compare-card-5")).not.toBeChecked();
  await expect(page.getByTestId("link-compare-now")).toHaveAttribute("href", /ids=1,2,3,4$/);

  await page.getByTestId("card-compare-tray").getByRole("button", { name: "مسح الكل" }).click();
  await page.goto("/cards/compare?ids=bad,1e0,0,999999999999999999999");
  await page.getByRole("link", { name: "تصفح البطاقات الائتمانية" }).click();
  await expect(page.getByTestId("card-compare-tray")).toHaveCount(0);
  await page.goto("/cards/compare");
  await page.getByRole("link", { name: "تصفح البطاقات الائتمانية" }).click();
  await expect(page.getByTestId("card-compare-tray")).toHaveCount(0);
});