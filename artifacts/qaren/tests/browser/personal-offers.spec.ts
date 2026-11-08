import { expect, test } from "@playwright/test";
import { offers, personalOffersFixture, setAccount } from "./fixtures/personal-offers";

test("returning account sees only three matching offers, survives reload, and opens all offers", async ({ page }) => {
  await personalOffersFixture(page);
  await page.goto("/");
  const section = page.locator(".hf-personal");
  await expect(section.getByRole("heading", { name: "عروض بطاقاتك" })).toBeVisible();
  await expect(section.locator("article")).toHaveCount(3);
  for (const offer of offers.slice(0, 3)) await expect(section).toContainText(offer.titleAr);
  await expect(section).not.toContainText(offers[3].titleAr);
  await page.reload();
  await expect(section.locator("article")).toHaveCount(3);
  await section.getByRole("link", { name: "كل عروض بطاقاتك" }).click();
  await expect(page).toHaveURL(/\/account\/offers$/);
  await expect(page.getByTestId(`offer-row-${offers[3].id}`)).toBeVisible();
});

test("saved cards without matching offers show the honest empty state", async ({ page }) => {
  const state = await personalOffersFixture(page);
  state.offers = [];
  await page.goto("/");
  await expect(page.locator(".hf-personal")).toContainText("لا توجد عروض مطابقة لبطاقاتك الآن.");
  await expect(page.locator(".hf-personal article")).toHaveCount(0);
  await expect(page.locator(".hf-personal").getByRole("link", { name: "كل عروض بطاقاتك" })).toHaveAttribute("href", "/account/offers");
});

test("loading and failed offers stay distinct from empty, and retry recovers", async ({ page }) => {
  const state = await personalOffersFixture(page);
  let release!: () => void;
  state.holdOffers = new Promise<void>(resolve => { release = resolve; });
  state.failOffers = true;
  await page.goto("/");
  const section = page.locator(".hf-personal");
  await expect(section.getByRole("status", { name: "جارٍ تحميل عروضك" })).toBeVisible();
  await expect(section).not.toContainText("لا توجد عروض مطابقة");
  release();
  const retry = section.getByRole("button", { name: "تعذر تحميل عروضك. إعادة المحاولة" });
  await expect(retry).toBeVisible();
  await expect(section).not.toContainText("لا توجد عروض مطابقة");
  const attempts = state.requests.filter(p => p === "/api/me/offers").length;
  state.failOffers = false;
  await retry.click();
  await expect(section.locator("article")).toHaveCount(3);
  expect(state.requests.filter(p => p === "/api/me/offers").length).toBeGreaterThan(attempts);
  await expect(retry).toHaveCount(0);
});

test("signed-out visitors never request or see personalized offers", async ({ page }) => {
  const state = await personalOffersFixture(page, null);
  await page.goto("/");
  await expect(page.locator(".hf-products article")).toHaveCount(1);
  await expect(page.locator(".hf-personal")).toHaveCount(0);
  expect(state.requests.filter(p => p.startsWith("/api/me"))).toEqual([]);
});

test("an account without saved cards does not show the section", async ({ page }) => {
  const state = await personalOffersFixture(page);
  state.savedCards = false;
  const cardsResponse = page.waitForResponse("**/api/me/cards");
  await page.goto("/");
  expect(await (await cardsResponse).json()).toEqual([]);
  await expect(page.locator(".hf-products article")).toHaveCount(1);
  await expect(page.locator(".hf-personal")).toHaveCount(0);
});

test("account changes cannot reuse another account's cards or offers, even before responses arrive", async ({ page }) => {
  const state = await personalOffersFixture(page);
  await page.goto("/");
  await expect(page.locator(".hf-personal article")).toHaveCount(3);
  // Same document and QueryClient: a reload/new context would hide a cache leak.
  await setAccount(page, null);
  await expect(page.locator(".hf-personal")).toHaveCount(0);
  state.userId = "fixture-b";
  state.offers = [{ ...offers[0], id: 95001, titleAr: "عرض الحساب الثاني" }];
  let releaseCards!: () => void;
  let releaseOffers!: () => void;
  state.holdCards = new Promise<void>(resolve => { releaseCards = resolve; });
  state.holdOffers = new Promise<void>(resolve => { releaseOffers = resolve; });
  const before = state.requests.length;
  await setAccount(page, state.userId);
  await expect.poll(() => state.requests.slice(before).includes("/api/me/cards")).toBe(true);
  await expect(page.locator(".hf-personal")).toHaveCount(0);
  releaseCards();
  await expect(page.locator(".hf-personal").getByRole("status")).toBeVisible();
  await expect(page.locator(".hf-personal")).not.toContainText("عرض الحساب الأول");
  releaseOffers();
  await expect(page.locator(".hf-personal")).toContainText("عرض الحساب الثاني");
  await expect(page.locator(".hf-personal article")).toHaveCount(1);
  await expect(page.locator(".hf-personal")).not.toContainText("عرض الحساب الأول");
  await page.locator(".hf-personal").getByRole("link", { name: "كل عروض بطاقاتك" }).click();
  await expect(page).toHaveURL(/\/account\/offers$/);
  await expect(page.getByTestId("offer-row-95001")).toBeVisible();
  await expect(page.getByText(offers[0].titleAr, { exact: true })).toHaveCount(0);
});
