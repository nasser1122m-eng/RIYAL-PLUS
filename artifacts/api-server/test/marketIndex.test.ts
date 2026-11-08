/**
 * «مؤشر ريال+»: the edition builder's criterion/unit and change rules (pure),
 * and the routes' immutability guarantees (HTTP, development database).
 *
 * Route tests pin "today" to December 2999 and use 2999 months, so they never
 * collide with real editions, and remove every row they create.
 */
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import express from "express";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { eq, inArray, like } from "drizzle-orm";
import {
  adminAuditLogsTable,
  banksTable,
  creditCardsTable,
  db,
  marketIndexEditionsTable,
  pool,
  usersTable,
} from "@workspace/db";
import type { CreditCard, MarketTile, Offer } from "@workspace/api-zod";
import router from "../src/routes";
import { errorHandler } from "../src/lib/http";
import {
  buildBaseline,
  buildMarketIndex,
  currentMonthRiyadh,
  diffBaselines,
  monthLabelAr,
  setMarketIndexClockForTests,
} from "../src/lib/market-index";

// ------------------------------------------------------------------ fixtures
const day = (n: number) => new Date(Date.UTC(2026, 9, n));
const card = (over: Partial<CreditCard> & { id: number }): CreditCard => ({
  slug: `card-${over.id}`,
  nameAr: `بطاقة ${over.id}`,
  bankId: 1,
  bank: { nameAr: "بنك الاختبار" },
  imageUrl: null,
  annualFee: 0,
  firstYearFree: false,
  minSalary: 5000,
  cashbackRate: 1,
  cashbackMaxMonthly: null,
  pointsProgram: null,
  pointsPerRiyal: null,
  pointValueSar: null,
  milesProgram: null,
  milesPerRiyal: null,
  loungeAccess: false,
  foreignTxFee: 2,
  earnRates: null,
  categories: ["cashback"],
  welcomeBonusAr: null,
  updatedAt: day(1),
  ...over,
}) as unknown as CreditCard;
const offer = (id: number, discountPercent: number | null, updatedAt = day(1)): Offer => ({
  id,
  titleAr: `عرض ${id}`,
  companyId: 1,
  company: { nameAr: "شركة الاختبار", logoUrl: null },
  discountType: "percent",
  discountPercent,
  updatedAt,
}) as unknown as Offer;

const tileOf = (content: ReturnType<typeof buildMarketIndex>["content"], key: string): MarketTile | undefined =>
  content.groups.flatMap((g) => g.tiles).find((t) => t.key === key);

// ------------------------------------------------------------------ pure rules
test("every line states its criterion and one unit; miles/points never enter cashback lines", () => {
  const { content } = buildMarketIndex({
    month: "2026-10",
    cards: [
      card({ id: 1, cashbackRate: 2, earnRates: { dining: 5 } as CreditCard["earnRates"] }),
      // A miles card that also carries a numeric cashback field must not win the cashback line.
      card({ id: 2, cashbackRate: 9, milesProgram: "أميال", milesPerRiyal: 1 }),
      card({ id: 3, cashbackRate: 3, pointsProgram: "نقاط", pointsPerRiyal: 1 }),
    ],
    activeOffers: [offer(10, 20)],
    previous: null,
  });
  for (const tile of content.groups.flatMap((g) => g.tiles)) {
    assert.ok(tile.labelAr.length > 10, `${tile.key} names its criterion`);
    assert.ok(["percent", "sar"].includes(tile.unit), `${tile.key} declares one unit`);
  }
  assert.equal(tileOf(content, "cashback_rate")?.best.value, 5);
  assert.equal(tileOf(content, "cashback_rate")?.best.item.id, 1);
  assert.equal(tileOf(content, "typical_net_value")?.unit, "sar");
  assert.equal(content.groups.some((g) => g.key === "investments"), false, "cards and offers only");
  assert.equal(content.changes, null, "the first edition has nothing to compare with");
  assert.equal(content.citationAr, "المصدر: مؤشر ريال+، أكتوبر 2026");
  assert.equal(content.summaryLinesAr.length, content.groups.flatMap((g) => g.tiles).length);
});

test("unknown values are skipped, never read as zero; ties name the most recent and count the rest", () => {
  const { content } = buildMarketIndex({
    month: "2026-10",
    cards: [
      card({ id: 1, foreignTxFee: null, annualFee: null }),
      card({ id: 2, foreignTxFee: 1.5, updatedAt: day(3) }),
      card({ id: 3, foreignTxFee: 1.5, updatedAt: day(9) }),
      card({ id: 4, foreignTxFee: 2.5 }),
    ],
    activeOffers: [offer(10, null), offer(11, 15)],
    previous: null,
  });
  const fx = tileOf(content, "foreign_fee")!;
  assert.equal(fx.best.value, 1.5, "a missing fee is not the lowest fee");
  assert.equal(fx.best.item.id, 3, "the most recently updated of the tied cards is named");
  assert.equal(fx.best.tiedCount, 1);
  assert.equal(fx.average?.sampleSize, 3, "unknown fee left out of the average");
  assert.equal(tileOf(content, "discount_percent")?.average, null, "one known discount → no average");
  assert.match(content.summaryLinesAr.find((l) => l.includes("رسوم مشتريات دولية"))!, /، وبالقيمة نفسها بطاقة أخرى\.$/);
});

test("no-fee and typical-spending lines only use cards that meet their stated criterion", () => {
  const { content } = buildMarketIndex({
    month: "2026-10",
    cards: [
      card({ id: 1, annualFee: 0, cashbackRate: 2 }),
      card({ id: 2, annualFee: 500, cashbackRate: 6 }),
      // Best on paper but needs a 40,000 salary; the typical line is for a 15,000 salary.
      card({ id: 3, annualFee: 0, cashbackRate: 8, minSalary: 40_000 }),
      // Minimum salary not published: eligibility unknown, so not ranked for the typical line.
      card({ id: 4, annualFee: 0, cashbackRate: 7, minSalary: null }),
    ],
    activeOffers: [],
    previous: null,
  });
  const noFee = tileOf(content, "no_fee_cashback_rate")!;
  assert.equal(noFee.best.item.id, 3);
  assert.equal(noFee.best.value, 8);
  const typical = tileOf(content, "typical_net_value")!;
  assert.equal(typical.best.item.id, 2, "6% on 6,000/month minus a 500 fee beats 2% with no fee");
  // Rewards minus the annual fee minus 2% foreign fees on 300/month spent abroad.
  assert.equal(typical.best.value, 6_000 * 12 * 0.06 - 500 - 300 * 12 * 0.02);
  assert.equal(typical.average, null, "no average for net values (negative ones are skipped)");
  assert.equal(content.typicalSpending.monthlySpend, 6_000);
  assert.equal(content.groups.find((g) => g.key === "offers")?.tiles.length, 0, "no offers → no offer line");
});

test("change detection: added, removed, fee changes, other changes, offers started and ended", () => {
  const before = buildBaseline(
    [card({ id: 1, annualFee: 0 }), card({ id: 2, foreignTxFee: null }), card({ id: 3 }), card({ id: 4, cashbackRate: 1 })],
    [offer(10, 10), offer(11, 20)],
  );
  const after = buildBaseline(
    [card({ id: 1, annualFee: 150 }), card({ id: 2, foreignTxFee: 2 }), card({ id: 4, cashbackRate: 3, minSalary: 8000 }), card({ id: 5 })],
    [offer(11, 25), offer(12, 5)],
  );
  const changes = diffBaselines(before, after, "2026-09");
  assert.equal(changes.previousMonthLabelAr, "سبتمبر 2026");
  assert.deepEqual(changes.cardsAdded.map((i) => i.id), [5]);
  assert.deepEqual(changes.cardsRemoved.map((i) => i.id), [3]);
  assert.deepEqual(changes.offersStarted.map((i) => i.id), [12]);
  assert.deepEqual(changes.offersEnded.map((i) => i.id), [10]);
  const fees = new Map(changes.feeChanges.map((c) => [c.item.id, c.fields]));
  assert.deepEqual(fees.get(1), [{ key: "annual_fee", labelAr: "الرسوم السنوية", unit: "sar", before: 0, after: 150 }]);
  assert.deepEqual(fees.get(2)?.map((f) => [f.key, f.before, f.after]), [["foreign_fee", null, 2]], "unpublished → published is a change, shown as «غير معلن»");
  assert.equal(fees.has(4), false);
  assert.deepEqual(changes.cardsChanged.map((c) => [c.item.id, c.fields.map((f) => f.key)]), [[4, ["top_cashback_rate", "min_salary"]]]);
  assert.equal(diffBaselines(after, after, "2026-09").feeChanges.length, 0, "no change → empty lists");
});

test("months: Riyadh time decides the month, labels use Gregorian Arabic names", () => {
  assert.equal(currentMonthRiyadh(new Date("2026-10-31T21:30:00Z")), "2026-11");
  assert.equal(currentMonthRiyadh(new Date("2026-10-31T20:30:00Z")), "2026-10");
  assert.equal(monthLabelAr("2027-01"), "يناير 2027");
  assert.throws(() => monthLabelAr("2026-13"));
});

// ------------------------------------------------------------------ routes
const suffix = `${Date.now()}-${process.pid}`;
const clerkId = `market-index-test-${suffix}`;
const adminEmail = `market-index-test-${suffix}@example.test`;
let server: Server | undefined;
let baseUrl = "";
let userId: number | undefined;
let bankId: number | undefined;
const fixtureCardIds: number[] = [];

type Json = Record<string, any>;
async function call(method: string, path: string, body?: Json): Promise<{ status: number; body: Json }> {
  const res = await fetch(`${baseUrl}/api${path}`, {
    method,
    headers: body ? { "content-type": "application/json" } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : {} };
}
async function ok(method: string, path: string, body?: Json): Promise<Json> {
  const r = await call(method, path, body);
  assert.ok(r.status >= 200 && r.status < 300, `${method} ${path} → ${r.status} ${JSON.stringify(r.body)}`);
  return r.body;
}

before(async () => {
  setMarketIndexClockForTests(() => new Date("2999-12-15T12:00:00Z"));
  process.env.ADMIN_EMAILS = adminEmail;
  const [user] = await db.insert(usersTable)
    .values({ clerkId, email: adminEmail, displayName: "اختبار المؤشر", role: "admin" })
    .returning({ id: usersTable.id });
  userId = user!.id;
  const [bank] = await db.insert(banksTable)
    .values({ slug: `market-index-bank-${suffix}`, nameAr: "بنك اختبار المؤشر", nameEn: "Index Test Bank" })
    .returning({ id: banksTable.id });
  bankId = bank!.id;

  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    (req as any).log = { error: console.error, warn: console.warn, info: () => undefined };
    (req as any).auth = Object.assign(
      () => ({ userId: clerkId, sessionId: `session-${suffix}`, tokenType: "session_token" }),
      { [Symbol.for("@clerk/express.auth")]: true },
    );
    next();
  });
  app.use("/api", router);
  app.use(errorHandler);
  server = await new Promise<Server>((resolve) => {
    const listening = app.listen(0, "127.0.0.1", () => resolve(listening));
  });
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

after(async () => {
  setMarketIndexClockForTests(null);
  await db.delete(marketIndexEditionsTable).where(like(marketIndexEditionsTable.month, "2999-%"));
  await db.delete(marketIndexEditionsTable).where(like(marketIndexEditionsTable.month, "3000-%"));
  if (fixtureCardIds.length) await db.delete(creditCardsTable).where(inArray(creditCardsTable.id, fixtureCardIds));
  if (bankId) await db.delete(banksTable).where(eq(banksTable.id, bankId));
  if (userId) {
    await db.delete(adminAuditLogsTable).where(eq(adminAuditLogsTable.userId, userId));
    await db.delete(usersTable).where(eq(usersTable.id, userId));
  }
  if (server) await new Promise<void>((resolve) => server!.close(() => resolve()));
  await pool.end();
});

test("a published edition is frozen: catalogue edits, regeneration and note edits never change it", async () => {
  const draft = await ok("POST", "/admin/market-index", { month: "2999-01" });
  assert.equal(draft.status, "draft");
  assert.equal(draft.titleAr, "مؤشر ريال+ — يناير 2999");
  assert.equal((await call("GET", "/market-index/2999-01")).status, 404, "drafts are not public");

  const noted = await ok("PATCH", `/admin/market-index/${draft.id}`, { introAr: "  ملاحظة المالك  " });
  assert.equal(noted.introAr, "ملاحظة المالك");
  const published = await ok("POST", `/admin/market-index/${draft.id}/publish`);
  assert.equal(published.status, "published");
  const frozen = await ok("GET", "/market-index/2999-01");

  // The catalogue moves on: a new card with a record cashback rate.
  const [added] = await db.insert(creditCardsTable).values({
    bankId: bankId!, slug: `market-index-new-${suffix}`, nameAr: "بطاقة المؤشر الجديدة", nameEn: "Index New Card",
    status: "active", cardType: "credit", network: "visa", minSalary: 5_000, firstYearFree: false,
    annualFee: 0, foreignTxFee: 0.25, cashbackRate: 49, categories: ["cashback"],
  }).returning({ id: creditCardsTable.id });
  fixtureCardIds.push(added!.id);

  assert.deepEqual(await ok("GET", "/market-index/2999-01"), frozen, "catalogue edits do not reach a published edition");
  assert.equal((await call("PATCH", `/admin/market-index/${draft.id}`, { introAr: "تعديل" })).status, 409);
  assert.equal((await call("POST", "/admin/market-index", { month: "2999-01" })).status, 409);
  assert.equal((await call("POST", `/admin/market-index/${draft.id}/publish`)).status, 409);
  assert.equal((await call("DELETE", `/admin/market-index/${draft.id}`)).status, 409);
  assert.deepEqual(await ok("GET", "/market-index/2999-01"), frozen);

  // The next month compares with the published one and sees the new card.
  const next = await ok("POST", "/admin/market-index", { month: "2999-02" });
  assert.equal(next.content.changes.previousMonth, "2999-01");
  assert.ok(next.content.changes.cardsAdded.some((i: Json) => i.id === added!.id));
  // Other suites may add their own fixture cards meanwhile, so only the value is pinned.
  const cashback = next.content.groups[0].tiles.find((t: Json) => t.key === "cashback_rate");
  assert.ok(cashback.best.value >= 49, "the new 49% card reaches the draft");

  // An older month cannot be published after a newer one, or «ما الذي تغيّر» would skip it.
  await ok("POST", `/admin/market-index/${next.id}/publish`);
  const late = await ok("POST", "/admin/market-index", { month: "2998-12" });
  assert.equal((await call("POST", `/admin/market-index/${late.id}/publish`)).status, 409);
  await ok("DELETE", `/admin/market-index/${late.id}`);
  await db.delete(marketIndexEditionsTable).where(eq(marketIndexEditionsTable.month, "2998-12"));

  const archive = await ok("GET", "/market-index");
  assert.equal(archive.latest.month, "2999-02");
  assert.ok(archive.editions.every((e: Json) => e.status === "published"));
});

test("a draft generated before another month was published must be regenerated", async () => {
  const draft = await ok("POST", "/admin/market-index", { month: "2999-04" });
  assert.equal(draft.content.changes.previousMonth, "2999-02");
  const between = await ok("POST", "/admin/market-index", { month: "2999-03" });
  await ok("POST", `/admin/market-index/${between.id}/publish`);
  const stale = await call("POST", `/admin/market-index/${draft.id}/publish`);
  assert.equal(stale.status, 409, "the draft compares with 2999-02, but 2999-03 is now the last published edition");
  const regenerated = await ok("POST", "/admin/market-index", { month: "2999-04" });
  assert.equal(regenerated.id, draft.id, "regenerating keeps the same draft");
  assert.equal(regenerated.content.changes.previousMonth, "2999-03");
  await ok("POST", `/admin/market-index/${draft.id}/publish`);
});

test("two months prepared against the same edition cannot both be published, even at the same moment", async () => {
  const june = await ok("POST", "/admin/market-index", { month: "2999-06" });
  const july = await ok("POST", "/admin/market-index", { month: "2999-07" });
  assert.equal(june.content.changes.previousMonth, "2999-04");
  assert.equal(july.content.changes.previousMonth, "2999-04");
  const results = await Promise.all([
    call("POST", `/admin/market-index/${june.id}/publish`),
    call("POST", `/admin/market-index/${july.id}/publish`),
  ]);
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 409], JSON.stringify(results.map((r) => r.body)));
  const published = (await ok("GET", "/market-index")).editions.map((e: Json) => e.month);
  assert.equal(published.filter((m: string) => m === "2999-06" || m === "2999-07").length, 1);
  if (results[0]!.status === 200) {
    // June went first: July must be regenerated so it compares with June.
    const regenerated = await ok("POST", "/admin/market-index", { month: "2999-07" });
    assert.equal(regenerated.content.changes.previousMonth, "2999-06");
    await ok("POST", `/admin/market-index/${july.id}/publish`);
  } else {
    // July went first: June is now older than a published month and stays unpublished.
    assert.equal((await call("POST", `/admin/market-index/${june.id}/publish`)).status, 409);
  }
});

test("a month that has not started can be neither prepared nor published, and later real months stay publishable", async () => {
  const early = await call("POST", "/admin/market-index", { month: "3000-01" });
  assert.equal(early.status, 400, "drafts for future months are refused");
  // Even a future draft that reached the table some other way is never published.
  const [source] = await db.select().from(marketIndexEditionsTable).where(eq(marketIndexEditionsTable.month, "2999-07"));
  const latestPublished = (await ok("GET", "/market-index")).latest.month;
  const [future] = await db.insert(marketIndexEditionsTable).values({
    month: "3000-01", status: "draft", baseline: source!.baseline,
    content: { ...(source!.content as Json), month: "3000-01", changes: { ...((source!.content as Json).changes ?? {}), previousMonth: latestPublished } },
  }).returning();
  assert.equal((await call("POST", `/admin/market-index/${future!.id}/publish`)).status, 409);
  assert.equal((await ok("GET", "/market-index")).latest.month, latestPublished, "the public latest edition is unchanged");
  await db.delete(marketIndexEditionsTable).where(eq(marketIndexEditionsTable.id, future!.id));
  const december = await ok("POST", "/admin/market-index", { month: "2999-12" });
  assert.equal((await ok("POST", `/admin/market-index/${december.id}/publish`)).status, "published");
});
