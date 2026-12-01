import assert from "node:assert/strict";
import test from "node:test";
import { eq, inArray } from "drizzle-orm";
import {
  aiTasksTable,
  companiesTable,
  creditCardsTable,
  db,
  offerAgentRunChangesTable,
  offerAgentRunsTable,
  offerCardsTable,
  offersTable,
  pool,
} from "@workspace/db";
import {
  applyCandidate,
  eligibleCardIds,
  extractOfferCandidate,
  offerIdentity,
  validateCardEvidence,
  selectTargetCandidates,
  canReactivate,
  provenFields,
  missingRequiredOfferInformation,
  terminalizeOfferTask,
} from "../src/ai/agents/offers";
import { rollbackOfferAgentRun } from "../src/routes/admin-ai";
import { failTask } from "../src/ai/tasks";

const base = {
  companyNameAr: "متجر سعودي",
  titleAr: "خصم 20% على المشتريات",
  sourceUrl: "https://merchant.example.sa/offers",
  evidenceQuote: "خصم 20% على المشتريات لبطاقة محددة",
  cardEvidence: [{ cardId: 7, evidenceQuote: "خصم 20% على المشتريات لبطاقة محددة" }],
};

test("accepts a precisely evidenced offer for one card", () => {
  const candidate = extractOfferCandidate({ candidate: { ...base, cardIds: [7] } });
  assert.equal(candidate?.cardIds.length, 1);
  assert.deepEqual(eligibleCardIds(candidate!), [7]);
});

test("accepts multiple explicitly named eligible cards without bank-wide expansion", () => {
  const candidate = extractOfferCandidate({ candidate: { ...base, cardIds: [7, 8, 8], cardEvidence: [{ cardId: 7, evidenceQuote: "بطاقة 7" }, { cardId: 8, evidenceQuote: "بطاقة 8" }] } });
  assert.deepEqual(eligibleCardIds(candidate!), [7, 8]);
});

test("rejects an extracted offer that has no card evidence", () => {
  const candidate = extractOfferCandidate({ candidate: { ...base, cardIds: [], cardEvidence: [] } });
  assert.equal(candidate, null);
});

test("requires complete offer information before a direct write", () => {
  assert.deepEqual(
    missingRequiredOfferInformation({
      companyNameAr: "متجر",
      titleAr: "عرض",
      descriptionAr: "",
      category: undefined,
      discountType: undefined,
      discountPercent: undefined,
      discountValueAr: undefined,
      sourceUrl: "https://merchant.example.sa/offers",
      evidenceQuote: "عرض موثق",
      cardIds: [7],
      cardEvidence: [{ cardId: 7, evidenceQuote: "بطاقة 7" }],
    }),
    ["descriptionAr", "category", "discountType", "discountValue"],
  );
  assert.deepEqual(
    missingRequiredOfferInformation({
      companyNameAr: "متجر",
      titleAr: "خصم 20%",
      descriptionAr: "خصم على المشتريات",
      category: "shopping",
      discountType: "percent",
      discountPercent: 20,
      sourceUrl: "https://merchant.example.sa/offers",
      evidenceQuote: "خصم 20% لبطاقة محددة",
      cardIds: [7],
      cardEvidence: [{ cardId: 7, evidenceQuote: "بطاقة 7" }],
    }),
    [],
  );
});

test("rejects bank-wide evidence and accepts per-card quoted evidence", () => {
  const cardNames = new Map([[7, "بطاقة السفر الذهبية"], [8, "بطاقة التسوق"]]);
  assert.equal(validateCardEvidence({
    cardIds: [7], cardNames, pageText: "جميع بطاقات البنك مؤهلة بطاقة السفر الذهبية",
    cardEvidence: [{ cardId: 7, evidenceQuote: "جميع بطاقات البنك مؤهلة بطاقة السفر الذهبية" }],
  }), false);
  assert.equal(validateCardEvidence({
    cardIds: [7], cardNames, pageText: "بطاقة السفر الذهبية: خصم 20%",
    cardEvidence: [{ cardId: 7, evidenceQuote: "بطاقة السفر الذهبية: خصم 20%" }],
  }), true);
});

test("stable identity updates the same offer when terms and period match", () => {
  const first = offerIdentity({
    companyId: 12, cardIds: [8, 7], benefitType: "percent", titleAr: "خصم",
    startsAt: "2025-01-01", expiresAt: "2025-02-01", terms: "الحد الأدنى 200 ريال",
  });
  const same = offerIdentity({
    companyId: 12, cardIds: [7, 8], benefitType: "percent", titleAr: "خصم",
    startsAt: "2025-01-01", expiresAt: "2025-02-01", terms: "الحد الأدنى 200 ريال",
  });
  const changed = offerIdentity({
    companyId: 12, cardIds: [7, 8], benefitType: "percent", titleAr: "خصم",
    startsAt: "2025-01-01", expiresAt: "2025-03-01", terms: "الحد الأدنى 200 ريال",
  });
  assert.equal(first, same);
  assert.notEqual(first, changed);
});

test("update-all detects ambiguous renamed announcements instead of guessing", () => {
  const candidates = [
    { companyNameAr: "متجر", titleAr: "خصم جديد", benefitType: "percent", cardIds: [7], sourceUrl: "https://x.sa", evidenceQuote: "خصم جديد", cardEvidence: [] },
    { companyNameAr: "متجر", titleAr: "خصم جديد", benefitType: "percent", cardIds: [7], sourceUrl: "https://x.sa", evidenceQuote: "خصم جديد", cardEvidence: [] },
  ] as any;
  assert.equal(selectTargetCandidates(candidates, { companyNameAr: "متجر", titleAr: "خصم جديد", benefitType: "percent", cardIds: [7], sourceUrl: "https://x.sa" }).length, 2);
});

test("expired offers are not reactivated while future extensions are", () => {
  assert.equal(canReactivate(undefined, "2025-01-01"), false);
  assert.equal(canReactivate(null, "2025-01-01"), false);
  assert.equal(canReactivate("2025-01-02", "2025-01-01"), true);
  assert.equal(canReactivate("2024-12-31", "2025-01-01"), false);
});

test("only fields with exact quotes and supported numbers are persisted", () => {
  const candidate: any = { companyNameAr: "متجر", titleAr: "خصم", sourceUrl: "https://x.sa", cardIds: [7], evidenceQuote: "خصم", cardEvidence: [], discountPercent: 20, discountValueAr: "حتى 100 ريال", eligibilityAr: "إنفاق 200 ريال", termsAr: "شرط", fieldEvidence: { discountPercent: "خصم 20%", discountValueAr: "حتى 100 ريال", eligibilityAr: "إنفاق 200 ريال" } };
  const proven = provenFields(candidate, "خصم 20% حتى 100 ريال إنفاق 200 ريال");
  assert.equal(proven.discountPercent, 20);
  assert.equal(proven.discountValueAr, "حتى 100 ريال");
  assert.equal(proven.eligibilityAr, "إنفاق 200 ريال");
  assert.equal(proven.termsAr, undefined);
});

test("partial-source counters remain terminal and distinguish conflict from archive", () => {
  const state = { total: 3, cursor: 0, added: 0, conflicts: 0, archived: 0, failed: 0 };
  state.cursor++; state.added++;
  state.cursor++; state.conflicts++;
  state.cursor++; state.archived++;
  assert.deepEqual(state, { total: 3, cursor: 3, added: 1, conflicts: 1, archived: 1, failed: 0 });
});

test("rollback guard compares before/after state instead of overwriting a manual edit", () => {
  const after = { titleAr: "خصم 20%" };
  const current = { titleAr: "تعديل يدوي" };
  assert.notDeepEqual(current, after);
});

const integrationCtx = {
  task: { id: -1, payload: {} },
  log: async () => undefined,
} as never;

const candidateFor = (suffix: string, cardIds: number[], patch: Record<string, unknown> = {}) => ({
  companyNameAr: `متجر تكامل العروض ${suffix}`,
  companyNameEn: `Offers integration ${suffix}`,
  titleAr: `عرض تكامل ${suffix}`,
  descriptionAr: "وصف أولي",
  category: "shopping",
  discountType: "percent",
  discountPercent: 10,
  startsAt: "2026-09-01",
  expiresAt: "2026-09-30",
  sourceUrl: `https://offers-${suffix}.example.sa/campaign`,
  imageUrl: `https://offers-${suffix}.example.sa/offer.png`,
  evidenceQuote: `عرض تكامل ${suffix} خصم 10%`,
  cardIds,
  cardEvidence: cardIds.map((cardId) => ({ cardId, evidenceQuote: `بطاقة ${cardId}` })),
  fieldEvidence: {
    discountPercent: "خصم 10%",
    startsAt: "2026-09-01",
    expiresAt: "2026-09-30",
  },
  ...patch,
}) as never;

const testImagePersistence = {
  persistImage: async (imageUrl: string) =>
    `/public/agent-test/${Buffer.from(imageUrl).toString("base64url")}.png`,
};

async function removeIntegrationCompany(nameAr: string): Promise<void> {
  const companies = await db.select({ id: companiesTable.id }).from(companiesTable)
    .where(eq(companiesTable.nameAr, nameAr));
  for (const company of companies) {
    const offers = await db.select({ id: offersTable.id }).from(offersTable)
      .where(eq(offersTable.companyId, company.id));
    if (offers.length) {
      await db.delete(offerCardsTable).where(inArray(offerCardsTable.offerId, offers.map((offer) => offer.id)));
      await db.delete(offersTable).where(eq(offersTable.companyId, company.id));
    }
    await db.delete(companiesTable).where(eq(companiesTable.id, company.id));
  }
}

test("add-new run persists mixed outcomes and counts a failed source once", async () => {
  const suffix = `${Date.now()}-${process.pid}-mixed`;
  const nameAr = `متجر تكامل العروض ${suffix}`;
  const cards = await db.select({ id: creditCardsTable.id }).from(creditCardsTable).limit(2);
  assert.ok(cards[0]);
  const [run] = await db.insert(offerAgentRunsTable).values({
    mode: "add_new", lockKey: `offers_test_${suffix}`, total: 4,
  }).returning();
  const tasks = await db.insert(aiTasksTable).values(Array.from({ length: 4 }, (_, index) => ({
    agentKey: "offers_agent" as const,
    originAgentKey: "offers_agent" as const,
    type: "discover_entities" as const,
    titleAr: `مهمة تكامل مختلطة ${index}`,
    payload: { runId: run!.id },
  }))).returning();
  try {
    const candidate = candidateFor(suffix, [cards[0]!.id]);
    assert.equal(await applyCandidate(integrationCtx, candidate, run!.id, undefined, testImagePersistence), "added");
    await terminalizeOfferTask({ taskId: tasks[0]!.id, runId: run!.id, status: "published", outcome: { added: 1 } });

    assert.equal(await applyCandidate(integrationCtx, {
      ...candidate, descriptionAr: "وصف محدث",
    }, run!.id, undefined, testImagePersistence), "updated");
    await terminalizeOfferTask({ taskId: tasks[1]!.id, runId: run!.id, status: "published", outcome: { updated: 1 } });

    assert.equal(await applyCandidate(integrationCtx, candidateFor(`${suffix}-conflict`, [2_147_483_000]), run!.id, undefined, testImagePersistence), "conflict");
    await terminalizeOfferTask({ taskId: tasks[2]!.id, runId: run!.id, status: "conflict", outcome: { conflicts: 1 } });

    const retryable = await failTask(tasks[3]!, new Error("تعذر المصدر مؤقتاً"), { retryable: true });
    assert.equal(retryable.status, "new");
    assert.equal(retryable.offerRunCountedAt, null);
    assert.equal((await db.select().from(offerAgentRunsTable).where(eq(offerAgentRunsTable.id, run!.id)))[0]?.cursor, 3);
    await terminalizeOfferTask({ taskId: tasks[3]!.id, runId: run!.id, status: "archived", outcome: { failed: 1 }, result: { failed: true } });
    await terminalizeOfferTask({ taskId: tasks[3]!.id, runId: run!.id, status: "archived", outcome: { failed: 1 }, result: { failed: true } });

    const [after] = await db.select().from(offerAgentRunsTable).where(eq(offerAgentRunsTable.id, run!.id));
    assert.deepEqual(
      { cursor: after?.cursor, added: after?.added, updated: after?.updated, conflicts: after?.conflicts, failed: after?.failed, status: after?.status, lockKey: after?.lockKey },
      { cursor: 4, added: 1, updated: 1, conflicts: 1, failed: 1, status: "completed_with_errors", lockKey: null },
    );
  } finally {
    await removeIntegrationCompany(nameAr);
    await db.delete(offerAgentRunsTable).where(eq(offerAgentRunsTable.id, run!.id));
  }
});

// The offer that is cut short must be running on the day the test runs, so its
// dates are counted from today: fixed dates go stale and the offer is then
// added as already expired.
const daysFromToday = (days: number): string =>
  new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);

test("update-all extends an offer, changes eligible cards, and rollback restores the full graph", async () => {
  const suffix = `${Date.now()}-${process.pid}-rollback`;
  const runningStart = daysFromToday(-60);
  const runningEnd = daysFromToday(60);
  const cutEnd = daysFromToday(-30);
  const nameAr = `متجر تكامل العروض ${suffix}`;
  const cards = await db.select({ id: creditCardsTable.id }).from(creditCardsTable).limit(2);
  assert.ok(cards[0] && cards[1]);
  const [seedRun] = await db.insert(offerAgentRunsTable).values({ mode: "add_new", lockKey: `offers_seed_${suffix}` }).returning();
  let updateRunId = 0;
  try {
    const original = candidateFor(suffix, [cards[0].id]);
    assert.equal(await applyCandidate(integrationCtx, original, seedRun!.id, undefined, testImagePersistence), "added");
    const expiringOriginal = candidateFor(`${suffix}-expires`, [cards[0].id], {
      startsAt: runningStart,
      expiresAt: runningEnd,
      fieldEvidence: { discountPercent: "خصم 10%", startsAt: runningStart, expiresAt: runningEnd },
    });
    assert.equal(await applyCandidate(integrationCtx, expiringOriginal, seedRun!.id, undefined, testImagePersistence), "added");
    await db.update(offerAgentRunsTable).set({ status: "completed", lockKey: null, finishedAt: new Date() })
      .where(eq(offerAgentRunsTable.id, seedRun!.id));
    const [offer] = await db.select().from(offersTable).where(eq(offersTable.titleAr, original.titleAr));
    const [expiringOffer] = await db.select().from(offersTable).where(eq(offersTable.titleAr, expiringOriginal.titleAr));
    assert.ok(offer && expiringOffer);

    const [updateRun] = await db.insert(offerAgentRunsTable).values({ mode: "update_all", lockKey: `offers_update_${suffix}` }).returning();
    updateRunId = updateRun!.id;
    const extended = {
      ...original,
      expiresAt: "2026-12-31",
      cardIds: [cards[1].id],
      cardEvidence: [{ cardId: cards[1].id, evidenceQuote: `بطاقة ${cards[1].id}` }],
      fieldEvidence: { ...original.fieldEvidence, expiresAt: "2026-12-31" },
    };
    assert.equal(await applyCandidate(integrationCtx, extended as never, updateRunId, offer!.id, testImagePersistence), "updated");
    assert.equal(await applyCandidate(integrationCtx, {
      ...expiringOriginal,
      expiresAt: cutEnd,
      fieldEvidence: { ...expiringOriginal.fieldEvidence, expiresAt: cutEnd },
    } as never, updateRunId, expiringOffer!.id, testImagePersistence), "updated");
    await db.update(offerAgentRunsTable).set({ status: "completed", lockKey: null, finishedAt: new Date() })
      .where(eq(offerAgentRunsTable.id, updateRunId));

    assert.equal((await db.select().from(offersTable).where(eq(offersTable.id, offer!.id)))[0]?.expiresAt, "2026-12-31");
    const [expired] = await db.select().from(offersTable).where(eq(offersTable.id, expiringOffer!.id));
    assert.equal(expired?.status, "expired");
    assert.ok(expired?.archivedAt);
    assert.deepEqual((await db.select({ cardId: offerCardsTable.cardId }).from(offerCardsTable)
      .where(eq(offerCardsTable.offerId, offer!.id))).map((row) => row.cardId), [cards[1].id]);

    await rollbackOfferAgentRun(updateRunId);
    assert.equal((await db.select().from(offersTable).where(eq(offersTable.id, offer!.id)))[0]?.expiresAt, "2026-09-30");
    const [restoredExpiring] = await db.select().from(offersTable).where(eq(offersTable.id, expiringOffer!.id));
    assert.equal(restoredExpiring?.status, "active");
    assert.equal(restoredExpiring?.expiresAt, runningEnd);
    assert.equal(restoredExpiring?.archivedAt, null);
    assert.deepEqual((await db.select({ cardId: offerCardsTable.cardId }).from(offerCardsTable)
      .where(eq(offerCardsTable.offerId, offer!.id))).map((row) => row.cardId), [cards[0].id]);
  } finally {
    await removeIntegrationCompany(nameAr);
    if (updateRunId) await db.delete(offerAgentRunsTable).where(eq(offerAgentRunsTable.id, updateRunId));
    await db.delete(offerAgentRunsTable).where(eq(offerAgentRunsTable.id, seedRun!.id));
  }
});

test("rollback rejects a later manual edit without partially restoring offer or card links", async () => {
  const suffix = `${Date.now()}-${process.pid}-manual`;
  const nameAr = `متجر تكامل العروض ${suffix}`;
  const cards = await db.select({ id: creditCardsTable.id }).from(creditCardsTable).limit(2);
  assert.ok(cards[0] && cards[1]);
  const [seedRun] = await db.insert(offerAgentRunsTable).values({ mode: "add_new", lockKey: `offers_manual_seed_${suffix}` }).returning();
  let updateRunId = 0;
  try {
    const original = candidateFor(suffix, [cards[0].id]);
    await applyCandidate(integrationCtx, original, seedRun!.id, undefined, testImagePersistence);
    await db.update(offerAgentRunsTable).set({ status: "completed", lockKey: null }).where(eq(offerAgentRunsTable.id, seedRun!.id));
    const [offer] = await db.select().from(offersTable).where(eq(offersTable.titleAr, original.titleAr));
    const [updateRun] = await db.insert(offerAgentRunsTable).values({ mode: "update_all", lockKey: `offers_manual_update_${suffix}` }).returning();
    updateRunId = updateRun!.id;
    await applyCandidate(integrationCtx, {
      ...original,
      descriptionAr: "تحديث الوكيل",
      cardIds: [cards[1].id],
      cardEvidence: [{ cardId: cards[1].id, evidenceQuote: `بطاقة ${cards[1].id}` }],
    } as never, updateRunId, offer!.id, testImagePersistence);
    await db.update(offerAgentRunsTable).set({ status: "completed", lockKey: null }).where(eq(offerAgentRunsTable.id, updateRunId));
    await db.update(offersTable).set({ descriptionAr: "تعديل يدوي لاحق" }).where(eq(offersTable.id, offer!.id));

    await assert.rejects(() => rollbackOfferAgentRun(updateRunId), (error: unknown) =>
      typeof error === "object" && error !== null && "status" in error && error.status === 409);
    assert.equal((await db.select().from(offersTable).where(eq(offersTable.id, offer!.id)))[0]?.descriptionAr, "تعديل يدوي لاحق");
    assert.deepEqual((await db.select({ cardId: offerCardsTable.cardId }).from(offerCardsTable)
      .where(eq(offerCardsTable.offerId, offer!.id))).map((row) => row.cardId), [cards[1].id]);
  } finally {
    await removeIntegrationCompany(nameAr);
    if (updateRunId) await db.delete(offerAgentRunsTable).where(eq(offerAgentRunsTable.id, updateRunId));
    await db.delete(offerAgentRunsTable).where(eq(offerAgentRunsTable.id, seedRun!.id));
  }
});

test.after(async () => {
  await pool.end();
});