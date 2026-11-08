import { expect, test, type Page } from "@playwright/test";
import { fixtureAuth } from "./fixtures/personal-offers";
import { fulfillLoyalty } from "./fixtures/loyalty";

// Search metadata: every public page names itself, private pages (including Clerk's sign-in,
// which renders outside the site shell) are not-for-indexing, and only a confirmed missing
// record — never a temporary failure — hides a page from search.

async function isolate(page: Page) {
  await fixtureAuth(page, null);
  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.startsWith("/api/__clerk/")) return route.continue();
    const loyalty = fulfillLoyalty(route, url);
    if (loyalty) return loyalty;
    if (url.pathname === "/api/cards/cc-missing") {
      return route.fulfill({ status: 404, contentType: "application/json", body: JSON.stringify({ error: "غير موجود" }) });
    }
    if (url.pathname === "/api/cards/cc-flaky") {
      return route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ error: "مؤقت" }) });
    }
    // Lists the pages ask for alongside the record; empty is enough here.
    return route.fulfill({ status: 200, contentType: "application/json", body: "[]" });
  });
}

const meta = (page: Page) => page.evaluate(() => ({
  title: document.title,
  description: document.querySelector<HTMLMetaElement>('meta[name="description"]')?.content ?? "",
  ogTitle: document.querySelector<HTMLMetaElement>('meta[property="og:title"]')?.content ?? "",
  ogDescription: document.querySelector<HTMLMetaElement>('meta[property="og:description"]')?.content ?? "",
  robots: document.querySelector<HTMLMetaElement>('meta[name="robots"]')?.content ?? "",
  canonical: document.querySelector<HTMLLinkElement>('link[rel="canonical"]')?.getAttribute("href") ?? null,
}));

test("an article names itself for search and sharing, with a canonical address", async ({ page }) => {
  await isolate(page);
  await page.goto("/learn/real-return");
  await expect(page).toHaveTitle("كيف تحسب العائد الحقيقي لمنصة استثمار؟ | ريال بلس");
  const m = await meta(page);
  expect(m.ogTitle).toBe(m.title);
  expect(m.description).toContain("اطرح الرسوم");
  expect(m.ogDescription).toBe(m.description);
  expect(m.robots).toBe("index, follow");
  expect(new URL(m.canonical ?? "").pathname).toBe("/learn/real-return");
});

for (const path of ["/sign-in", "/sign-up", "/admin", "/account/settings"]) {
  test(`${path} is kept out of search on a direct visit`, async ({ page }) => {
    await isolate(page);
    await page.goto(path);
    await expect.poll(async () => (await meta(page)).robots).toBe("noindex, nofollow");
    expect((await meta(page)).canonical).toBeNull();
  });
}

test("moving from a public page to a private one drops the canonical address and hides it from search", async ({ page }) => {
  await isolate(page);
  await page.goto("/learn/real-return");
  await expect(page).toHaveTitle(/العائد الحقيقي/);
  await page.evaluate(() => { history.pushState(null, "", "/account/settings"); dispatchEvent(new PopStateEvent("popstate")); });
  await expect.poll(async () => (await meta(page)).robots).toBe("noindex, nofollow");
  const m = await meta(page);
  expect(m.canonical).toBeNull();
  expect(m.title).not.toContain("العائد الحقيقي");
});

test("a card that no longer exists is hidden from search, but a temporary failure is not", async ({ page }) => {
  await isolate(page);
  await page.goto("/cards/cc-missing");
  await expect.poll(async () => (await meta(page)).robots, { timeout: 10_000 }).toBe("noindex, nofollow");

  await page.goto("/cards/cc-flaky");
  await page.waitForResponse((r) => r.url().endsWith("/api/cards/cc-flaky"));
  await page.waitForTimeout(2_500); // past the single retry
  expect((await meta(page)).robots).toBe("index, follow");
});
