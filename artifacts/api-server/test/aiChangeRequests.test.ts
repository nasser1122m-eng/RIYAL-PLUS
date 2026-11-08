import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { and, eq, inArray } from "drizzle-orm";
import {
  aiAgentLogsTable,
  banksTable,
  changeRequestsTable,
  db,
  fieldHistoryTable,
  pool,
} from "@workspace/db";
import {
  applyChangeRequest,
  proposeChange,
  rejectChangeRequest,
} from "../src/ai/change-requests";
import { serializeAuditLog, serializeChangeRequest } from "../src/ai/serialize";
import { loadCatalog } from "../src/lib/catalog";

const suffix = `${Date.now()}-${process.pid}`;
const bankSlug = `ai-gate-test-${suffix}`;
let bankId: number;
const requestIds: number[] = [];

before(async () => {
  const [bank] = await db
    .insert(banksTable)
    .values({
      slug: bankSlug,
      nameAr: "بنك اختبار بوابة الذكاء الاصطناعي",
      nameEn: "AI Gate Test Bank",
      brandColor: "#123456",
      isIslamic: false,
    })
    .returning({ id: banksTable.id });
  bankId = bank!.id;
});

after(async () => {
  if (requestIds.length) {
    await db
      .delete(fieldHistoryTable)
      .where(inArray(fieldHistoryTable.changeRequestId, requestIds));
    await db
      .delete(aiAgentLogsTable)
      .where(
        and(
          eq(aiAgentLogsTable.agentKey, "content_agent"),
          // Agent log payloads are the only reference to these test requests.
          inArray(
            aiAgentLogsTable.data,
            requestIds.map((id) => ({ changeRequestId: id })),
          ),
        ),
      )
      .catch(() => undefined);
    await db
      .delete(changeRequestsTable)
      .where(inArray(changeRequestsTable.id, requestIds));
  }
  if (bankId) {
    await db.delete(banksTable).where(eq(banksTable.id, bankId));
  }
  await pool.end();
});

test("AI update stays out of the public catalog until approval", async () => {
  const before = await loadCatalog();
  const original = before.bankById.get(bankId);
  assert.ok(original);

  const result = await proposeChange({
    agentKey: "content_agent",
    entityType: "bank",
    entityId: bankId,
    entityNameAr: original.nameAr,
    proposedData: { nameAr: "اسم بنك مقترح لم ينشر" },
    evidence: {
      nameAr: { quote: "اسم البنك في المصدر الرسمي", confidence: 0.94 },
    },
    sourceUrl: "https://example.com/ai-gate-test",
    sourceNameAr: "مصدر اختبار بوابة الذكاء الاصطناعي",
    sourceType: "official",
    confidence: 0.94,
    summaryAr: "اقتراح تغيير اسم البنك.",
  });
  assert.equal(result.kind, "created");
  if (result.kind !== "created") return;
  requestIds.push(result.changeRequest.id);

  assert.equal(result.changeRequest.status, "pending");
  assert.equal(result.changeRequest.sourceUrl, "https://example.com/ai-gate-test");
  assert.equal(result.changeRequest.fieldDiffs.length, 1);
  assert.equal(result.changeRequest.fieldDiffs[0]?.field, "nameAr");
  assert.equal(result.changeRequest.oldData?.nameAr, original.nameAr);

  const serialized = serializeChangeRequest(result.changeRequest);
  assert.equal(serialized.status, "pending");
  assert.equal(
    serialized.sourceNameAr,
    "مصدر اختبار بوابة الذكاء الاصطناعي",
  );

  const stillPrivate = await loadCatalog();
  assert.equal(stillPrivate.bankById.get(bankId)?.nameAr, original.nameAr);

  const rejected = await rejectChangeRequest(result.changeRequest.id, {
    userId: 707,
    note: "المصدر يحتاج مراجعة بشرية.",
  });
  assert.equal(rejected.status, "rejected");
  assert.equal(rejected.reviewedByUserId, 707);
  assert.equal(rejected.reviewNote, "المصدر يحتاج مراجعة بشرية.");

  const afterReject = await loadCatalog();
  assert.equal(afterReject.bankById.get(bankId)?.nameAr, original.nameAr);
  assert.equal(
    (
      await db
        .select()
        .from(fieldHistoryTable)
        .where(eq(fieldHistoryTable.changeRequestId, result.changeRequest.id))
    ).length,
    0,
  );
});

test("approval publishes the proposed value with reviewer and field provenance", async () => {
  const current = (await loadCatalog()).bankById.get(bankId);
  assert.ok(current);

  const result = await proposeChange({
    agentKey: "content_agent",
    entityType: "bank",
    entityId: bankId,
    entityNameAr: current.nameAr,
    proposedData: { nameAr: "اسم بنك معتمد بعد المراجعة" },
    evidence: {
      nameAr: { quote: "الاسم المعتمد في موقع البنك", confidence: 0.98 },
    },
    sourceUrl: "https://example.com/ai-gate-approved",
    sourceNameAr: "الموقع الرسمي في اختبار الاعتماد",
    sourceType: "official",
    confidence: 0.98,
    summaryAr: "اقتراح جاهز للمراجعة.",
  });
  assert.equal(result.kind, "created");
  if (result.kind !== "created") return;
  requestIds.push(result.changeRequest.id);

  const approved = await applyChangeRequest(result.changeRequest.id, {
    userId: 808,
    note: "تمت مراجعة المصدر واعتماد التغيير.",
  });
  assert.equal(approved.status, "applied");
  assert.equal(approved.reviewedByUserId, 808);
  assert.ok(approved.reviewedAt);
  assert.ok(approved.appliedAt);

  const published = await loadCatalog();
  assert.equal(published.bankById.get(bankId)?.nameAr, "اسم بنك معتمد بعد المراجعة");

  const [row] = await db
    .select()
    .from(banksTable)
    .where(eq(banksTable.id, bankId))
    .limit(1);
  assert.equal(row?.nameAr, "اسم بنك معتمد بعد المراجعة");

  const [history] = await db
    .select()
    .from(fieldHistoryTable)
    .where(eq(fieldHistoryTable.changeRequestId, result.changeRequest.id))
    .limit(1);
  assert.ok(history);
  assert.equal(history?.field, "nameAr");
  assert.equal(history?.changedByUserId, 808);
  assert.equal(history?.sourceUrl, "https://example.com/ai-gate-approved");
  assert.equal(history?.sourceNameAr, "الموقع الرسمي في اختبار الاعتماد");

  const race = await proposeChange({
    agentKey: "content_agent",
    entityType: "bank",
    entityId: bankId,
    entityNameAr: "اسم بنك معتمد بعد المراجعة",
    proposedData: { nameAr: "اسم من سباق المراجعة" },
    evidence: {
      nameAr: { quote: "الاسم في المصدر الرسمي", confidence: 0.97 },
    },
    sourceUrl: "https://example.com/ai-gate-race",
    sourceNameAr: "مصدر اختبار التزامن",
    sourceType: "official",
    confidence: 0.97,
    summaryAr: "اقتراح لاختبار تعارض قرارَي المراجعة.",
  });
  assert.equal(race.kind, "created");
  if (race.kind !== "created") return;
  requestIds.push(race.changeRequest.id);

  const outcomes = await Promise.allSettled([
    applyChangeRequest(race.changeRequest.id, { userId: 909 }),
    rejectChangeRequest(race.changeRequest.id, { userId: 910 }),
  ]);
  assert.equal(outcomes.filter((item) => item.status === "fulfilled").length, 1);
  assert.equal(outcomes.filter((item) => item.status === "rejected").length, 1);

  const [raceRow] = await db
    .select()
    .from(changeRequestsTable)
    .where(eq(changeRequestsTable.id, race.changeRequest.id))
    .limit(1);
  assert.ok(raceRow);
  const [raceBank] = await db
    .select()
    .from(banksTable)
    .where(eq(banksTable.id, bankId))
    .limit(1);
  assert.ok(raceBank);
  if (raceRow?.status === "applied") {
    assert.equal(raceBank?.nameAr, "اسم من سباق المراجعة");
  } else {
    assert.equal(raceRow?.status, "rejected");
    assert.equal(raceBank?.nameAr, "اسم بنك معتمد بعد المراجعة");
  }
});

test("admin audit serialization keeps investment product links", () => {
  const serialized = serializeAuditLog({
    id: 1,
    userId: 808,
    userEmail: "reviewer@example.test",
    action: "change_request.approve",
    messageAr: "اعتماد تغيير منتج استثماري",
    entityType: "product",
    entityId: 42,
    data: { changeRequestId: 99 },
    createdAt: new Date("2026-09-16T10:00:00.000Z"),
  });

  assert.equal(serialized.entityType, "product");
  assert.equal(serialized.entityId, 42);
});
