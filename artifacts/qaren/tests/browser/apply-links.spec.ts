import { expect, test, type Page } from "@playwright/test";
import { fulfillLoyalty } from "./fixtures/loyalty";

// Intercept every API call: this test must never read or write the development catalogue.
// Card 1 has its own application page on the bank's domain; card 2 has none, so it falls back to the bank site.
const bank = { id: 1, slug: "apply-fixture-bank", nameAr: "بنك الاختبار", shortNameAr: "الاختبار", website: "https://www.bank.example", bankType: "commercial", isIslamic: false, brandColor: "#123456", nameEn: "Test Bank" };
const cards = [1, 2].map((id) => ({
  id,
  slug: `apply-fixture-${id}`,
  bankId: 1,
  bank,
  nameAr: `بطاقة تقديم ${id}`,
  applyUrl: id === 1 ? "https://apply.bank.example/cards/one" : null,
  imageUrl: null, imageAltAr: null, network: null, tier: null, cardArtColor: "#123456",
  annualFee: id * 100, firstYearFree: false, minSalary: 5000, cashbackRate: 1, cashbackMaxMonthly: null,
  pointsProgram: null, pointsPerRiyal: null, milesProgram: null, milesPerRiyal: null,
  loungeAccess: false, loungeVisitsPerYear: null, foreignTxFee: 2,
  benefitsAr: [], travelBenefitsAr: [], insuranceBenefitsAr: [], welcomeBonusAr: null, currentOfferAr: null,
  categories: ["cashback"], isIslamic: false, summaryAr: null, prosAr: [], consAr: [], earnRates: null,
  rating: 0, computedRating: 0, offersCount: 0, source: null, sourceUrl: null,
  updatedAt: "2026-01-01T00:00:00.000Z", createdAt: "2026-01-01T00:00:00.000Z",
}));

type Recorded = [string, Record<string, unknown>];

async function setup(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { __ev: unknown[]; umami: unknown };
    w.__ev = [];
    w.umami = { track: (name: string, data: unknown) => w.__ev.push([name, data]) };
    // Keep the click (and React's handler) but never leave for the external bank site.
    window.addEventListener("click", (e) => {
      const a = (e.target as Element | null)?.closest?.("a[target=_blank]");
      if (a) e.preventDefault();
    }, true);
  });
  await page.route("**/api/**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.pathname.startsWith("/api/__clerk/")) return route.continue();
    const loyalty = fulfillLoyalty(route, url);
    if (loyalty) return loyalty;
    let body: unknown;
    // Typical card values are a read-only calculation sent as POST.
    if (request.method() === "POST" && url.pathname === "/api/cards/values") body = { results: [] };
    else if (request.method() !== "GET") throw new Error(`Unexpected write: ${request.method()} ${url.pathname}`);
    else if (url.pathname === "/api/cards") body = cards;
    else if (url.pathname === "/api/banks") body = [bank];
    else if (url.pathname === "/api/market/snapshot") body = { groups: [], updatedAt: null };
    else if (url.pathname === "/api/cards/compare") {
      const ids = (url.searchParams.get("ids") || "").split(",").map(Number);
      body = {
        cards: ids.map((id) => cards.find((card) => card.id === id)).filter(Boolean),
        highlights: { bestCashback: null, bestTravel: null, lowestFee: null, bestDining: null, bestInternational: null },
      };
    } else if (/^\/api\/cards\/apply-fixture-\d+$/.test(url.pathname)) {
      body = cards.find((card) => card.slug === url.pathname.split("/").at(-1));
    } else if (/^\/api\/cards\/apply-fixture-\d+\/offers$/.test(url.pathname)) body = [];
    else throw new Error(`Unmocked API request in apply-link test: ${url.pathname}`);
    await route.fulfill({ status: body === undefined ? 404 : 200, contentType: "application/json", body: JSON.stringify(body) });
  });
}

const recorded = (page: Page) =>
  page.evaluate(() => (window as unknown as { __ev: Recorded[] }).__ev.filter(([name]) => name === "bank_outbound_click").map(([, d]) => d));

test("«قدّم الآن» opens the card's own page (or the bank site) and every bank click is counted with its page", async ({ page }) => {
  await setup(page);

  await page.goto("/cards");
  const listApply = page.getByTestId("link-apply-card-1");
  await expect(listApply).toHaveAttribute("href", "https://apply.bank.example/cards/one");
  await expect(page.getByTestId("text-apply-site-1")).toHaveText("على موقع الاختبار");
  await expect(page.getByTestId("link-apply-card-2")).toHaveAttribute("href", "https://www.bank.example/");
  await listApply.click();
  expect(await recorded(page)).toEqual([
    { bank: "apply-fixture-bank", card: "apply-fixture-1", source: "cards_list", link: "apply", destination: "apply_page" },
  ]);

  await page.goto("/cards/apply-fixture-2");
  const verdict = page.getByTestId("link-verdict-apply");
  await expect(verdict).toHaveAttribute("href", "https://www.bank.example/");
  await verdict.click();
  const verify = page.getByTestId("link-verify-bank-2");
  await verify.evaluate((el) => el.scrollIntoView({ block: "center" }));
  await verify.click();
  expect(await recorded(page)).toEqual([
    { bank: "apply-fixture-bank", card: "apply-fixture-2", source: "card_page", link: "apply", destination: "bank_site" },
    { bank: "apply-fixture-bank", card: "apply-fixture-2", source: "card_page", link: "verify", destination: "bank_site" },
  ]);

  await page.goto("/cards/compare?ids=1,2");
  const compareApply = page.getByTestId("link-apply-card-1");
  await expect(compareApply).toHaveAttribute("href", "https://apply.bank.example/cards/one");
  await compareApply.evaluate((el) => el.scrollIntoView({ block: "center" }));
  await compareApply.click();
  expect(await recorded(page)).toEqual([
    { bank: "apply-fixture-bank", card: "apply-fixture-1", source: "compare", link: "apply", destination: "apply_page" },
  ]);

  await page.goto("/banks");
  const website = page.getByTestId("link-bank-website-1");
  await website.evaluate((el) => el.scrollIntoView({ block: "center" }));
  await website.click();
  expect(await recorded(page)).toEqual([
    { bank: "apply-fixture-bank", card: "none", source: "banks_directory", link: "website", destination: "bank_site" },
  ]);
});
