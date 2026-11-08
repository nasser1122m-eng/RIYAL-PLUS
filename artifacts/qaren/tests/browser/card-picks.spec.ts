import { expect, test, type Page } from "@playwright/test";
import { fulfillLoyalty } from "./fixtures/loyalty";

// Every API call is mocked: the "best" labels must be judged against a catalogue we control.
const base = {
  bankId: 1,
  bank: { id: 1, nameAr: "بنك الاختبار", website: "https://example.com" },
  imageUrl: null,
  imageAltAr: null,
  network: null,
  tier: null,
  cardArtColor: "#123456",
  annualFee: 300,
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
  foreignTxFee: null,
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
  rating: 0,
  computedRating: 0,
  offersCount: 0,
  source: null,
  sourceUrl: null,
  updatedAt: "2026-01-01T00:00:00.000Z",
  createdAt: "2026-01-01T00:00:00.000Z",
};
// Card 1 leads dining AND groceries; card 2 is runner-up in both, so it must never be called "highest".
// catalogNetValue is the server's unrounded «الأفضل» sort value; the overall award needs a strict lead on it.
const leader = { ...base, id: 1, slug: "pick-fixture-1", nameAr: "بطاقة القائد", earnRates: { dining: 5, groceries: 4 }, catalogNetValue: 900 };
const runnerUp = { ...base, id: 2, slug: "pick-fixture-2", nameAr: "بطاقة الوصيف", earnRates: { dining: 3, groceries: 3 }, catalogNetValue: 500 };
const miles = (id: number, rate: number) => ({
  ...base, id, slug: `pick-fixture-${id}`, nameAr: `بطاقة أميال ${id}`, categories: ["miles"],
  cashbackRate: null, earnRates: null, milesProgram: "برنامج الاختبار", milesPerRiyal: rate, catalogNetValue: null,
});

// 105 cards: the list asks for a page of 100, but card 105 (past that page) has the only top dining rate.
const bigCatalogue = () => [
  leader,
  runnerUp,
  miles(3, 2),
  ...Array.from({ length: 101 }, (_, i) => ({ ...base, id: 4 + i, slug: `pick-fixture-${4 + i}`, nameAr: `بطاقة رقم ${4 + i}`, earnRates: { dining: 1 }, catalogNetValue: 400 - i })),
  { ...base, id: 105, slug: "pick-fixture-105", nameAr: "بطاقة المطاعم البعيدة", earnRates: { dining: 9 }, catalogNetValue: 1 },
];

function catalogueFor(url: URL, tie: boolean, big: boolean) {
  const limit = Number(url.searchParams.get("limit")) || undefined;
  // Like the server: filter, sort, then cut to the requested page.
  return listFor(url, tie, big).slice(0, limit);
}

function listFor(url: URL, tie: boolean, big: boolean) {
  if (big) return bigCatalogue();
  if (url.searchParams.get("category") === "miles") return [miles(3, 2), miles(4, 1)];
  // The search fixture ranks the runner-up first (as if only it matched the leading terms).
  if (url.searchParams.get("q")) return [{ ...runnerUp, catalogNetValue: 950 }, leader];
  if (url.searchParams.get("category") === "cashback") return [leader, runnerUp];
  // Column sorts reorder like the server would: the runner-up has the lowest fee and the highest cashback rate.
  if (url.searchParams.get("sort") === "lowest_fee") return [{ ...runnerUp, annualFee: 0 }, leader, miles(3, 2)];
  if (url.searchParams.get("sort") === "cashback") return [{ ...runnerUp, cashbackRate: 3 }, leader, miles(3, 2)];
  if (tie) return [leader, { ...runnerUp, catalogNetValue: leader.catalogNetValue }, miles(3, 2)];
  return [leader, runnerUp, miles(3, 2)];
}

async function isolateCatalogue(page: Page, { tie = false, big = false } = {}) {
  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.startsWith("/api/__clerk/")) return route.continue();
    const loyalty = fulfillLoyalty(route, url);
    if (loyalty) return loyalty;
    let body: unknown;
    if (url.pathname === "/api/cards") body = catalogueFor(url, tie, big);
    else if (url.pathname === "/api/banks") body = [base.bank];
    else throw new Error(`Unmocked API request in pick-label test: ${url.pathname}`);
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
  });
}

test("the unfiltered list names one overall leader and never hands a criterion to the runner-up", async ({ page }) => {
  await isolateCatalogue(page);
  await page.goto("/cards");
  await expect(page.getByTestId("answer-best-card")).toBeVisible();
  await expect(page.getByTestId("text-best-for-1")).toHaveText("الأفضل إجمالاً");
  await expect(page.getByTestId("text-best-for-2")).toHaveCount(0);
  await expect(page.getByTestId("text-best-for-3")).toHaveText("الأفضل للأميال");
  await expect(page.getByTestId("card-row-3")).not.toContainText("أعلى صافي قيمة");
  // The leader's answer moved into its award box, so no list row is featured twice.
  await expect(page.locator(".cl.is-featured")).toHaveCount(0);
});

test("the list is a compact table and award winners carry a ribbon directly above their line", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await isolateCatalogue(page);
  await page.goto("/cards");
  const month = await page.evaluate(() => new Intl.DateTimeFormat("ar-SA-u-nu-latn-ca-gregory", { year: "numeric", month: "long" }).format(new Date()));
  await expect(page.getByTestId("text-table-title")).toHaveText(`قارن عروض البطاقات لشهر ${month}`);
  const table = page.getByTestId("table-cards");
  await expect(table.locator(".cl-headrow")).toBeVisible();
  await expect(table.locator(".cl-headrow")).toContainText("العرض الترحيبي");
  await expect(page.getByTestId("text-row-ribbon-1")).toHaveText(`أفضل بطاقة إجمالاً — ${month}`);
  await expect(page.getByTestId("text-row-ribbon-3")).toHaveText(`أفضل بطاقة للأميال — ${month}`);
  await expect(page.getByTestId("text-row-ribbon-2")).toHaveCount(0);
  // The ribbon is the row's own header: the very next element is that card's line.
  const next = await page.getByTestId("text-row-ribbon-1").evaluate((el) => el.nextElementSibling?.getAttribute("data-testid"));
  expect(next).toBe("card-row-1");
  // Cells: reward range in an LTR isolate with its type, the welcome offer, and the type for a card with no award.
  await expect(page.getByTestId("text-reward-2")).toContainText("1%–3%");
  await expect(page.getByTestId("text-reward-2")).toContainText("كاش باك");
  await expect(page.getByTestId("card-row-2").locator(".cl-kind")).toHaveText("كاش باك");
  await expect(page.getByTestId("text-reward-3")).toContainText("2 ميل / ر.س");
  await expect(page.getByTestId("text-reward-3")).not.toContainText("%");
  await expect(page.getByTestId("card-row-2").locator(".cl-offer")).toContainText("غير معلن");
});

test("«التفاصيل» opens every detail of the line in place and closing returns focus to it", async ({ page }) => {
  await isolateCatalogue(page);
  await page.goto("/cards");
  const toggle = page.getByTestId("button-card-more-2");
  const panel = page.getByTestId("panel-card-details-2");
  await expect(panel).toBeHidden();
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await toggle.scrollIntoViewIfNeeded();
  const before = await page.evaluate(() => window.scrollY);
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await expect(panel).toBeVisible();
  expect(Math.abs((await page.evaluate(() => window.scrollY)) - before)).toBeLessThan(4);
  for (const text of ["المكافأة الترحيبية", "الحد الأدنى للراتب", "رسوم المشتريات الدولية", "صالات المطارات", "قيمتها لك", "تفاصيل المكافآت", "تفاصيل البطاقة", "آخر تحديث"]) {
    await expect(panel).toContainText(text);
  }
  await expect(page.getByTestId("link-card-details-2")).toHaveAttribute("href", "/cards/pick-fixture-2");
  await page.getByTestId("button-card-less-2").click();
  await expect(panel).toBeHidden();
  await expect(toggle).toBeFocused();
  // Keyboard: Enter on the focused toggle opens it again.
  await page.keyboard.press("Enter");
  await expect(panel).toBeVisible();
});

test("awards use the whole catalogue: a card past the first 100 can win, and the overall box shows its deciding figure", async ({ page }) => {
  await isolateCatalogue(page, { big: true });
  await page.goto("/cards");
  await expect(page.getByTestId("text-results-count")).toContainText("100");
  await expect(page.getByTestId("card-row-105")).toHaveCount(0);
  const dining = page.getByTestId("award-dining");
  await expect(dining).toHaveAttribute("data-card-id", "105");
  await expect(dining).toContainText("بطاقة المطاعم البعيدة");
  await expect(page.getByTestId("text-award-reason-dining")).toContainText("9%");
  // Card 1 leads on the fixed-profile net value; that figure is the box's winning fact, apart from «قيمتها لك».
  const facts = page.getByTestId("facts-award-overall");
  await expect(facts.locator(".is-win")).toContainText("صافي القيمة لإنفاق نموذجي");
  await expect(facts.locator(".is-win")).toContainText("900 ر.س سنوياً");
  await expect(facts).toContainText("قيمتها لك");
  await expect(page.getByTestId("text-award-reason-overall")).toContainText("900 ر.س سنوياً");
});

test("«اختيارات ريال+» shows one box per award, in order, with the month, reason and working actions", async ({ page }) => {
  await isolateCatalogue(page);
  await page.goto("/cards");
  const section = page.getByTestId("section-awards");
  await expect(section).toContainText("اختيارات ريال+ لهذا الشهر");
  const month = await page.evaluate(() => new Intl.DateTimeFormat("ar-SA-u-nu-latn-ca-gregory", { year: "numeric", month: "long" }).format(new Date()));
  await expect(section.locator("article.rp-award")).toHaveCount(2);
  await expect(section.locator("article.rp-award").first()).toHaveAttribute("data-testid", "award-overall");
  await expect(page.getByTestId("text-award-ribbon-overall")).toHaveText(`أفضل بطاقة إجمالاً — ${month}`);
  await expect(page.getByTestId("text-award-ribbon-miles")).toHaveText(`أفضل بطاقة للأميال — ${month}`);
  await expect(page.getByTestId("award-overall")).toContainText("بطاقة القائد");
  await expect(page.getByTestId("answer-best-card").getByTestId("link-answer-best-card-calc")).toHaveAttribute("href", "/best-card");
  await expect(page.getByTestId("answer-best-card").getByTestId("link-answer-card-detail")).toHaveAttribute("href", "/cards/pick-fixture-1");
  // The miles box states miles per riyal and never a riyal value.
  const milesBox = page.getByTestId("award-miles");
  await expect(page.getByTestId("text-award-reason-miles")).toContainText("2 ميل / ر.س");
  await expect(milesBox).not.toContainText("سنوياً بعد الرسوم");
  // The runner-up wins nothing, so it has no box.
  await expect(section).not.toContainText("بطاقة الوصيف");
  await expect(page.getByTestId("link-awards-method")).toHaveAttribute("href", "/how-we-compare#awards");
  await expect(page.getByTestId("link-award-apply-1")).toHaveAttribute("href", "https://example.com/");
  // Compare in the box and in the row is the same selection.
  await page.getByTestId("button-award-compare-3").check();
  await expect(page.getByTestId("button-compare-card-3")).toBeChecked();
  await page.getByTestId("button-compare-card-3").evaluate((el) => el.scrollIntoView({ block: "center" }));
  await page.getByTestId("button-compare-card-3").uncheck();
  await expect(page.getByTestId("button-award-compare-3")).not.toBeChecked();
});

test("two cards tied for the top value get no overall award; other awards still show", async ({ page }) => {
  await isolateCatalogue(page, { tie: true });
  await page.goto("/cards");
  await expect(page.getByTestId("section-awards")).toBeVisible();
  await expect(page.getByTestId("award-overall")).toHaveCount(0);
  await expect(page.getByTestId("answer-best-card")).toHaveCount(0);
  await expect(page.locator("main")).not.toContainText("الأفضل إجمالاً");
  await expect(page.getByTestId("text-best-for-1")).toHaveText("الأفضل للمطاعم");
  await expect(page.getByTestId("award-dining")).toContainText("بطاقة القائد");
  await expect(page.getByTestId("award-miles")).toBeVisible();
});

test("a visitor with saved spending (default «الأعلى قيمة لك») still sees the award boxes and the row ribbons", async ({ page }) => {
  await isolateCatalogue(page);
  // Personal values are not part of this check; leave them unanswered.
  await page.route("**/api/cards/values", (route) => route.abort());
  await page.addInitScript(() => {
    const profile = { monthlySalary: 15000, dining: 1500, travel: 500, groceries: 2000, fuel: 600, online: 800, shopping: 700, international: 300 };
    localStorage.setItem("rp.mySpending.v1", JSON.stringify({ profile, updatedAt: new Date().toISOString(), origin: "local" }));
  });
  await page.goto("/cards");
  await expect(page.getByTestId("select-sort")).toHaveValue("personal_value");
  await expect(page.getByTestId("section-awards")).toBeVisible();
  await expect(page.getByTestId("award-overall")).toBeVisible();
  await expect(page.getByTestId("text-row-ribbon-1")).toBeVisible();
});

test("another sort or a narrowed list shows no award section", async ({ page }) => {
  await isolateCatalogue(page);
  await page.goto("/cards?sort=lowest_fee");
  await expect(page.getByTestId("card-row-1")).toBeVisible();
  await expect(page.getByTestId("section-awards")).toHaveCount(0);
  await expect(page.locator("[data-testid^=text-row-ribbon-]")).toHaveCount(0);
  await page.goto("/cards?category=cashback");
  await expect(page.getByTestId("card-row-1")).toBeVisible();
  await expect(page.getByTestId("section-awards")).toHaveCount(0);
  await expect(page.locator("[data-testid^=text-best-for-]")).toHaveCount(0);
});

test("on a 390px phone the award boxes stack with a two-column facts grid and nothing overflows", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await isolateCatalogue(page);
  await page.goto("/cards");
  await expect(page.getByTestId("award-overall")).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  const cols = await page.getByTestId("award-overall").locator(".rp-award-facts").evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(" ").length);
  expect(cols).toBe(2);
  // Table lines become stacked mini-cards: no header row, a three-cell strip, the apply button full width.
  await expect(page.getByTestId("table-cards").locator(".cl-headrow")).toBeHidden();
  const line = page.getByTestId("card-row-2");
  const strip = await line.locator(".cl-main").evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(" ").length);
  expect(strip).toBe(3);
  const [lineBox, applyBox] = await Promise.all([line.boundingBox(), page.getByTestId("link-apply-card-2").boundingBox()]);
  expect(applyBox!.width).toBeGreaterThan(lineBox!.width - 40);
  await expect(page.getByTestId("text-row-ribbon-1")).toBeVisible();
  await page.getByTestId("button-card-more-1").click();
  await expect(page.getByTestId("panel-card-details-1")).toBeVisible();
  const after = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(after).toBeLessThanOrEqual(0);
});

test("a miles-only list makes no net-riyal leader claim", async ({ page }) => {
  await isolateCatalogue(page);
  await page.goto("/cards?category=miles");
  await expect(page.getByTestId("card-row-3")).toBeVisible();
  await expect(page.getByTestId("answer-best-card")).toHaveCount(0);
  await expect(page.locator(".pr-pick")).toHaveCount(0);
  await expect(page.locator("main")).not.toContainText("الأفضل إجمالاً");
});

test("category and search lists scope the leader to that list and show no catalogue-wide criteria", async ({ page }) => {
  await isolateCatalogue(page);
  await page.goto("/cards?category=cashback");
  await expect(page.getByTestId("answer-best-card")).toContainText("الأعلى قيمة بين بطاقات");
  await expect(page.locator("main")).not.toContainText("الأفضل إجمالاً");
  await expect(page.locator(".pr-pick")).toHaveCount(1);

  await page.goto("/cards?q=%D8%A8%D8%B7%D8%A7%D9%82%D8%A9");
  await expect(page.getByTestId("answer-best-card")).toContainText("الأعلى قيمة في هذه النتائج");
  await expect(page.getByTestId("answer-best-card")).toContainText("بطاقة الوصيف");
  await expect(page.locator("main")).not.toContainText("الأفضل إجمالاً");
  await expect(page.locator(".pr-pick")).toHaveCount(1);
});

test("on desktop the fee and reward headers sort the table through the sort link, and awards return only on «الأفضل»", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await isolateCatalogue(page);
  await page.goto("/cards");
  const fee = page.getByTestId("button-sort-fee");
  const reward = page.getByTestId("button-sort-reward");
  const rowIds = () => page.locator("[data-testid=table-cards] article[data-testid^=card-row-]").evaluateAll((els) => els.map((el) => el.getAttribute("data-testid")));
  await expect(page.getByTestId("section-awards")).toBeVisible();
  await expect(fee.locator("xpath=..")).toHaveAttribute("aria-sort", "none");
  await expect(reward.locator("xpath=..")).toHaveAttribute("aria-sort", "none");
  // The welcome-offer header is a plain label: there is no sort for it.
  await expect(page.getByTestId("table-cards").locator(".cl-headrow button")).toHaveCount(2);

  await fee.click();
  await expect(page).toHaveURL(/[?&]sort=lowest_fee/);
  await expect(fee.locator("xpath=..")).toHaveAttribute("aria-sort", "ascending");
  await expect(reward.locator("xpath=..")).toHaveAttribute("aria-sort", "none");
  await expect(page.getByTestId("select-sort")).toHaveValue("lowest_fee");
  await expect.poll(rowIds).toEqual(["card-row-2", "card-row-1", "card-row-3"]);
  await expect(page.getByTestId("section-awards")).toHaveCount(0);
  await expect(page.locator("[data-testid^=text-row-ribbon-]")).toHaveCount(0);
  await expect(page.locator("[data-testid^=text-best-for-]")).toHaveCount(0);

  await reward.click();
  await expect(page).toHaveURL(/[?&]sort=cashback/);
  await expect(reward.locator("xpath=..")).toHaveAttribute("aria-sort", "descending");
  await expect(fee.locator("xpath=..")).toHaveAttribute("aria-sort", "none");
  await expect(page.getByTestId("select-sort")).toHaveValue("cashback");
  await expect.poll(rowIds).toEqual(["card-row-2", "card-row-1", "card-row-3"]);
  await expect(page.getByTestId("section-awards")).toHaveCount(0);

  // The table reloads in the new order; keyboard focus comes back to the header that was used.
  await expect(reward).toBeFocused();

  // Clicking the active column again returns to the default «الأفضل» ranking, and the awards come back.
  await reward.click();
  await expect(page).toHaveURL(/[?&]sort=best/);
  await expect(reward.locator("xpath=..")).toHaveAttribute("aria-sort", "none");
  await expect(page.getByTestId("section-awards")).toBeVisible();
  await expect(page.getByTestId("text-row-ribbon-1")).toBeVisible();
  await expect.poll(rowIds).toEqual(["card-row-1", "card-row-2", "card-row-3"]);

  // A sorted link opens already sorted, with the header marked.
  await page.goto("/cards?sort=lowest_fee");
  await expect(page.getByTestId("button-sort-fee").locator("xpath=..")).toHaveAttribute("aria-sort", "ascending");
});

test("on a phone the column headers are hidden and the toolbar select still sorts", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await isolateCatalogue(page);
  await page.goto("/cards");
  await expect(page.getByTestId("card-row-1")).toBeVisible();
  await expect(page.getByTestId("button-sort-fee")).toBeHidden();
  await page.getByTestId("select-sort").selectOption("lowest_fee");
  await expect(page).toHaveURL(/[?&]sort=lowest_fee/);
  await expect(page.getByTestId("section-awards")).toHaveCount(0);
});
