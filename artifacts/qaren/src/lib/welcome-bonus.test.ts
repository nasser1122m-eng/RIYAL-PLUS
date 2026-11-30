import assert from "node:assert/strict";
import test from "node:test";
import { parseWelcomeMiles, welcomeMilesOutlook } from "./welcome-bonus";

const profile = { monthlySalary: 15000, monthlySpend: 6000, dining: 1000, travel: 0, groceries: 1500, fuel: 500, online: 1000, shopping: 1000, international: 0 };

test("the bank's welcome line is read into miles, target and window — or null when it names no miles", () => {
  assert.deepEqual(parseWelcomeMiles("25,000 ميل ترحيبي عند إنفاق 10,000 ر.س في أول 90 يوماً"), { miles: 25000, spendTarget: 10000, windowDays: 90 });
  assert.deepEqual(parseWelcomeMiles("10,000 ميل ترحيبي"), { miles: 10000, spendTarget: null, windowDays: null });
  assert.deepEqual(parseWelcomeMiles("٥٬٠٠٠ ميل عند إنفاق ٣٬٠٠٠ ريال خلال 3 أشهر"), { miles: 5000, spendTarget: 3000, windowDays: 90 });
  assert.deepEqual(parseWelcomeMiles("8,000 ميل عند إنفاق 5,000 ر.س"), { miles: 8000, spendTarget: 5000, windowDays: null });
  assert.equal(parseWelcomeMiles("100 ر.س كاش باك عند إنفاق 2,000 ر.س في أول 60 يوماً"), null);
  assert.equal(parseWelcomeMiles(null), null);
});

test("the outlook says whether the profile's spend reaches the target inside the window", () => {
  const reached = welcomeMilesOutlook({ milesProgram: "الفرسان", welcomeBonusAr: "25,000 ميل ترحيبي عند إنفاق 10,000 ر.س في أول 90 يوماً" }, profile, 20000);
  assert.deepEqual(reached, { welcome: { miles: 25000, spendTarget: 10000, windowDays: 90 }, firstYearMiles: 45000, reached: true, windowSpend: 18000 });
  const missed = welcomeMilesOutlook({ milesProgram: "الفرسان", welcomeBonusAr: "25,000 ميل عند إنفاق 20,000 ر.س في أول 60 يوماً" }, profile, 20000);
  assert.equal(missed?.reached, false);
  assert.equal(missed?.windowSpend, 12000);
  const unconditional = welcomeMilesOutlook({ milesProgram: "الفرسان", welcomeBonusAr: "10,000 ميل ترحيبي" }, profile, 20000);
  assert.equal(unconditional?.reached, true);
  const noWindow = welcomeMilesOutlook({ milesProgram: "الفرسان", welcomeBonusAr: "8,000 ميل عند إنفاق 5,000 ر.س" }, profile, 20000);
  assert.equal(noWindow?.reached, null);
  assert.equal(welcomeMilesOutlook({ milesProgram: null, welcomeBonusAr: "10,000 ميل ترحيبي" }, profile, 0), null, "not a miles card");
  assert.equal(welcomeMilesOutlook({ milesProgram: "الفرسان", welcomeBonusAr: null }, profile, 0), null);
});

// ------------------------------------------------------------------ a welcome line while it runs (29 Nov 2026)

test("a welcome line is shown while it runs, and not after the last day it names", async () => {
  const { liveWelcome, welcomeEndsOn } = await import("./welcome-bonus");
  const albilad = "50 ريال كاش باك إضافي عند إنفاق 1,000 ريال خلال 90 يوماً + استرداد رسوم الإصدار (1 أغسطس – 30 نوفمبر 2026)";
  assert.equal(welcomeEndsOn(albilad), "2026-11-30");
  assert.equal(liveWelcome(albilad, "2026-11-29"), albilad);
  assert.equal(liveWelcome(albilad, "2026-11-30"), albilad, "its last day is still its day");
  assert.equal(liveWelcome(albilad, "2026-12-01"), null);
  // Two days in one line (the bank's own page disagreed with itself): the later one is its last.
  const alinma = "عرض محدود: إصدار مجاني وبدون رسوم سنوية (تواريخ العرض في الصفحة متعارضة: حتى 31 أكتوبر 2026 / 1-30 نوفمبر 2026)";
  assert.equal(welcomeEndsOn(alinma), "2026-11-30");
  assert.equal(liveWelcome(alinma, "2026-11-15"), alinma);
  assert.equal(liveWelcome(alinma, "2026-12-05"), null);
  // Arabic-Indic digits, and a line that names no day at all.
  assert.equal(welcomeEndsOn("حتى ٣١ ديسمبر ٢٠٢٦"), "2026-12-31");
  const open = "25,000 ميل ترحيبي عند إنفاق 10,000 ريال خلال 90 يوماً";
  assert.equal(welcomeEndsOn(open), null);
  assert.equal(liveWelcome(open, "2030-01-01"), open);
  // Nothing to show.
  assert.equal(liveWelcome(null), null);
  assert.equal(liveWelcome("   "), null);
});
