import { expect, test, type Page } from "@playwright/test";
import { fulfillLoyalty } from "./fixtures/loyalty";

// Every API call is intercepted: these tests never read or write the development catalogue.
// The fixtures are built so the "best" answer flips when the visitor changes an input.
const stamp = "2026-01-01T00:00:00.000Z";

const plan = (id: number, nameAr: string, basePremium: number, ratePercent: number) => ({
  id,
  slug: `finance-fixture-plan-${id}`,
  type: "motor_comprehensive",
  nameAr,
  providerNameAr: `شركة ${nameAr}`,
  providerNameEn: null,
  brandColor: "#123456",
  logoUrl: null,
  website: null,
  basePremium,
  ratePercent,
  deductible: 500,
  coverageLimit: 1_000_000,
  networkSize: null,
  coverageAr: ["الحوادث"],
  exclusionsAr: [],
  isShariaCompliant: true,
  summaryAr: null,
  prosAr: [],
  consAr: [],
  isSample: true,
  archivedAt: null,
  createdAt: stamp,
  updatedAt: stamp,
});

// At 30,000 riyals plan B's lower minimum wins; at 100,000 plan A's lower rate wins.
const plans = [plan(1, "خطة أ", 1000, 2), plan(2, "خطة ب", 800, 3)];

const loan = (id: number, nameAr: string, aprMin: number, minSalary: number) => ({
  id,
  slug: `finance-fixture-loan-${id}`,
  type: "personal",
  nameAr,
  bankId: null,
  providerNameAr: `جهة ${nameAr}`,
  providerNameEn: null,
  brandColor: "#123456",
  logoUrl: null,
  website: null,
  aprMin,
  aprMax: aprMin + 3,
  adminFeePercent: 1,
  adminFeeMax: 5000,
  minSalary,
  minAmount: 10_000,
  maxAmount: 1_000_000,
  minTermMonths: 6,
  maxTermMonths: 60,
  maxDsrPercent: 33.33,
  salaryTransferRequired: true,
  isShariaCompliant: true,
  featuresAr: [],
  summaryAr: null,
  prosAr: [],
  consAr: [],
  isSample: true,
  archivedAt: null,
  createdAt: stamp,
  updatedAt: stamp,
});

// Loan B is cheaper but needs a 15,000 salary, above the 12,000 default.
const loans = [loan(11, "تمويل أ", 6, 4000), loan(12, "تمويل ب", 5, 15_000), loan(13, "تمويل ج", 7, 4000)];

async function isolateCatalogue(page: Page) {
  await page.route("**/api/**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.pathname.startsWith("/api/__clerk/")) return route.continue();
    const loyalty = fulfillLoyalty(route, url);
    if (loyalty) return loyalty;
    if (request.method() !== "GET") throw new Error(`Unexpected write: ${request.method()} ${url.pathname}`);
    const ids = (url.searchParams.get("ids") || "").split(",").map(Number);
    let body: unknown;
    if (url.pathname === "/api/insurance") body = plans;
    else if (url.pathname === "/api/loans") body = loans;
    else if (url.pathname === "/api/insurance/compare") body = { plans: ids.map((id) => plans.find((p) => p.id === id)).filter(Boolean) };
    else if (url.pathname === "/api/loans/compare") body = { products: ids.map((id) => loans.find((p) => p.id === id)).filter(Boolean) };
    else throw new Error(`Unmocked API request in finance test: ${url.pathname}`);
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
  });
}

async function setField(page: Page, testId: string, value: number) {
  const input = page.getByTestId(testId);
  await input.fill(String(value));
  await input.blur();
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => window.localStorage.clear());
  await isolateCatalogue(page);
});

test("insurance: the answer follows the visitor's car value", async ({ page }) => {
  await page.goto("/insurance?type=motor_comprehensive");
  const answer = page.getByTestId("answer-best-insurance");
  await setField(page, "input-car-value", 30_000);
  await expect(answer).toContainText("خطة ب");
  await setField(page, "input-car-value", 100_000);
  await expect(answer).toContainText("خطة أ");
  await expect(page.getByTestId("text-indicative")).toBeVisible();
  const scroll = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(scroll).toBeLessThanOrEqual(0);
});

test("loans: eligibility, whole-riyal instalments and compare", async ({ page }) => {
  await page.goto("/loans");
  const answer = page.getByTestId("answer-best-loan");
  await expect(answer).toContainText("تمويل أ");
  await expect(page.getByTestId("text-loan-eligibility-12")).toContainText("غير مؤهل");

  await setField(page, "input-loan-salary", 20_000);
  await expect(answer).toContainText("تمويل ب");
  await expect(page.getByTestId("text-loan-eligibility-12")).not.toContainText("غير مؤهل");
  // Estimates are shown in whole riyals, never with stray halalas.
  await expect(page.getByTestId("text-loan-monthly-12")).toContainText(/[\d,]+ ر\.س/);
  await expect(page.getByTestId("text-loan-monthly-12")).not.toContainText(/\d\.\d+ ر\.س/);

  await page.getByTestId("button-compare-loan-11").check();
  await page.getByTestId("button-compare-loan-12").check();
  const tray = page.getByTestId("tray-compare-loans");
  await expect(tray).toContainText("اخترت 2");
  await page.getByTestId("link-compare-loans").click();
  await expect(page).toHaveURL(/\/loans\/compare\?ids=11(,|%2C)12$/);
  const table = page.getByTestId("table-compare-loans");
  await expect(table).toContainText("تمويل أ");
  await expect(table).toContainText("تمويل ب");

  await page.getByTestId("button-remove-loan-12").click();
  await expect(page).toHaveURL(/\/loans$/);
});
