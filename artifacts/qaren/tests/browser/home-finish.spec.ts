import { devices, expect, test } from "@playwright/test";
import { fulfillLoyalty } from "./fixtures/loyalty";

// Read-only, isolated catalogue: these checks never alter development data.
const cards = [1, 2, 3].map(id => ({
  id, slug: `home-fixture-${id}`, nameAr: `بطاقة فحص ${id}`,
  status: "active", bank: { id: 1, nameAr: "جهة اختبار", shortNameAr: "جهة اختبار" },
  imageUrl: null, annualFee: id * 100, cashbackRate: id, minSalary: 5000,
  categories: id === 3 ? ["no_fee"] : ["cashback"], benefitsAr: [],
  travelBenefitsAr: [], insuranceBenefitsAr: [], prosAr: [], consAr: [],
  earnRates: {}, foreignTxFee: 2, eligibilityAr: "راجع الشروط لدى الجهة المصدرة.",
}));
for (const width of [1440, 390]) {
  test.describe(`homepage at ${width}px`, () => {
  const device = width === 1440 ? devices["Desktop Chrome"] : devices["iPhone 13"];
  test.use({
    userAgent: device.userAgent,
    isMobile: device.isMobile,
    hasTouch: device.hasTouch,
    deviceScaleFactor: device.deviceScaleFactor,
    viewport: { width, height: 900 },
  });
  test.beforeEach(async ({ page }) => {
    await page.route("**/api/**", async route => {
      const url = new URL(route.request().url());
      if (url.pathname.startsWith("/api/__clerk/")) return route.continue();
      const loyalty = fulfillLoyalty(route, url);
      if (loyalty) return loyalty;
      // The only non-GET call is the read-only value computation behind the mega-menu pick.
      const valuesCall = url.pathname === "/api/cards/values";
      expect(route.request().method()).toBe(valuesCall ? "POST" : "GET");
      let body: unknown;
      if (valuesCall) body = {
        results: cards.map(c => ({ cardId: c.id, slug: c.slug, status: "valued", netValue: 1000 - c.id * 100, yearlyRewards: 1000, annualFee: c.annualFee, fxCost: 0, eligible: true, rank: c.id })),
        profileSummaryAr: "", disclaimerAr: "", engine: "fixture", computedAt: "2026-10-01T00:00:00.000Z",
      };
      if (url.pathname === "/api/home") body = {
        topCashbackCard: cards[0], bestTravelCard: cards[1], bestOffer: null,
        mostViewedOffer: null, endingSoon: [], trending: [], newestOffers: [],
        topCompanies: [], featuredPlatform: null,
      };
      if (url.pathname === "/api/cards") body = cards;
      if (url.pathname === "/api/cards/compare") body = {
        cards: cards.filter(c => (url.searchParams.get("ids") || "").split(",").includes(String(c.id))),
        highlights: {},
      };
      if (url.pathname === "/api/market/snapshot") body = { groups: [], updatedAt: null };
      if (url.pathname === "/api/search") body = { cards: [], offers: [], platforms: [], companies: [], banks: [] };
      if (url.pathname === "/api/insurance" || url.pathname === "/api/loans") body = [];
      if (body === undefined) throw new Error(`Unmocked homepage API request: ${url.pathname}`);
      await route.fulfill({ json: body });
    });
    await page.goto("/");
  });

  test("institution logo strip loops leftwards without a seam, pauses, and degrades honestly", async ({ page }) => {
    const section = page.getByTestId("section-brand-marquee");
    await section.scrollIntoViewIfNeeded();
    await expect(section).toContainText("ولا تعني شراكة");
    const track = page.getByTestId("brand-marquee-track");
    const read = () => track.evaluate((t) => {
      const [a, b] = [...t.querySelectorAll(".rp-marquee-list")].map((l) => l.getBoundingClientRect());
      return { x: new DOMMatrix(getComputedStyle(t).transform).m41, a: a!.width, b: b!.width, seam: b!.left - (a!.left + a!.width) };
    });
    const first = await read();
    await page.waitForTimeout(700);
    const second = await read();
    expect(second.x).toBeLessThan(first.x); // moving right-to-left
    expect(Math.abs(first.a - first.b)).toBeLessThan(0.5); // identical copies
    expect(Math.abs(first.seam)).toBeLessThan(0.5); // the copy starts exactly where the first list ends
    expect(first.a).toBeGreaterThan(width); // one copy always fills the viewport
    // Only the first copy is exposed to assistive tech; logos carry no links or focus stops.
    await expect(page.locator('[data-testid^="brand-logo-"]')).toHaveCount(16);
    await expect(page.locator('.rp-marquee-list[aria-hidden="true"] > li')).toHaveCount(16);
    await expect(page.locator(".rp-marquee a, .rp-marquee button")).toHaveCount(0);
    await expect(page.getByRole("img", { name: "البنك السعودي الأول" })).toHaveCount(1);

    await page.getByTestId("button-brand-marquee-pause").click();
    await expect(page.getByTestId("button-brand-marquee-pause")).toHaveAttribute("aria-pressed", "true");
    const p1 = await read();
    await page.waitForTimeout(500);
    expect((await read()).x).toBeCloseTo(p1.x, 0);

    // A missing logo file shows the institution's name, never a blank or invented mark.
    await page.route("**/assets/brands/institutions/sab.svg", (route) => route.fulfill({ status: 404, body: "" }));
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.reload();
    await page.getByTestId("section-brand-marquee").scrollIntoViewIfNeeded();
    await expect(page.locator(".rp-marquee-list:not([aria-hidden]) .rp-marquee-fallback")).toHaveText(["البنك السعودي الأول"]);
    await expect(page.locator('.rp-marquee-list[aria-hidden="true"]')).toBeHidden();
    expect((await read()).x).toBe(0);
  });

  test("finish, carousel, comparison/resource tabs and search", async ({ page }) => {
    await expect(page.locator(".hf-products > article")).toHaveCount(3);
    await expect(page.locator(".hf-tray > a")).toHaveCount(12);
    const hero = page.locator(".hf-hero");
    await expect(hero).not.toContainText(/[0-9٠-٩]/);
    await expect(hero.locator("h1")).toHaveText("وراء كل قرار مالي أذكى،صورة أوضح.");
    await expect(hero.locator("img")).toHaveAttribute("src", /images\/riyal-crafted\/home.webp$/);
    expect(await hero.locator("h1").evaluate(el => getComputedStyle(el).fontSize)).toBe(width === 1440 ? "52px" : "34px");
    // No grey "image unavailable" box: the cards tile shows the illustrative card face.
    await expect(page.locator(".hf-tray .hf-tile-card [data-art=\"illustrative\"]")).toHaveCount(1);
    const nav = page.getByRole("navigation", { name: "التنقل الرئيسي", exact: true });
    if (width === 1440) {
      await expect(nav).toBeVisible();
      // Nine mega-menu triggers (insurance and finance included); each opens a panel with its hub link and closes on Escape.
      const triggers = nav.locator('[data-testid^="button-mega-"]:not([data-testid^="button-mega-value-"])');
      await expect(triggers).toHaveCount(9);
      await page.getByTestId("button-mega-cards").click();
      await expect(page.getByRole("link", { name: "كل البطاقات ←", exact: true })).toBeVisible();
      // The live pick names its criterion and comes from the engine's top-ranked card.
      await expect(page.getByText("الأعلى صافي قيمة لإنفاق نموذجي", { exact: true })).toBeVisible();
      await expect(page.locator(".rp-mega-pick h3")).toHaveText("بطاقة فحص 1");
      await page.keyboard.press("Escape");
      await expect(page.getByRole("link", { name: "كل البطاقات ←", exact: true })).toBeHidden();
      await expect(page.getByTestId("button-mega-cards")).toBeFocused();
    } else {
      await expect(nav).toBeHidden();
      await page.getByTestId("button-mobile-menu").click();
      await expect(page.getByRole("dialog")).toBeVisible();
      await page.getByRole("dialog").getByRole("link", { name: "الرئيسية", exact: true }).click();
      await expect(page.getByRole("dialog")).toBeHidden();
    }
    const current = page.locator(".hf-story-main");
    expect(await current.locator(".hf-story-copy").evaluate(el => getComputedStyle(el).position)).toBe("absolute");
    expect(await page.locator(".hf-story-side").first().evaluate(el => getComputedStyle(el).opacity)).toBe("0.33");
    const first = await current.getAttribute("href");
    await page.getByRole("button", { name: "المقال التالي", exact: true }).click();
    await expect(current).not.toHaveAttribute("href", first!);
    await page.getByRole("button", { name: "المقال السابق", exact: true }).focus();
    await page.keyboard.press("Enter");
    await expect(current).toHaveAttribute("href", first!);
    await page.getByRole("button", { name: "عرض المقال 5", exact: true }).click();
    await expect(current).toHaveAttribute("href", "/learn/real-return");
    await expect(page.getByRole("button", { name: "عرض المقال 5", exact: true })).toHaveAttribute("aria-current", "true");
    await page.getByRole("button", { name: "المقال التالي", exact: true }).click();
    await expect(current).toHaveAttribute("href", "/learn/travel-card-guide");
    await page.getByRole("button", { name: "المقال السابق", exact: true }).click();
    await expect(current).toHaveAttribute("href", "/learn/real-return");
    const tabs = page.getByRole("tablist", { name: "أنواع المقارنة" });
    await tabs.getByRole("tab", { name: "العروض", exact: true }).click();
    await expect(tabs.getByRole("tab", { name: "العروض", exact: true })).toHaveAttribute("aria-selected", "true");
    await expect(page.getByText("لا توجد عروض متاحة حالياً", { exact: true })).toBeVisible();
    await expect(page.locator(".hf-products")).toHaveCount(0);
    await tabs.getByRole("tab", { name: "العروض", exact: true }).press("End");
    await expect(tabs.getByRole("tab", { name: "منصات الاستثمار", exact: true })).toHaveAttribute("aria-selected", "true");
    await expect(tabs.getByRole("tab", { name: "منصات الاستثمار", exact: true })).toBeFocused();
    await expect(page.getByText("لا توجد منصة مميزة حالياً", { exact: true })).toBeVisible();
    await expect(page.locator(".hf-compare").getByRole("link", { name: "استكشف الكل" })).toHaveAttribute("href", "/investments");
    await tabs.getByRole("tab", { name: "البطاقات", exact: true }).click();
    await expect(page.locator(".hf-products > article")).toHaveCount(3);
    await page.locator(".hf-products details summary").first().click();
    await expect(page.locator(".hf-products details").first()).toHaveAttribute("open", "");
    const resourceTabs = page.getByRole("tablist", { name: "موضوعات المعرفة" });
    const resourceTitles = [
      "اختر بطاقة تكافئ إنفاقك الحقيقي", "اعرف قيمة العرض قبل ما تستخدمه",
      "قارن المنصات بالتفاصيل المهمة", "رتّب مكافآت سفرك بوضوح",
    ];
    const resourceLinks = ["/cards", "/offers", "/investments", "/travel"];
    for (let i = 0; i < 4; i++) {
      await resourceTabs.getByRole("tab").nth(i).click();
      await expect(resourceTabs.getByRole("tab").nth(i)).toHaveAttribute("aria-selected", "true");
      await expect(resourceTabs.locator('[aria-selected="true"]')).toHaveCount(1);
      await expect(page.locator(".hf-resource h3")).toHaveText(resourceTitles[i]);
      await expect(page.locator(".hf-resource-links a").first()).toHaveAttribute("href", resourceLinks[i]);
      await expect(page.locator(".cr-resource-art > img")).toHaveAttribute("src", new RegExp(`riyal-illus/${["wallet", "tag", "growth", "travel"][i]}.webp$`));
    }
    await resourceTabs.getByRole("tab").last().press("Home");
    await expect(resourceTabs.getByRole("tab").first()).toBeFocused();
    await expect(page.locator(".hf-resource h3")).toHaveText(resourceTitles[0]);
    // Trigger lazy images, then inspect actual image decoding and element bounds.
    for (const section of await page.locator(".hf > section").all()) {
      await section.scrollIntoViewIfNeeded();
    }
    await expect.poll(async () => page.locator(".hf img").evaluateAll(images =>
      images.filter(el => el.getBoundingClientRect().width > 0 && (!(el as HTMLImageElement).complete || !(el as HTMLImageElement).naturalWidth)).map(el => (el as HTMLImageElement).src),
    )).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    // Carousel neighbours are intentionally cropped at the page edge. Every other
    // control must fit, and the neighbours still need a visible clickable area.
    for (const side of await page.locator(".hf-story-side").all()) {
      expect(await side.evaluate(el => {
        const box = el.getBoundingClientRect();
        return Math.min(innerWidth, box.right) - Math.max(0, box.left) > 10;
      })).toBe(true);
    }
    const outside = await page.locator(".hf :is(a,button,input):not(.hf-story-side), .rp-site-header :is(a,button,input)").evaluateAll(elements =>
      elements.filter(el => {
        const box = el.getBoundingClientRect();
        return box.width > 0 && (box.left < -1 || box.right > innerWidth + 1);
      }).map(el => el.textContent),
    );
    expect(outside).toEqual([]);
    await expect(page.locator(".hf-frame")).not.toContainText("بطاقة فحص");
    await page.getByTestId("input-hero-search").fill("بطاقة سفر");
    await page.getByTestId("button-hero-search").click();
    await expect(page).toHaveURL(/\/search\?q=/);
    expect(new URL(page.url()).searchParams.get("q")).toBe("بطاقة سفر");
  });
  for (const selected of [[3, 1], [2, 3, 1]]) {
    test(`selected cards ${selected.join(",")} reach the comparison unchanged`, async ({ page }) => {
      const compare = page.getByRole("link", { name: "افتح مقارنة البطاقات المختارة", exact: true });
      const prompt = page.getByRole("status").filter({ hasText: "اختر بطاقة ثانية لفتح المقارنة." });
      const product = (id: number) => page.locator(".hf-products > article").filter({
        has: page.getByRole("heading", { name: cards[id - 1].nameAr, exact: true }),
      });
      await expect(page.locator(".hf-products > article")).toHaveCount(3);
      await expect(compare).toHaveCount(0);
      await product(selected[0]).getByRole("button", { name: "أضف للمقارنة", exact: true }).click();
      await expect(prompt).toBeVisible();
      await expect(compare).toHaveCount(0);
      for (const id of selected.slice(1)) {
        await product(id).getByRole("button", { name: "أضف للمقارنة", exact: true }).click();
        await expect(product(id).getByRole("button", { name: "أزل من المقارنة", exact: true })).toHaveAttribute("aria-pressed", "true");
        await expect(compare).toBeVisible();
        await expect(prompt).toHaveCount(0);
      }
      // Exercise the threshold in both directions; stale links must disappear.
      for (const id of selected.slice(1)) {
        await product(id).getByRole("button", { name: "أزل من المقارنة", exact: true }).click();
      }
      await expect(prompt).toBeVisible();
      await expect(compare).toHaveCount(0);
      for (const id of selected.slice(1)) {
        await product(id).getByRole("button", { name: "أضف للمقارنة", exact: true }).click();
      }
      await expect(compare).toHaveAttribute("href", `/cards/compare?ids=${selected.join(",")}`);
      const response = page.waitForResponse(r => new URL(r.url()).pathname === "/api/cards/compare");
      await compare.click();
      await expect(page).toHaveURL(new RegExp(`/cards/compare\\?ids=${selected.join("(,|%2C)")}$`));
      expect(new URL((await response).url()).searchParams.get("ids")).toBe(selected.join(","));
      await expect(page.locator('[data-testid^="button-remove-card-"]')).toHaveCount(selected.length);
      for (const card of cards) {
        const remove = page.getByTestId(`button-remove-card-${card.id}`);
        if (selected.includes(card.id)) {
          await expect(remove).toBeVisible();
          await expect(page.getByRole("columnheader").filter({ has: remove })).toContainText(card.nameAr);
        } else {
          await expect(remove).toHaveCount(0);
        }
      }
    });
  }
  });
}
