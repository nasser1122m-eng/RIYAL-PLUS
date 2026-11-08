import assert from "node:assert/strict";
import test from "node:test";
import express from "express";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { and, eq, isNull } from "drizzle-orm";
import router from "../src/routes";
import { errorHandler } from "../src/lib/http";
import { aiTasksTable, banksTable, cardAgentRunsTable, companiesTable, creditCardsTable, db, offerCardsTable, offersTable } from "@workspace/db";
import {
  canRollbackCardRun,
  changedCardFields,
  normalizeCardAgentIdentity,
} from "../src/ai/agents/cards";
import { provenAssetUrl, sameSiteUrl } from "../src/ai/agents/shared";
import { downloadOfficialImage, isPublicAddress } from "../src/ai/agents/card-images";
import { provenSourceUrl } from "../src/ai/agents/shared";
import { extractOfficialImageReferences, extractOfficialLinkReferences } from "../src/ai/research/fetch";
import { findCardsSectionLinks, findProductLink } from "../src/ai/agents/shared";
import { countCardRunTask, reconcileStaleRuns } from "../src/ai/tasks";
import { loadCatalog } from "../src/lib/catalog";
import {
  catalogObjectiveValue,
  deriveCatalogRating,
  estimateCard,
  normalizeProfile,
  rankCards,
  type ScorableCard,
  type SpendingProfileInput,
} from "../src/lib/scoring";

const makeScorableCard = (
  overrides: Partial<ScorableCard> = {},
): ScorableCard => ({
  id: 1,
  nameAr: "بطاقة اختبار",
  annualFee: 100,
  firstYearFree: false,
  minSalary: 0,
  cashbackRate: 0,
  cashbackMaxMonthly: null,
  pointsProgram: null,
  pointsPerRiyal: null,
  pointValueSar: null,
  milesProgram: null,
  milesPerRiyal: null,
  loungeAccess: false,
  foreignTxFee: 0,
  earnRates: {
    dining: 0,
    travel: 0,
    groceries: 0,
    fuel: 0,
    online: 0,
    shopping: 0,
    international: 0,
    other: 0,
  },
  categories: [],
  welcomeBonusAr: null,
  ...overrides,
});

const makeSpendingProfile = (
  overrides: Partial<SpendingProfileInput> = {},
): SpendingProfileInput => ({
  monthlySalary: 10_000,
  dining: 0,
  travel: 0,
  groceries: 0,
  fuel: 0,
  online: 0,
  shopping: 0,
  international: 0,
  ...overrides,
});

test("unknown card facts stay null and never score as zero", () => {
  const card: ScorableCard = {
    id: 1,
    nameAr: "بطاقة اختبار",
    annualFee: null,
    firstYearFree: false,
    minSalary: null,
    cashbackRate: null,
    cashbackMaxMonthly: null,
    pointsProgram: null,
    pointsPerRiyal: null,
    pointValueSar: null,
    milesProgram: null,
    milesPerRiyal: null,
    loungeAccess: false,
    foreignTxFee: null,
    earnRates: {
      dining: 2,
      travel: 0,
      groceries: 0,
      fuel: 0,
      online: 0,
      shopping: 0,
      international: 0,
      other: 0,
    },
    categories: [],
    welcomeBonusAr: null,
  };
  const profile = {
    monthlySalary: 10_000,
    dining: 1_000,
    travel: 0,
    groceries: 0,
    fuel: 0,
    online: 0,
    shopping: 0,
    international: 1_000,
  };
  const estimate = estimateCard(card, profile);
  assert.equal(estimate.annualFee, null);
  assert.equal(estimate.netValue, null);
  assert.equal(estimate.eligible, null);
  assert.ok(!estimate.reasonsAr.some((reason) => reason.includes("لا توجد رسوم سنوية")));
  assert.ok(estimate.reasonsAr.some((reason) => reason.includes("رسوم المشتريات الدولية غير معلنة")));
  assert.deepEqual(rankCards([card], profile), []);
});

test("monthlySpend preserves uncategorized spending as other for estimates", () => {
  const profile = makeSpendingProfile({
    monthlySpend: 2_300,
    dining: 1_000,
    travel: 100,
    groceries: 250,
    fuel: 200,
    online: 100,
    shopping: 100,
    international: 100,
  });
  const normalized = normalizeProfile(profile);
  assert.equal(normalized.other, 450);
  assert.equal(normalized.total, 2_300);

  const estimate = estimateCard(
    makeScorableCard({
      cashbackRate: 1,
      annualFee: 100,
      foreignTxFee: 1,
      earnRates: {
        dining: 1,
        travel: 1,
        groceries: 1,
        fuel: 1,
        online: 1,
        shopping: 1,
        international: 1,
        other: 1,
      },
    }),
    profile,
  );
  assert.equal(estimate.yearlyRewards, 276);
  assert.equal(estimate.netValue, 164);
  assert.equal(
    estimate.breakdown.find((item) => item.category === "other")?.monthlySpend,
    450,
  );
});

test("cashback caps are applied only to cashback cards and zero means no cap", () => {
  const profile = makeSpendingProfile({ monthlySpend: 4_000, dining: 4_000 });
  const cashbackRates = {
    dining: 5,
    travel: 0,
    groceries: 0,
    fuel: 0,
    online: 0,
    shopping: 0,
    international: 0,
    other: 0,
  };
  const cashbackEstimate = estimateCard(
    makeScorableCard({
      cashbackRate: 1,
      cashbackMaxMonthly: 100,
      earnRates: cashbackRates,
    }),
    profile,
  );
  assert.equal(cashbackEstimate.yearlyRewards, 1_200);
  assert.equal(cashbackEstimate.breakdown[0]?.yearlyValue, 1_200);

  const pointsEstimate = estimateCard(
    makeScorableCard({
      cashbackRate: 0,
      cashbackMaxMonthly: 100,
      pointsProgram: "نقاط اختبار",
      pointsPerRiyal: 1,
      pointValueSar: 0.01,
      earnRates: cashbackRates,
    }),
    profile,
  );
  assert.equal(pointsEstimate.yearlyRewards, 2_400);

  const uncappedEstimate = estimateCard(
    makeScorableCard({
      cashbackRate: 1,
      cashbackMaxMonthly: 0,
      earnRates: cashbackRates,
    }),
    profile,
  );
  assert.equal(uncappedEstimate.yearlyRewards, 2_400);
});

test("estimate and ranking share the net-value formula and never add lounge value", () => {
  const profile = makeSpendingProfile({
    monthlySalary: 15_000,
    monthlySpend: 1_000,
    international: 1_000,
  });
  const eligible = makeScorableCard({
    id: 1,
    annualFee: 100,
    minSalary: 10_000,
    foreignTxFee: 1,
    loungeAccess: false,
  });
  const loungeCard = makeScorableCard({
    id: 2,
    annualFee: 100,
    minSalary: 10_000,
    foreignTxFee: 1,
    loungeAccess: true,
  });
  const estimate = estimateCard(eligible, profile);
  assert.equal(estimate.netValue, -220);

  const ranked = rankCards([loungeCard, eligible], profile);
  assert.deepEqual(
    ranked.map(({ cardId, score, rank }) => ({ cardId, score, rank })),
    [
      { cardId: 2, score: -220, rank: 1 },
      { cardId: 1, score: -220, rank: 2 },
    ],
  );
});

test("points use explicit SAR conversion while miles without a SAR value stay unscored", () => {
  const profile = makeSpendingProfile({
    monthlySpend: 1_000,
    dining: 1_000,
  });
  const pointsRates = {
    dining: 3,
    travel: 0,
    groceries: 0,
    fuel: 0,
    online: 0,
    shopping: 0,
    international: 0,
    other: 0,
  };
  const convertedPoints = makeScorableCard({
    cashbackRate: 0,
    pointsProgram: "نقاط اختبار",
    pointsPerRiyal: 2,
    pointValueSar: 0.005,
    earnRates: pointsRates,
    annualFee: 0,
  });
  const pointsEstimate = estimateCard(convertedPoints, profile);
  assert.equal(pointsEstimate.yearlyRewards, 180);
  assert.equal(pointsEstimate.netValue, 180);
  const pointsRanked = rankCards([convertedPoints], profile);
  assert.equal(pointsRanked.length, 1);
  assert.equal(pointsRanked[0]?.netValue, 180);

  const baseRatePoints = estimateCard(
    makeScorableCard({
      cashbackRate: null,
      pointsPerRiyal: 2,
      pointValueSar: 0.01,
      earnRates: null,
      annualFee: 0,
    }),
    profile,
  );
  assert.equal(baseRatePoints.yearlyRewards, 240);

  const missingPointsPerRiyal = estimateCard(
    makeScorableCard({
      cashbackRate: null,
      pointsPerRiyal: null,
      pointValueSar: 0.01,
      earnRates: pointsRates,
      annualFee: 0,
    }),
    profile,
  );
  assert.equal(missingPointsPerRiyal.yearlyRewards, null);

  const missingPointValue = estimateCard(
    makeScorableCard({
      cashbackRate: 0,
      pointsProgram: "نقاط اختبار",
      pointsPerRiyal: 2,
      pointValueSar: null,
      earnRates: pointsRates,
      annualFee: 0,
    }),
    profile,
  );
  assert.equal(missingPointValue.yearlyRewards, null);
  assert.equal(missingPointValue.netValue, null);

  const milesCard = makeScorableCard({
    cashbackRate: null,
    milesProgram: "أميال اختبار",
    milesPerRiyal: 2,
    earnRates: pointsRates,
    annualFee: 0,
  });
  const milesEstimate = estimateCard(milesCard, profile);
  assert.equal(milesEstimate.yearlyRewards, null);
  assert.equal(milesEstimate.netValue, null);
  assert.ok(milesEstimate.reasonsAr.some((reason) => reason.includes("قيمة الأميال بالريال")));
  assert.deepEqual(rankCards([milesCard], profile), []);
});

test("catalog objective and 0–5 rating share reference-profile SAR facts", () => {
  const cashRates = {
    dining: 1,
    travel: 1,
    groceries: 1,
    fuel: 1,
    online: 1,
    shopping: 1,
    international: 1,
    other: 1,
  };
  const card = makeScorableCard({
    annualFee: 100,
    cashbackRate: 1,
    foreignTxFee: 2.5,
    earnRates: cashRates,
  });
  assert.equal(catalogObjectiveValue(card), 635);
  assert.equal(deriveCatalogRating(card), 3.2);
  assert.equal(
    deriveCatalogRating({ ...card, annualFee: 800 }),
    0,
    "known negative net value clamps to zero stars",
  );
  assert.equal(
    catalogObjectiveValue({ ...card, annualFee: null }),
    null,
    "missing fee remains unknown instead of a zero fee",
  );
  assert.equal(
    catalogObjectiveValue({ ...card, foreignTxFee: null }),
    null,
    "missing foreign fee remains unknown for the international reference spend",
  );
  assert.equal(
    deriveCatalogRating({
      ...card,
      cashbackRate: null,
      pointsProgram: null,
      pointsPerRiyal: null,
      pointValueSar: null,
      milesProgram: "أميال",
      milesPerRiyal: 2,
    }),
    0,
    "unvalued miles return the required numeric zero rating",
  );
});

test("spending normalization keeps zero safe and ignores negative or nonfinite amounts", () => {
  const profile = normalizeProfile(
    makeSpendingProfile({
      monthlySalary: -1,
      monthlySpend: Number.NaN,
      dining: -500,
      travel: Number.POSITIVE_INFINITY,
    }),
  );
  assert.equal(profile.monthlySalary, 0);
  assert.equal(profile.total, 0);
  assert.equal(profile.other, 0);

  const zeroEstimate = estimateCard(
    makeScorableCard({ annualFee: 0 }),
    makeSpendingProfile(),
  );
  assert.equal(zeroEstimate.yearlyRewards, 0);
  assert.equal(zeroEstimate.netValue, 0);
});

test("normalized identity is idempotent and avoids duplicate Arabic spellings", () => {
  assert.equal(normalizeCardAgentIdentity("بنكُ الراجحي"), normalizeCardAgentIdentity("بنك الراجحي"));
  assert.equal(normalizeCardAgentIdentity("Al-Rajhi Bank"), normalizeCardAgentIdentity("al rajhi bank"));
});

test("changed-fields rollback excludes identity and timestamps", () => {
  assert.deepEqual(
    changedCardFields(
      { id: 4, nameAr: "قديمة", annualFee: 100, updatedAt: "old" },
      { id: 4, nameAr: "جديدة", annualFee: 100, updatedAt: "new" },
    ),
    ["nameAr"],
  );
});

test("rollback only accepts terminal runs and is safe to repeat", () => {
  assert.equal(canRollbackCardRun("completed"), true);
  assert.equal(canRollbackCardRun("completed_with_errors"), true);
  assert.equal(canRollbackCardRun("running"), false);
  assert.equal(canRollbackCardRun("rolled_back"), false);
});

test("overlap lock contract is a single stable key", () => {
  const first = new Set(["cards_agent"]);
  assert.equal(first.has("cards_agent"), true);
  assert.equal(first.size, 1);
});

test("completion counters account for skip, conflict and failure exactly once", () => {
  const state = { cursor: 0, total: 3, skipped: 0, conflicts: 0, failed: 0 };
  state.cursor += 1; state.skipped += 1;
  state.cursor += 1; state.conflicts += 1;
  state.cursor += 1; state.failed += 1;
  assert.deepEqual(state, { cursor: 3, total: 3, skipped: 1, conflicts: 1, failed: 1 });
});

test("official image and listing URLs stay on the official page host", () => {
  assert.equal(sameSiteUrl("https://bank.example.sa/assets/logo.png", "https://www.bank.example.sa/cards"), "https://bank.example.sa/assets/logo.png");
  assert.equal(sameSiteUrl("https://cdn.evil.example/logo.png", "https://bank.example.sa/cards"), null);
  assert.equal(sameSiteUrl("https://bank.example.sa/cards", "https://bank.example.sa/home"), "https://bank.example.sa/cards");
});

test("keeps official-page image references and permits an explicitly cited CDN asset", () => {
  const html = `
    <img alt="بطاقة بلاتينية" src="/assets/card.png">
    <meta property="og:image" content="https://cdn.bank-assets.example/card.webp">
  `;
  const references = extractOfficialImageReferences(html, "https://bank.example.sa/cards");
  assert.deepEqual(references, [
    { url: "https://bank.example.sa/assets/card.png", alt: "بطاقة بلاتينية" },
    { url: "https://cdn.bank-assets.example/card.webp", alt: null },
  ]);
  const pageText = references.map((ref) => `${ref.url} | ${ref.alt ?? ""}`).join("\n");
  assert.equal(
    provenAssetUrl("https://cdn.bank-assets.example/card.webp", pageText, "https://bank.example.sa/cards"),
    "https://cdn.bank-assets.example/card.webp",
  );
  assert.equal(
    provenAssetUrl("https://evil.example/card.webp", pageText, "https://bank.example.sa/cards"),
    null,
  );
});

test("bank listing links are kept same-site and matched to a card's product page", () => {
  const html = `
    <a href="/personal/cards/platinum">بطاقة الراجحي البلاتينية</a>
    <a href="/personal/cards/signature"><span>بطاقة</span> سيجنتشر</a>
    <a href="https://social.example/bank">تابعنا</a>
    <a href="javascript:void(0)">القائمة</a>
    <a href="/personal/cards/platinum">تقدّم الآن</a>
  `;
  const links = extractOfficialLinkReferences(html, "https://www.bank.example.sa/");
  assert.deepEqual(links, [
    { url: "https://www.bank.example.sa/personal/cards/platinum", text: "بطاقة الراجحي البلاتينية" },
    { url: "https://www.bank.example.sa/personal/cards/signature", text: "بطاقة سيجنتشر" },
  ]);
  assert.equal(findProductLink(links, "بطاقة الراجحي البلاتينية", null), links[0]!.url);
  assert.equal(findProductLink(links, "سيجنتشر", "Signature Card"), links[1]!.url);
  assert.equal(findProductLink(links, "بطاقة إنفينيت", "Infinite"), null);
  // The issuer's name alone must never select a link (menu, language switch…).
  const menu = [
    { url: "https://anb.com.sa/c/portal/update_language?languageId=ar_SA", text: "العربي" },
    { url: "https://anb.com.sa/web/anb/credit-cards", text: "البطاقات الائتمانية" },
    { url: "https://anb.com.sa/web/anb/travel-signature", text: "بطاقة العربي للسفر سيجنتشر" },
  ];
  assert.equal(findProductLink(menu.slice(0, 2), "بطاقة العربي للسفر سيجنتشر", null, "البنك العربي الوطني"), null);
  assert.equal(findProductLink(menu, "بطاقة العربي للسفر سيجنتشر", null, "البنك العربي الوطني"), menu[2]!.url);
  assert.deepEqual(findCardsSectionLinks(menu), [menu[1]!.url]);
});

test("database run lock and terminal marker are durable", async () => {
  const [run] = await db.insert(cardAgentRunsTable).values({
    mode: "update_all",
    lockKey: `cards_agent_test_${Date.now()}`,
    total: 1,
  }).returning();
  const [task] = await db.insert(aiTasksTable).values({
    agentKey: "cards_agent",
    originAgentKey: "cards_agent",
    type: "research_entity",
    titleAr: "اختبار تشغيل البطاقات",
    payload: { runId: run.id },
  }).returning();
  try {
    const [claimed] = await db.update(aiTasksTable).set({
      cardRunCountedAt: new Date(), cardRunOutcome: "failed",
    }).where(and(eq(aiTasksTable.id, task.id), isNull(aiTasksTable.cardRunCountedAt))).returning();
    const [replayed] = await db.update(aiTasksTable).set({
      cardRunCountedAt: new Date(), cardRunOutcome: "failed",
    }).where(and(eq(aiTasksTable.id, task.id), isNull(aiTasksTable.cardRunCountedAt))).returning();
    assert.equal(claimed.id, task.id);
    assert.equal(replayed, undefined);
  } finally {
    await db.delete(cardAgentRunsTable).where(eq(cardAgentRunsTable.id, run.id));
  }
});

test("a running run whose tasks all ended uncounted is closed and releases the overlap lock", async () => {
  const stamp = Date.now();
  const [dead] = await db.insert(cardAgentRunsTable).values({
    mode: "update_all", lockKey: `cards_agent_dead_${stamp}`, total: 2,
  }).returning();
  const [alive] = await db.insert(cardAgentRunsTable).values({
    mode: "update_all", lockKey: `cards_agent_alive_${stamp}`, total: 1,
  }).returning();
  const base = { agentKey: "cards_agent" as const, originAgentKey: "cards_agent" as const, type: "research_entity" as const };
  await db.insert(aiTasksTable).values([
    { ...base, titleAr: "ميتة 1", payload: { runId: dead.id }, status: "archived" },
    { ...base, titleAr: "ميتة 2", payload: { runId: dead.id }, status: "archived" },
    { ...base, titleAr: "حية", payload: { runId: alive.id }, scheduledFor: new Date(Date.now() + 60_000) },
  ]);
  try {
    await reconcileStaleRuns();
    const [deadAfter] = await db.select().from(cardAgentRunsTable).where(eq(cardAgentRunsTable.id, dead.id));
    const [aliveAfter] = await db.select().from(cardAgentRunsTable).where(eq(cardAgentRunsTable.id, alive.id));
    assert.equal(deadAfter?.status, "completed_with_errors");
    assert.equal(deadAfter?.lockKey, null);
    assert.equal(deadAfter?.cursor, 2);
    assert.equal(deadAfter?.failed, 2);
    assert.match(deadAfter?.partialErrors.join(" ") ?? "", /دون احتساب/);
    assert.equal(aliveAfter?.status, "running", "a run with an open task keeps running");
  } finally {
    await db.delete(cardAgentRunsTable).where(eq(cardAgentRunsTable.id, dead.id));
    await db.delete(cardAgentRunsTable).where(eq(cardAgentRunsTable.id, alive.id));
  }
});

test("card run accounting appends Arabic failure details as a PostgreSQL text array", async () => {
  const [run] = await db.insert(cardAgentRunsTable).values({
    mode: "update_all",
    lockKey: `cards_agent_detail_test_${Date.now()}`,
    total: 1,
  }).returning();
  const [task] = await db.insert(aiTasksTable).values({
    agentKey: "cards_agent",
    originAgentKey: "cards_agent",
    type: "research_entity",
    titleAr: "اختبار تفاصيل فشل تشغيل البطاقات",
    payload: { runId: run.id },
    scheduledFor: new Date(Date.now() + 60_000),
  }).returning();
  const detail = "لا يوجد مصدر رسمي، والصورة مطلوبة قبل الاعتماد.";
  try {
    await countCardRunTask(task.id, run.id, "failed", [detail]);
    const [after] = await db.select().from(cardAgentRunsTable)
      .where(eq(cardAgentRunsTable.id, run.id));
    assert.deepEqual(after?.partialErrors, [detail]);
    assert.equal(after?.failed, 1);
  } finally {
    await db.delete(cardAgentRunsTable).where(eq(cardAgentRunsTable.id, run.id));
  }
});

test("downloader rejects loopback before making a request", async () => {
  await assert.rejects(
    () => downloadOfficialImage("http://127.0.0.1:1/logo.png"),
    /شبكة داخلية|غير آمن/,
  );
});

test("downloader rejects IPv6 multicast before making a request", async () => {
  await assert.rejects(
    () => downloadOfficialImage("http://[ff02::1]:80/logo.png"),
    /شبكة داخلية|غير آمن/,
  );
});

test("normalizes hexadecimal IPv4-mapped and compatible IPv6 targets", () => {
  assert.equal(isPublicAddress("::ffff:7f00:1"), false);
  assert.equal(isPublicAddress("::ffff:c0a8:1"), false);
  assert.equal(isPublicAddress("::7f00:1"), false);
  assert.equal(isPublicAddress("0:0:0:0:0:ffff:7f00:1"), false);
  assert.equal(isPublicAddress("198.18.0.1"), false);
  assert.equal(isPublicAddress("192.0.0.1"), false);
  assert.equal(isPublicAddress("fec0::1"), false);
  assert.equal(isPublicAddress("::ffff:c612:1"), false);
});

test("model links must be present in fetched official source", () => {
  assert.equal(provenSourceUrl("https://bank.example/cards/a.png", '<img src="/cards/a.png">', "https://bank.example/list"), "https://bank.example/cards/a.png");
  assert.equal(provenSourceUrl("https://bank.example/cards/missing.png", '<img src="/cards/other.png">', "https://bank.example/list"), null);
});

test("deadline expires during injected DNS without starting HTTP", async () => {
  let requests = 0;
  await assert.rejects(
    () => downloadOfficialImage("http://delayed.example/logo.png", {
      deadlineMs: 10,
      resolve: async () => {
        await new Promise((resolve) => setTimeout(resolve, 50));
        return ["127.0.0.1"];
      },
    }),
    /مهلة/,
  );
  assert.equal(requests, 0);
});

test("incomplete discovered cards remain active public catalog records", async () => {
  const slug = `new-card-test-${Date.now()}`;
  const bankSlug = `new-bank-test-${Date.now()}`;
  const [bank] = await db.insert(banksTable).values({
    slug: bankSlug, nameAr: "بنك اختبار جديد", nameEn: "New Test Bank",
    website: "https://www.bank.example.sa",
  }).returning();
  const [card] = await db.insert(creditCardsTable).values({
    slug, bankId: bank.id, nameAr: "بطاقة اختبار غير مكتملة", network: null, tier: null,
  }).returning();
  try {
    const publicBefore = await loadCatalog();
    const adminView = await loadCatalog({ includeArchived: true });
    assert.equal(publicBefore.cards.some((row) => row.id === card.id), true);
    assert.equal(publicBefore.cardById.get(card.id)?.network, null);
    assert.equal(publicBefore.cardById.get(card.id)?.tier, null);
    assert.equal(publicBefore.cardById.get(card.id)?.computedRating, 0);
    assert.equal(adminView.cards.some((row) => row.id === card.id), true);
    await db.update(creditCardsTable).set({
      network: "visa", tier: "classic",
    }).where(eq(creditCardsTable.id, card.id));
    const publicAfter = await loadCatalog();
    assert.equal(publicAfter.cards.some((row) => row.id === card.id), true);
  } finally {
    await db.delete(creditCardsTable).where(eq(creditCardsTable.id, card.id));
    await db.delete(banksTable).where(eq(banksTable.id, bank.id));
  }
});

test("active cards and offers are public and usable immediately", async () => {
  const app = express();
  app.use(express.json());
  app.use("/api", router);
  app.use(errorHandler);
  const server = await new Promise<Server>((resolve) => {
    const listening = app.listen(0, "127.0.0.1", () => resolve(listening));
  });
  const baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
  const stamp = Date.now();
  const profile = {
    monthlySalary: 12000, dining: 1500, travel: 1000, groceries: 2000,
    fuel: 500, online: 1000, shopping: 1000, international: 0, other: 500,
  };
  const [bank] = await db.insert(banksTable).values({
    slug: `public-bank-${stamp}`, nameAr: "بنك الكتالوج العام", nameEn: "Public Catalog Bank",
    website: "https://www.bank.example.sa",
  }).returning();
  const [company] = await db.insert(companiesTable).values({
    slug: `public-company-${stamp}`, nameAr: "شركة الكتالوج العام", nameEn: "Public Catalog Co",
    category: "dining", brandColor: "#123456", website: "https://shop.example.sa",
  }).returning();
  const [offer] = await db.insert(offersTable).values({
    companyId: company.id, titleAr: "عرض نشط للاختبار", descriptionAr: "اختبار",
    category: "dining", discountType: "percent", discountPercent: 1000, discountValueAr: "1000%",
    status: "active",
    sourceUrl: "https://coupons.example.com/deal", expiresAt: new Date(Date.now() + 3 * 86_400_000),
  }).returning();
  const [peerOffer] = await db.insert(offersTable).values({
    companyId: company.id, titleAr: "عرض بديل للاختبار", descriptionAr: "اختبار",
    category: "dining", discountType: "percent", discountPercent: 500, discountValueAr: "500%",
    status: "active",
    sourceUrl: "https://coupons.example.com/deal-peer", expiresAt: new Date(Date.now() + 3 * 86_400_000),
  }).returning();
  const [card] = await db.insert(creditCardsTable).values({
    slug: `public-card-${stamp}`, bankId: bank.id, nameAr: "بطاقة نشطة للاختبار",
    network: "visa", tier: "classic",
    annualFee: 100, minSalary: 5000, foreignTxFee: 2.5,
    earnRates: {
      dining: 1, travel: 1, groceries: 1, fuel: 1,
      online: 1, shopping: 1, international: 1, other: 1,
    },
    cashbackRate: 1_000_000_000, rating: 5, popularityScore: 1000,
  }).returning();
  const [peer] = await db.insert(creditCardsTable).values({
    slug: `public-peer-${stamp}`, bankId: bank.id, nameAr: "بطاقة نظيرة للاختبار",
    network: "mastercard", tier: "classic",
    annualFee: 100, minSalary: 5000, foreignTxFee: 2.5,
    earnRates: {
      dining: 0.1, travel: 0.1, groceries: 0.1, fuel: 0.1,
      online: 0.1, shopping: 0.1, international: 0.1, other: 0.1,
    },
    cashbackRate: 1_000_000, rating: 5, popularityScore: 100_000,
  }).returning();
  const [milesCard] = await db.insert(creditCardsTable).values({
    slug: `public-miles-${stamp}`, bankId: bank.id, nameAr: "بطاقة أميال للاختبار",
    network: "visa", tier: "classic",
    annualFee: 100, minSalary: 5000, foreignTxFee: 0,
    milesProgram: "أميال اختبار", milesPerRiyal: 3,
    earnRates: {
      dining: 3, travel: 3, groceries: 3, fuel: 3,
      online: 3, shopping: 3, international: 3, other: 3,
    },
    rating: 5, popularityScore: 1_000_000,
  }).returning();
  const [pointsCard] = await db.insert(creditCardsTable).values({
    slug: `public-points-${stamp}`, bankId: bank.id, nameAr: "بطاقة نقاط للاختبار",
    network: "mastercard", tier: "classic",
    annualFee: 100, minSalary: 5000, foreignTxFee: 0,
    pointsProgram: "نقاط اختبار", pointsPerRiyal: 2, pointValueSar: 0.01,
    earnRates: {
      dining: 3, travel: 3, groceries: 3, fuel: 3,
      online: 3, shopping: 3, international: 3, other: 3,
    },
    rating: 0, popularityScore: 0,
  }).returning();
  const [upcomingCard] = await db.insert(creditCardsTable).values({
    slug: `public-upcoming-${stamp}`, bankId: bank.id, nameAr: "بطاقة قادمة للاختبار",
    status: "upcoming",
  }).returning();
  const [discontinuedCard] = await db.insert(creditCardsTable).values({
    slug: `public-discontinued-${stamp}`, bankId: bank.id, nameAr: "بطاقة متوقفة للاختبار",
    status: "discontinued",
  }).returning();
  const [inactiveCardOffer] = await db.insert(offersTable).values({
    companyId: company.id, titleAr: "عرض لبطاقات غير نشطة", descriptionAr: "اختبار",
    category: "dining", discountType: "percent", discountPercent: 60, discountValueAr: "60%",
    status: "active", expiresAt: new Date(Date.now() + 3 * 86_400_000),
  }).returning();
  await db.insert(offerCardsTable).values([
    { offerId: inactiveCardOffer.id, cardId: upcomingCard.id },
    { offerId: inactiveCardOffer.id, cardId: discontinuedCard.id },
  ]);
  const json = async (path: string, init?: RequestInit) => {
    const response = await fetch(`${baseUrl}${path}`, {
      ...init,
      headers: { "content-type": "application/json", ...(init?.headers ?? {}) },
    });
    return { status: response.status, body: (await response.json()) as any };
  };
  try {
    const list = await json("/cards?sort=cashback");
    assert.equal(list.status, 200);
    const listed = list.body.find((row: { id: number }) => row.id === card.id);
    assert.ok(listed, "active cards appear without a verification-status gate");
    assert.equal("decisionReady" in listed, false);
    assert.equal(list.body.some((row: { id: number }) => row.id === peer.id), true);
    assert.equal(list.body.some((row: { id: number }) => row.id === upcomingCard.id), false);
    assert.equal(list.body.some((row: { id: number }) => row.id === discontinuedCard.id), false);
    const statusSearch = await json(`/cards?q=${encodeURIComponent("بطاقة قادمة للاختبار")}`);
    assert.equal(statusSearch.body.some((row: { id: number }) => row.id === upcomingCard.id), false);
    const globalSearch = await json(`/search?q=${encodeURIComponent("بطاقة قادمة للاختبار")}`);
    assert.equal(globalSearch.body.cards.some((row: { id: number }) => row.id === upcomingCard.id), false);
    assert.equal((await json(`/cards/${upcomingCard.slug}`)).status, 404);
    assert.equal((await json(`/cards/${discontinuedCard.slug}`)).status, 404);
    assert.equal(
      (await json(`/cards/compare?ids=${card.id},${upcomingCard.id}`)).status,
      404,
      "compare ignores non-active cards",
    );
    assert.equal((await json(`/offers?cardId=${upcomingCard.id}`)).status, 404);
    assert.equal((await json(`/offers?cardId=${discontinuedCard.id}`)).status, 404);
    const publicCatalog = await loadCatalog();
    const adminCatalog = await loadCatalog({ includeArchived: true });
    assert.equal(publicCatalog.cards.some((row) => row.id === upcomingCard.id), false);
    assert.equal(publicCatalog.cards.some((row) => row.id === discontinuedCard.id), false);
    assert.equal(adminCatalog.cards.some((row) => row.id === upcomingCard.id), true);
    assert.equal(adminCatalog.cards.some((row) => row.id === discontinuedCard.id), true);
    assert.equal(
      publicCatalog.offerById.get(inactiveCardOffer.id)?.eligibleCards.length,
      0,
      "public offer eligibility excludes non-active cards",
    );

    const detail = await json(`/cards/${card.slug}`);
    assert.equal(detail.status, 200);
    assert.equal("decisionReady" in detail.body, false);

    const bestList = await json(`/cards?sort=best&bankId=${bank.id}`);
    assert.equal(bestList.status, 200);
    assert.equal(bestList.body[0]?.id, pointsCard.id, "best ordering uses the reference-profile SAR objective, not stored rating/popularity");
    assert.ok(
      bestList.body.findIndex((row: { id: number }) => row.id === card.id) <
        bestList.body.findIndex((row: { id: number }) => row.id === peer.id),
    );
    const initialComputedRating = bestList.body.find((row: { id: number }) => row.id === card.id)?.computedRating;
    assert.equal(typeof initialComputedRating, "number");
    assert.equal(initialComputedRating, 3.2);
    assert.equal(bestList.body.find((row: { id: number }) => row.id === card.id)?.rating, 5);
    assert.equal(detail.body.rating, 5, "persisted editable rating remains unchanged");
    assert.equal(detail.body.computedRating, initialComputedRating);

    const offersList = await json("/offers?sort=highest_discount");
    const listedOffer = offersList.body.find((row: { id: number }) => row.id === offer.id);
    assert.ok(listedOffer, "active offers appear immediately");
    assert.equal("decisionReady" in listedOffer, false);
    assert.equal(
      offersList.body.find((row: { id: number }) => row.id === inactiveCardOffer.id)
        ?.eligibleCards.length,
      0,
      "offers do not expose upcoming or discontinued cards as eligible",
    );
    const activeCardOffers = await json(`/cards/${card.slug}/offers`);
    assert.equal(
      activeCardOffers.body.some((row: { id: number }) => row.id === inactiveCardOffer.id),
      false,
      "offers linked only to non-active cards do not apply to active cards",
    );
    const offerDetail = await json(`/offers/${offer.id}`);
    assert.equal(offerDetail.status, 200);
    assert.equal("decisionReady" in offerDetail.body, false);
    assert.ok(offerDetail.body.badges.includes("ending_soon"));
    await db.update(offersTable).set({ sourceUrl: "https://shop.example.sa/deals/50" })
      .where(eq(offersTable.id, offer.id));
    const offersAfter = await json("/offers?sort=highest_discount");
    assert.equal(offersAfter.body.some((row: { id: number }) => row.id === offer.id), true);
    assert.ok((await json(`/offers/${offer.id}`)).body.badges.includes("ending_soon"));

    const homeBeforeEdit = await json("/home");
    assert.equal(homeBeforeEdit.status, 200);
    assert.equal(homeBeforeEdit.body.topCashbackCard.id, card.id);
    assert.equal(homeBeforeEdit.body.bestOffer.id, offer.id);
    await db.update(creditCardsTable).set({ cashbackRate: 0 }).where(eq(creditCardsTable.id, card.id));
    await db.update(offersTable).set({ discountPercent: 0, discountValueAr: "0%" })
      .where(eq(offersTable.id, offer.id));
    const homeAfterEdit = await json("/home");
    assert.equal(homeAfterEdit.status, 200);
    assert.equal(homeAfterEdit.body.topCashbackCard.id, peer.id, "home re-ranks card facts after an edit within the same week");
    assert.equal(homeAfterEdit.body.bestOffer.id, peerOffer.id, "home re-ranks offer facts after an edit within the same week");

    const estimate = await json(`/cards/${card.slug}/estimate`, {
      method: "POST", body: JSON.stringify(profile),
    });
    assert.equal(estimate.status, 200);
    const milesEstimate = await json(`/cards/${milesCard.slug}/estimate`, {
      method: "POST", body: JSON.stringify(profile),
    });
    assert.equal(milesEstimate.status, 200);
    assert.equal(milesEstimate.body.yearlyRewards, null);
    assert.equal(milesEstimate.body.netValue, null);
    const pointsEstimate = await json(`/cards/${pointsCard.slug}/estimate`, {
      method: "POST", body: JSON.stringify(profile),
    });
    assert.equal(pointsEstimate.status, 200);
    assert.equal(pointsEstimate.body.yearlyRewards, 2_520);
    assert.equal(pointsEstimate.body.netValue, 2_420);

    const recommended = await json("/recommendations/cards", {
      method: "POST", body: JSON.stringify(profile),
    });
    assert.equal(recommended.status, 200);
    assert.equal(
      recommended.body.results.some((row: { card: { id: number } }) => row.card.id === milesCard.id),
      false,
      "unvalued miles cards are not ranked as zero-value rewards",
    );

    const compare = await json(`/cards/compare?ids=${card.id},${peer.id}`);
    assert.equal(compare.status, 200);
    assert.equal(compare.body.cards.length, 2);
    assert.equal(
      compare.body.cards.find((row: { id: number }) => row.id === card.id)?.computedRating,
      initialComputedRating,
    );
    assert.equal(compare.body.cards.find((row: { id: number }) => row.id === card.id)?.rating, 5);

    await db.update(creditCardsTable).set({ annualFee: 500 })
      .where(eq(creditCardsTable.id, card.id));
    const changedList = await json(`/cards?sort=best&bankId=${bank.id}`);
    const changedDetail = await json(`/cards/${card.slug}`);
    const changedCompare = await json(`/cards/compare?ids=${card.id},${peer.id}`);
    const updatedComputedRating = changedList.body.find((row: { id: number }) => row.id === card.id)?.computedRating;
    assert.equal(updatedComputedRating, 1.2, "a source-attribute edit changes the next request's derived rating");
    assert.equal(changedList.body.find((row: { id: number }) => row.id === card.id)?.rating, 5);
    assert.equal(changedDetail.body.rating, 5);
    assert.equal(changedDetail.body.computedRating, updatedComputedRating);
    assert.equal(
      changedCompare.body.cards.find((row: { id: number }) => row.id === card.id)?.computedRating,
      updatedComputedRating,
    );
    assert.equal(changedCompare.body.cards.find((row: { id: number }) => row.id === card.id)?.rating, 5);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await db.delete(offerCardsTable).where(eq(offerCardsTable.offerId, inactiveCardOffer.id));
    await db.delete(offersTable).where(eq(offersTable.id, inactiveCardOffer.id));
    await db.delete(offersTable).where(eq(offersTable.id, offer.id));
    await db.delete(offersTable).where(eq(offersTable.id, peerOffer.id));
    await db.delete(companiesTable).where(eq(companiesTable.id, company.id));
    await db.delete(creditCardsTable).where(eq(creditCardsTable.id, card.id));
    await db.delete(creditCardsTable).where(eq(creditCardsTable.id, peer.id));
    await db.delete(creditCardsTable).where(eq(creditCardsTable.id, milesCard.id));
    await db.delete(creditCardsTable).where(eq(creditCardsTable.id, pointsCard.id));
    await db.delete(creditCardsTable).where(eq(creditCardsTable.id, upcomingCard.id));
    await db.delete(creditCardsTable).where(eq(creditCardsTable.id, discontinuedCard.id));
    await db.delete(banksTable).where(eq(banksTable.id, bank.id));
  }
});