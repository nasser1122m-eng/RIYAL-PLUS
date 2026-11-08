import { expect, test, type Page } from "@playwright/test";
import { fixtureAuth } from "./fixtures/personal-offers";
import { LOYALTY_OFF } from "./fixtures/loyalty";

/*
 * «سوق النقاط»: exchange offers go through the normal redemption request; the transfer to another loyalty
 * program is a demo that must send nothing — no request carries the membership number and the balance stays.
 */

const LOYALTY_ON = { ...LOYALTY_OFF, enabled: true };
const inDays = (d: number) => new Date(Date.now() + d * 86_400_000).toISOString();
const offer = (o: Record<string, unknown>) => ({
  descriptionAr: "وصف تجريبي", imageUrl: null, stock: 5, status: "active", isExample: true, sortOrder: 0,
  category: "other", faceValueSar: null, regularPointsCost: null, endsAt: null, ...o,
});
const OFFERS = [
  offer({ id: 1, nameAr: "قسيمة تسوق 50", pointsCost: 1500, category: "shopping", faceValueSar: 50 }),
  offer({ id: 2, nameAr: "قسيمة وقود 75", pointsCost: 2000, category: "fuel", faceValueSar: 75, regularPointsCost: 2400, endsAt: inDays(2.5) }),
  offer({ id: 3, nameAr: "ليلة فندقية", pointsCost: 11000, category: "travel", faceValueSar: 400 }),
  offer({ id: 4, nameAr: "عرض منتهٍ", pointsCost: 500, endsAt: inDays(-1) }),
];
const myPoints = (balance: number) => ({
  enabled: true, balance, pendingPoints: 0, lifetime: balance,
  level: { key: "silver", labelAr: "فضي", min: 2000 }, nextLevel: { key: "gold", labelAr: "ذهبي", min: 6000 }, levelProgress: 0.5,
  codes: [], claims: [], ledger: [], celebrate: [], redemptions: [],
});

async function market(page: Page, signedIn: boolean) {
  const state = { balance: 4000, writes: [] as { path: string; body: string }[], allUrls: [] as string[] };
  await fixtureAuth(page, signedIn ? "fixture-a" : null);
  await page.route("**/api/**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    state.allUrls.push(`${request.method()} ${url.pathname}${url.search} ${request.postData() ?? ""}`);
    if (url.pathname.startsWith("/api/__clerk/")) return route.continue();
    if (request.method() !== "GET") {
      state.writes.push({ path: url.pathname, body: request.postData() ?? "" });
      if (url.pathname === "/api/me/points/redemptions") {
        state.balance -= 2000;
        return route.fulfill({ json: myPoints(state.balance) });
      }
      return route.fulfill({ status: 204, body: "" });
    }
    if (url.pathname === "/api/loyalty/program") return route.fulfill({ json: LOYALTY_ON });
    if (url.pathname === "/api/loyalty/rewards") return route.fulfill({ json: OFFERS });
    if (url.pathname === "/api/me/points") return signedIn ? route.fulfill({ json: myPoints(state.balance) }) : route.fulfill({ status: 401, json: { error: "signed out" } });
    return route.fulfill({ status: 404, json: { error: "not mocked" } });
  });
  return state;
}

test("offers show their deal, value and test label; ended deals are gone; taking one requests a redemption", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const state = await market(page, true);
  await page.goto("/points/market");
  await expect(page.getByTestId("text-market-balance")).toContainText("4,000");
  await expect(page.getByTestId("offer-4")).toHaveCount(0);
  await expect(page.getByTestId("text-offer-test-1")).toHaveText("عرض تجريبي");
  await expect(page.getByTestId("text-offer-saving-2")).toContainText("400");
  await expect(page.getByTestId("text-offer-ends-2")).toContainText("ينتهي خلال يومين");
  await expect(page.getByTestId("text-offer-rate-2")).toContainText("3.75");
  await expect(page.getByTestId("button-take-offer-3")).toBeDisabled();

  // Shelf filter and sort.
  await page.getByTestId("chip-offers-travel").click();
  await expect(page.getByTestId("grid-offers").locator("article")).toHaveCount(1);
  await page.getByTestId("chip-offers-all").click();
  await page.getByTestId("select-offers-sort").selectOption("ending");
  await expect(page.getByTestId("grid-offers").locator("article").first()).toHaveAttribute("data-testid", "offer-2");

  await page.getByTestId("button-take-offer-2").click();
  await page.getByTestId("button-confirm-offer-2").click();
  await expect.poll(() => state.writes.length).toBe(1);
  expect(state.writes[0]).toEqual({ path: "/api/me/points/redemptions", body: JSON.stringify({ rewardId: 2 }) });
  await expect(page.getByTestId("text-market-balance")).toContainText("2,000");
});

test("the transfer demo converts at the shown rate, checks the amount, and sends nothing", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const state = await market(page, true);
  await page.goto("/points/market#transfer");
  await expect(page.getByTestId("text-transfer-demo-note")).toContainText("لا توجد شراكة");
  await expect(page.getByTestId("option-program-alfursan")).toHaveClass(/is-on/);

  await page.getByTestId("input-transfer-points").fill("2500");
  await expect(page.getByTestId("text-transfer-quote")).toContainText("250 ميل");
  await page.getByTestId("input-transfer-points").fill("6000");
  await expect(page.locator("#pm-amount-hint")).toContainText("رصيدك 4,000");
  await page.getByTestId("input-transfer-points").fill("1200");
  await expect(page.locator("#pm-amount-hint")).toContainText("بمضاعفات 500");

  await page.getByTestId("input-transfer-points").fill("3000");
  await page.getByTestId("button-transfer-try").click();
  await expect(page.locator("#pm-member-hint")).toContainText("اكتب رقم عضوية الفرسان");
  await expect(page.getByTestId("panel-transfer-result")).toHaveCount(0);

  await page.getByTestId("input-transfer-member").fill("123456789");
  await page.getByTestId("button-transfer-try").click();
  const result = page.getByTestId("panel-transfer-result");
  await expect(result).toContainText("300");
  await expect(result).toContainText("•••••6789");
  await expect(page.getByTestId("text-transfer-nothing-moved")).toContainText("لم تُخصم أي نقطة");
  await expect(page.getByTestId("text-market-balance")).toContainText("4,000");

  // Switching program resets to its own minimum and unit.
  await page.getByTestId("button-transfer-again").click();
  await page.getByTestId("option-program-qitaf").click();
  await expect(page.getByTestId("input-transfer-points")).toHaveValue("500");
  await expect(page.getByTestId("text-transfer-quote")).toContainText("250 نقطة");

  expect(state.writes).toEqual([]);
  expect(state.allUrls.some((u) => u.includes("123456789"))).toBe(false);
});

test("signed-out visitors can try the transfer and are asked to sign in for offers", async ({ page }) => {
  const state = await market(page, false);
  await page.goto("/points/market");
  await expect(page.getByTestId("link-offer-sign-in-1")).toBeVisible();
  await page.getByTestId("link-market-transfer").click();
  await page.getByTestId("option-program-skywards").click();
  await page.getByTestId("input-transfer-member").fill("12345678");
  await page.getByTestId("input-transfer-points").fill("6000");
  await page.getByTestId("button-transfer-try").click();
  await expect(page.getByTestId("panel-transfer-result")).toContainText("500");
  expect(state.writes).toEqual([]);
});
