import { expect, test, type Page } from "@playwright/test";
import { fixtureAuth, setAccount } from "./fixtures/personal-offers";
import { LOYALTY_OFF } from "./fixtures/loyalty";

/*
 * «نقاطي» holds private data: balance, claims and sent voucher codes. When one person signs out and
 * another signs in on the same open tab (same React Query client, no reload), the second person must
 * never see the first person's cached points or vouchers — not even while their own data is loading.
 * Identity is switched in the same document on purpose; a reload would hide the regression.
 */

const LOYALTY_ON = { ...LOYALTY_OFF, enabled: true };

function myPoints(balance: number, voucher: { id: number; code: string; reward: string } | null) {
  return {
    enabled: true, balance, pendingPoints: 0, lifetime: balance,
    level: { key: "silver", labelAr: "فضي", min: 2000 }, nextLevel: { key: "gold", labelAr: "ذهبي", min: 6000 }, levelProgress: 0.5,
    codes: [], claims: [], ledger: [], celebrate: [],
    redemptions: voucher ? [{
      id: voucher.id, rewardId: 1, rewardNameAr: voucher.reward, points: 1500, status: "sent",
      voucherCode: voucher.code, rejectReason: null, createdAt: "2026-10-20T10:00:00.000Z", decidedAt: "2026-10-21T10:00:00.000Z",
    }] : [],
  };
}

async function isolate(page: Page) {
  const state = {
    user: "fixture-a" as string | null,
    hold: null as Promise<void> | null,
    pointsRequests: 0,
  };
  await fixtureAuth(page, state.user);
  await page.route("**/api/**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.pathname.startsWith("/api/__clerk/")) return route.continue();
    if (request.method() !== "GET") throw new Error(`Unexpected write in points switch test: ${request.method()} ${url.pathname}`);
    if (url.pathname === "/api/loyalty/program") return route.fulfill({ json: LOYALTY_ON });
    if (url.pathname === "/api/loyalty/rewards") return route.fulfill({ json: [] });
    if (url.pathname === "/api/me/points") {
      state.pointsRequests += 1;
      const user = state.user;
      await state.hold;
      const body = user === "fixture-a"
        ? myPoints(4000, { id: 7001, code: "VOUCHER-ACCOUNT-A", reward: "قسيمة الحساب الأول" })
        : myPoints(100, null);
      return route.fulfill({ json: body });
    }
    // Everything else the account shell reads is irrelevant here; answer "not found" without touching real data.
    return route.fulfill({ status: 404, json: { error: "not mocked" } });
  });
  return state;
}

test("a second person on the same tab never sees the first person's points or voucher codes", async ({ page }) => {
  const state = await isolate(page);
  await page.goto("/account/points");
  await expect(page.getByTestId("text-points-balance")).toContainText("4,000");
  await page.getByTestId("button-reveal-voucher-7001").click();
  await expect(page.getByTestId("text-voucher-7001")).toHaveText("VOUCHER-ACCOUNT-A");
  await expect(page.getByTestId("link-points-pill")).toContainText("4,000");

  // Person A signs out in the same document.
  await setAccount(page, null);
  await expect(page.getByTestId("link-points-pill")).toHaveCount(0);
  await expect(page.getByText("VOUCHER-ACCOUNT-A")).toHaveCount(0);

  // Person B signs in; their points response is held so we can inspect the loading moment.
  state.user = "fixture-b";
  let release!: () => void;
  state.hold = new Promise<void>((resolve) => { release = resolve; });
  const before = state.pointsRequests;
  await setAccount(page, "fixture-b");
  await page.evaluate(() => {
    window.history.pushState({}, "", "/account/points");
    window.dispatchEvent(new PopStateEvent("popstate"));
  });
  await expect.poll(() => state.pointsRequests).toBeGreaterThan(before);
  await expect(page.getByText("VOUCHER-ACCOUNT-A")).toHaveCount(0);
  await expect(page.getByTestId("button-reveal-voucher-7001")).toHaveCount(0);
  await expect(page.getByTestId("text-points-balance")).toHaveCount(0);
  await expect(page.getByTestId("link-points-pill").filter({ hasText: "4,000" })).toHaveCount(0);

  release();
  await expect(page.getByTestId("text-points-balance")).toContainText("100");
  await expect(page.getByTestId("button-reveal-voucher-7001")).toHaveCount(0);
  await expect(page.getByText("VOUCHER-ACCOUNT-A")).toHaveCount(0);
});
