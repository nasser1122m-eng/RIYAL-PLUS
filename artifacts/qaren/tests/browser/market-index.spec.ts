import { expect, test, type Page } from "@playwright/test";

// «مؤشر ريال+» runs against intercepted index responses, so it never depends on
// which editions the development database happens to hold.
const item = (kind: "card" | "offer", id: number, nameAr: string, href: string) =>
  ({ kind, id, slug: kind === "card" ? href.split("/").pop() : null, nameAr, subtitleAr: kind === "card" ? "بنك الاختبار" : "شركة الاختبار", imageUrl: null, href });
const tile = (key: string, labelAr: string, unit: "percent" | "sar", value: number, best: ReturnType<typeof item>, tiedCount = 0) =>
  ({ key, labelAr, unit, direction: "higher", averageLabelAr: "متوسط اختبار", best: { value, item: best, tiedCount }, average: null });

const october = {
  id: 2, month: "2026-10", monthLabelAr: "أكتوبر 2026", titleAr: "مؤشر ريال+ — أكتوبر 2026", status: "published",
  introAr: "ملاحظة المالك لهذا الشهر.", generatedAt: "2026-10-20T10:00:00.000Z", publishedAt: "2026-10-21T10:00:00.000Z",
  content: {
    month: "2026-10", monthLabelAr: "أكتوبر 2026", dataUpdatedAt: "2026-10-19T10:00:00.000Z",
    typicalSpending: { monthlySalary: 15000, monthlySpend: 6000, lines: [{ labelAr: "بقالة", monthly: 2000 }] },
    totals: { cards: 3, cashbackCards: 2, activeOffers: 1, banks: 1, companies: 1 },
    groups: [
      { key: "cards", labelAr: "البطاقات", tiles: [tile("foreign_fee", "أقل نسبة رسوم مشتريات دولية منشورة", "percent", 0.155, item("card", 1, "بطاقة الرسوم المنخفضة", "/cards/low-fx"), 1)] },
      { key: "offers", labelAr: "العروض", tiles: [tile("discount_percent", "أعلى نسبة خصم منشورة للعروض النشطة", "percent", 30, item("offer", 7, "خصم الاختبار", "/offers/7"))] },
    ],
    summaryLinesAr: ["أقل نسبة رسوم مشتريات دولية منشورة: 0.155% — بطاقة الرسوم المنخفضة (بنك الاختبار)، وبالقيمة نفسها بطاقة أخرى."],
    citationAr: "المصدر: مؤشر ريال+، أكتوبر 2026",
    changes: {
      previousMonth: "2026-09", previousMonthLabelAr: "سبتمبر 2026",
      cardsAdded: [item("card", 3, "بطاقة جديدة", "/cards/new-card")],
      cardsRemoved: [item("card", 4, "بطاقة متوقفة", "/cards/gone-card")],
      feeChanges: [{ item: item("card", 1, "بطاقة الرسوم المنخفضة", "/cards/low-fx"), fields: [{ key: "foreign_fee", labelAr: "رسوم المشتريات الدولية", unit: "percent", before: null, after: 0.155 }] }],
      cardsChanged: [],
      offersStarted: [],
      offersEnded: [item("offer", 9, "عرض منتهٍ", "/offers/9")],
    },
  },
};
const summary = (e: typeof october) => ({ id: e.id, month: e.month, monthLabelAr: e.monthLabelAr, titleAr: e.titleAr, status: e.status, generatedAt: e.generatedAt, publishedAt: e.publishedAt, headlineAr: e.content.summaryLinesAr[0] });
const september = { ...october, id: 1, month: "2026-09", monthLabelAr: "سبتمبر 2026", titleAr: "مؤشر ريال+ — سبتمبر 2026", introAr: null, publishedAt: "2026-09-30T10:00:00.000Z",
  content: { ...october.content, month: "2026-09", monthLabelAr: "سبتمبر 2026", citationAr: "المصدر: مؤشر ريال+، سبتمبر 2026", changes: null } };

async function isolateIndex(page: Page, editions: (typeof october)[]) {
  await page.route(/\/api\/market-index(\/|$|\?)/, async (route) => {
    const url = new URL(route.request().url());
    if (route.request().method() !== "GET") throw new Error(`Unexpected write: ${url.pathname}`);
    if (url.pathname === "/api/market-index") {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ latest: editions[0] ?? null, editions: editions.map(summary) }) });
    }
    const found = editions.find((e) => url.pathname === `/api/market-index/${e.month}`);
    return found
      ? route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(found) })
      : route.fulfill({ status: 404, contentType: "application/json", body: JSON.stringify({ error: "لا يوجد إصدار منشور لهذا الشهر." }) });
  });
}

test("the latest edition shows criteria, the citation, what changed and the archive", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await isolateIndex(page, [october, september]);
  await page.goto("/market-index");
  await expect(page.getByRole("heading", { level: 1, name: "مؤشر ريال+ — أكتوبر 2026" })).toBeVisible();
  await expect(page).toHaveTitle(/مؤشر ريال\+ — أكتوبر 2026/);
  await expect(page.getByTestId("text-index-intro")).toHaveText("ملاحظة المالك لهذا الشهر.");
  await expect(page.getByTestId("text-index-citation")).toHaveText("المصدر: مؤشر ريال+، أكتوبر 2026");

  // Published rates keep their decimals; a tie is named, not hidden.
  const fx = page.getByTestId("tile-foreign_fee");
  await expect(fx).toContainText("أقل نسبة رسوم مشتريات دولية منشورة");
  await expect(fx).toContainText("0.155%");
  await expect(fx).toContainText("وتشاركها بطاقة أخرى بالقيمة نفسها");

  // Added cards link to their page; removed cards and ended offers do not.
  const changes = page.locator("section", { has: page.getByRole("heading", { name: "ما الذي تغيّر منذ سبتمبر 2026" }) });
  await expect(changes.getByRole("link", { name: /بطاقة جديدة/ })).toHaveAttribute("href", /\/cards\/new-card$/);
  await expect(changes.getByText("بطاقة متوقفة")).toBeVisible();
  await expect(changes.getByRole("link", { name: /بطاقة متوقفة/ })).toHaveCount(0);
  await expect(changes.getByRole("link", { name: /عرض منتهٍ/ })).toHaveCount(0);
  await expect(changes).toContainText("غير معلن");

  await page.getByTestId("button-copy-index-summary").click();
  await expect(page.getByTestId("button-copy-index-summary")).toContainText("نُسخ الملخص");
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied).toContain("المصدر: مؤشر ريال+، أكتوبر 2026");
  expect(copied).toContain("/market-index/2026-10");

  await page.getByRole("link", { name: "مؤشر ريال+ — سبتمبر 2026" }).click();
  await expect(page).toHaveURL(/\/market-index\/2026-09$/);
  await expect(page.getByTestId("text-index-citation")).toHaveText("المصدر: مؤشر ريال+، سبتمبر 2026");
  await expect(page.getByText("هذا أول إصدار من المؤشر")).toBeVisible();
});

test("an unpublished month and an empty archive explain themselves", async ({ page }) => {
  await isolateIndex(page, []);
  await page.goto("/market-index");
  await expect(page.getByRole("heading", { name: "لم يُنشر أول إصدار بعد" })).toBeVisible();
  await page.goto("/market-index/2026-08");
  await expect(page.getByRole("heading", { name: "لا يوجد إصدار منشور لهذا الشهر" })).toBeVisible();
});
