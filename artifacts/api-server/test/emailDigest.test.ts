import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { eq, inArray, like } from "drizzle-orm";
import {
  banksTable,
  companiesTable,
  creditCardsTable,
  db,
  emailDigestDeliveriesTable,
  emailDigestRunsTable,
  emailDigestSubscriptionsTable,
  favoritesTable,
  offerCardsTable,
  offersTable,
  userCardsTable,
  usersTable,
} from "@workspace/db";
import router from "../src/routes";
import { errorHandler } from "../src/lib/http";
import {
  buildDigest,
  digestSubject,
  dueAtForWeek,
  renderDigestEmail,
  weekKeyRiyadh,
  type DigestInput,
} from "../src/lib/email-digest";
import { setEmailTransportForTests, EmailSendError, type EmailMessage } from "../src/lib/email-sender";
import { runWeeklyDigest } from "../src/lib/email-digest-runner";

const DAY = 86_400_000;

// ------------------------------------------------------------------ pure builder

const now = new Date("2026-10-22T13:00:00Z");
const card = (id: number, over: Record<string, unknown> = {}) => ({
  id, slug: `card-${id}`, nameAr: `بطاقة ${id}`, bank: { nameAr: "بنك" }, bankId: 1,
  annualFee: 0, foreignTxFee: 2, minSalary: 5000, cashbackRate: 1, earnRates: null,
  milesProgram: null, pointsProgram: null, pointsPerRiyal: null, pointValueSar: null,
  ...over,
}) as any;
// Days left are counted from the digest clock, so fixtures set the end date relative to `now`.
const offer = (id: number, { daysLeft = 30, ...over }: Record<string, any> = {}) => ({
  id, titleAr: `عرض ${id}`, company: { nameAr: "متجر" }, discountValueAr: "خصم 10%",
  discountType: "percent", discountPercent: 10, status: "active", daysLeft: null,
  startsAt: null, expiresAt: new Date(now.getTime() + daysLeft * DAY), createdAt: new Date(now.getTime() - DAY),
  ...over,
}) as any;
const input = (over: Partial<DigestInput> = {}): DigestInput => ({
  now, since: new Date(now.getTime() - 7 * DAY), cards: [card(1)], offersOnMyCards: [], savedOffers: [], previousFacts: null, ...over,
});

describe("weekly digest builder", () => {
  it("uses the Riyadh ISO week and Thursday 16:00 Riyadh as the send time", () => {
    assert.equal(weekKeyRiyadh(now), "2026-W43");
    assert.equal(weekKeyRiyadh(new Date("2025-12-31T22:00:00Z")), "2026-W01", "already 1 Jan in Riyadh");
    assert.equal(dueAtForWeek(now).toISOString(), "2026-10-22T13:00:00.000Z");
    assert.equal(dueAtForWeek(new Date("2026-10-25T09:00:00Z")).toISOString(), "2026-10-22T13:00:00.000Z", "Sunday belongs to the same ISO week");
  });

  it("lists only offers that became available since the last email", () => {
    const d = buildDigest(input({
      offersOnMyCards: [
        { offer: offer(1), cardNamesAr: ["بطاقة 1"] },
        { offer: offer(2, { createdAt: new Date(now.getTime() - 10 * DAY) }), cardNamesAr: ["بطاقة 1"] },
        { offer: offer(3, { createdAt: new Date(now.getTime() - 10 * DAY), startsAt: new Date(now.getTime() - 2 * DAY) }), cardNamesAr: [] },
        { offer: offer(4, { startsAt: new Date(now.getTime() + 2 * DAY) }), cardNamesAr: [] },
        { offer: offer(5, { status: "expired" }), cardNamesAr: [] },
      ],
    }));
    assert.deepEqual(d.newOffers.map((o) => o.id).sort(), [1, 3], "old, not-yet-started and expired offers are left out");
    assert.equal(d.itemCount, 2);
  });

  it("caps the new-offer list and counts the rest", () => {
    const many = Array.from({ length: 11 }, (_, i) => ({ offer: offer(100 + i), cardNamesAr: [] }));
    const d = buildDigest(input({ offersOnMyCards: many }));
    assert.equal(d.newOffers.length, 8);
    assert.equal(d.moreNewOffers, 3);
    assert.equal(d.itemCount, 11);
  });

  it("shows saved offers ending within 7 days once, not also as new", () => {
    const ending = offer(7, { daysLeft: 3 });
    const d = buildDigest(input({
      offersOnMyCards: [{ offer: ending, cardNamesAr: ["بطاقة 1"] }],
      savedOffers: [ending, offer(8, { daysLeft: 12 }), offer(9, { daysLeft: -1 })],
    }));
    assert.deepEqual(d.endingSoon.map((o) => o.id), [7]);
    assert.deepEqual(d.newOffers, []);
  });

  it("reports card changes only against a previous snapshot", () => {
    const first = buildDigest(input({ cards: [card(1, { annualFee: 300 })] }));
    assert.deepEqual(first.cardChanges, [], "the first email has nothing to compare with");
    const second = buildDigest(input({ cards: [card(1, { annualFee: 0 }), card(2)], previousFacts: first.cardFacts }));
    assert.equal(second.cardChanges.length, 1, "a newly saved card is not a change");
    assert.deepEqual(second.cardChanges[0]!.fields.map((f) => [f.key, f.before, f.after]), [["annualFee", 300, 0]]);
    const older = buildDigest(input({ cards: [card(1, { minSalary: 9000 })], previousFacts: { "1": { annualFee: 0, foreignTxFee: 2, topCashbackRate: 1 } as any } }));
    assert.deepEqual(older.cardChanges, [], "facts missing from an older snapshot are unknown, not changed");
  });

  it("is empty when nothing happened, so no email is sent", () => {
    const d = buildDigest(input({ previousFacts: buildDigest(input()).cardFacts }));
    assert.equal(d.itemCount, 0);
  });

  it("renders an RTL email with tracked links, escaped text and an honest subject", () => {
    const d = buildDigest(input({
      offersOnMyCards: [{ offer: offer(1, { titleAr: "خصم <b>كبير</b>" }), cardNamesAr: ["بطاقة 1"] }],
      savedOffers: [offer(2, { daysLeft: 0 })],
    }));
    const email = renderDigestEmail({ digest: d, displayName: "سارة", siteUrl: "https://example.sa", unsubscribeUrl: "https://example.sa/email/unsubscribe?token=abc", weekKey: "2026-W43" });
    assert.equal(email.subject, "عروضك هذا الأسبوع: عرض جديد على بطاقاتك، وعرض محفوظ ينتهي خلال 7 أيام");
    assert.doesNotMatch(email.subject, /سارع|الآن|لا تفوّت|آخر فرصة|!/);
    assert.match(email.html, /<html lang="ar" dir="rtl">/);
    assert.match(email.html, /خصم &lt;b&gt;كبير&lt;\/b&gt;/);
    assert.match(email.html, /https:\/\/example\.sa\/offers\/1\?utm_source=weekly_email&amp;utm_medium=email&amp;utm_campaign=weekly_digest_2026-W43&amp;utm_content=new_offer/);
    assert.match(email.html, /email\/unsubscribe\?token=abc/);
    assert.match(email.text, /إلغاء الاشتراك: https:\/\/example\.sa\/email\/unsubscribe\?token=abc/);
    assert.equal(digestSubject({ ...d, newOffers: [], moreNewOffers: 0, endingSoon: [], cardChanges: Array(3).fill(d.cardChanges[0]) }), "عروضك هذا الأسبوع: 3 تغييرات في بطاقاتك");
  });
});

// ------------------------------------------------------------------ routes and runner

const suffix = `${Date.now()}-${process.pid}`;
const ids: Record<string, number> = {};
let actingClerkId = "";
let server: Server | undefined;
let baseUrl = "";
const sent: EmailMessage[] = [];
let failNext = 0;

type Json = Record<string, any>;
async function call(method: string, path: string, body?: Json, as = actingClerkId) {
  actingClerkId = as;
  const res = await fetch(`${baseUrl}/api${path}`, {
    method,
    headers: body ? { "content-type": "application/json" } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  return { status: res.status, body: (text ? JSON.parse(text) : {}) as Json };
}
const clerk = (name: string) => `email-digest-${name}-${suffix}`;
const userIds = () => ["alice", "bob", "carol", "dave", "admin"].map((n) => ids[n]!);

before(async () => {
  process.env.ADMIN_EMAILS = `${clerk("admin")}@example.test`;
  process.env.PUBLIC_SITE_URL = "https://riyal.example";
  for (const name of ["alice", "bob", "carol", "dave", "admin"]) {
    const [u] = await db.insert(usersTable).values({
      clerkId: clerk(name), email: `${clerk(name)}@example.test`, displayName: name, role: name === "admin" ? "admin" : "user",
    }).returning({ id: usersTable.id });
    ids[name] = u!.id;
  }
  const [bank] = await db.insert(banksTable).values({ slug: `email-digest-bank-${suffix}`, nameAr: "بنك الملخص", nameEn: "Digest Bank" }).returning();
  ids.bank = bank!.id;
  const [c1] = await db.insert(creditCardsTable).values({
    bankId: bank!.id, slug: `email-digest-card-${suffix}`, nameAr: "بطاقة الملخص", nameEn: "Digest Card",
    status: "active", cardType: "credit", network: "visa", minSalary: 5_000, firstYearFree: false,
    annualFee: 0, foreignTxFee: 2, cashbackRate: 1, categories: ["cashback"],
  }).returning();
  const [c2] = await db.insert(creditCardsTable).values({
    bankId: bank!.id, slug: `email-digest-quiet-${suffix}`, nameAr: "بطاقة بلا عروض", nameEn: "Quiet Card",
    status: "active", cardType: "credit", network: "visa", minSalary: 5_000, firstYearFree: false,
    annualFee: 0, foreignTxFee: 2, cashbackRate: 1, categories: ["cashback"],
  }).returning();
  ids.card = c1!.id;
  ids.quietCard = c2!.id;
  const [company] = await db.insert(companiesTable).values({
    slug: `email-digest-co-${suffix}`, nameAr: "متجر الملخص", nameEn: "Digest Shop", category: "dining",
  }).returning();
  ids.company = company!.id;
  const [o] = await db.insert(offersTable).values({
    companyId: company!.id, titleAr: "عرض الملخص الجديد", descriptionAr: "اختبار", category: "dining",
    discountType: "percent", discountPercent: 15, discountValueAr: "خصم 15%", status: "active",
    // Dated inside the test's own 2999 calendar, so real or concurrently created offers are never «new» there.
    createdAt: new Date("2999-01-06T12:00:00Z"), expiresAt: new Date("2999-03-01T00:00:00Z"),
  }).returning();
  ids.offer = o!.id;
  await db.insert(offerCardsTable).values({ offerId: o!.id, cardId: c1!.id });
  // Alice and Carol hold the card with a new offer; Bob only a card with nothing new; Dave never opts in.
  await db.insert(userCardsTable).values([
    { userId: ids.alice!, cardId: c1!.id },
    { userId: ids.bob!, cardId: c2!.id },
    { userId: ids.carol!, cardId: c1!.id },
    { userId: ids.dave!, cardId: c1!.id },
  ]);

  setEmailTransportForTests(async () => ({
    name: "test",
    async send(message) {
      if (failNext > 0) {
        failNext--;
        throw new EmailSendError("resend 503: unavailable", true);
      }
      sent.push(message);
      return { id: `test-${sent.length}` };
    },
  }));

  const app = express();
  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));
  app.use((req, _res, next) => {
    (req as any).log = { error: console.error, warn: console.warn, info: () => undefined };
    const id = actingClerkId;
    (req as any).auth = Object.assign(
      () => (id ? { userId: id, sessionId: `session-${id}`, tokenType: "session_token" } : { userId: null, sessionId: null, tokenType: "session_token" }),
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
  setEmailTransportForTests(null);
  await db.delete(emailDigestRunsTable).where(like(emailDigestRunsTable.weekKey, "2999-%"));
  await db.delete(favoritesTable).where(inArray(favoritesTable.userId, userIds()));
  await db.delete(usersTable).where(inArray(usersTable.id, userIds()));
  if (ids.offer) await db.delete(offersTable).where(eq(offersTable.id, ids.offer));
  if (ids.company) await db.delete(companiesTable).where(eq(companiesTable.id, ids.company));
  if (ids.card) await db.delete(creditCardsTable).where(inArray(creditCardsTable.id, [ids.card, ids.quietCard!]));
  if (ids.bank) await db.delete(banksTable).where(eq(banksTable.id, ids.bank));
  await new Promise<void>((resolve) => (server ? server.close(() => resolve()) : resolve()));
});

const runAt = (iso: string) => runWeeklyDigest({ trigger: "manual", now: new Date(iso), pacingMs: 0, retryDelaysMs: [], userIds: userIds() });
const sub = async (name: string) =>
  (await db.select().from(emailDigestSubscriptionsTable).where(eq(emailDigestSubscriptionsTable.userId, ids[name]!)))[0];

describe("weekly email consent, sending and unsubscribe", () => {
  it("is off by default and turns on only by explicit consent", async () => {
    const before = await call("GET", "/me/email-digest", undefined, clerk("alice"));
    assert.equal(before.status, 200);
    assert.equal(before.body.enabled, false);
    assert.equal(before.body.inviteShown, false);

    const invite = await call("POST", "/me/email-digest/invite-shown", undefined, clerk("alice"));
    assert.equal(invite.body.inviteShown, true);
    assert.equal(invite.body.enabled, false, "seeing the invitation is not consent");

    for (const name of ["alice", "bob", "carol"]) {
      const on = await call("PUT", "/me/email-digest", { enabled: true }, clerk(name));
      assert.equal(on.status, 200);
      assert.equal(on.body.enabled, true);
      assert.ok(on.body.optedInAt);
    }
    assert.equal((await call("GET", "/me/email-digest", undefined, "")).status, 401);
  });

  it("unsubscribes with one click, without signing in, immediately", async () => {
    const carol = await sub("carol");
    assert.equal((await call("POST", "/email/unsubscribe", { token: "not-a-real-token-123" }, "")).status, 404);
    // RFC 8058 one-click: token in the URL, form body from the mail client.
    const res = await fetch(`${baseUrl}/api/email/unsubscribe?token=${encodeURIComponent(carol!.unsubscribeToken)}`, {
      method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: "List-Unsubscribe=One-Click",
    });
    assert.equal(res.status, 200);
    assert.equal((await sub("carol"))!.status, "off");
    assert.equal((await call("GET", "/me/email-digest", undefined, clerk("carol"))).body.enabled, false);
    assert.equal((await call("POST", "/email/unsubscribe", { token: carol!.unsubscribeToken }, "")).status, 200, "repeating is harmless");
  });

  it("records no_provider and sends nothing when no email service is connected", async () => {
    setEmailTransportForTests(async () => null);
    const outcome = await runAt("2999-01-07T14:00:00Z");
    assert.equal(outcome.kind, "finished");
    assert.equal(outcome.kind === "finished" && outcome.run.status, "no_provider");
    assert.equal(sent.length, 0);
    assert.equal((await sub("alice"))!.coveredUntil, null, "nothing is marked as covered");
  });

  it("emails only opted-in users with something new, once per week", async () => {
    setEmailTransportForTests(async () => ({
      name: "test",
      async send(message) {
        if (failNext > 0) {
          failNext--;
          throw new EmailSendError("resend 503: unavailable", true);
        }
        sent.push(message);
        return { id: `test-${sent.length}` };
      },
    }));
    // The same week resumes after the provider is connected.
    const outcome = await runAt("2999-01-07T15:00:00Z");
    assert.equal(outcome.kind, "finished");
    const run = outcome.kind === "finished" ? outcome.run : null;
    assert.equal(run?.status, "done");
    assert.equal(run?.sent, 1);
    assert.equal(run?.skippedEmpty, 1, "Bob had nothing new");
    assert.deepEqual(sent.map((m) => m.to), [`${clerk("alice")}@example.test`], "opted-out and never-opted-in users get nothing");
    const mail = sent[0]!;
    assert.match(mail.subject, /^عروضك هذا الأسبوع: /);
    assert.match(mail.html, /عرض الملخص الجديد/);
    assert.match(mail.html, /utm_source=weekly_email/);
    assert.match(mail.headers!["List-Unsubscribe"]!, /^<https:\/\/riyal\.example\/api\/email\/unsubscribe\?token=/);
    assert.equal(mail.headers!["List-Unsubscribe-Post"], "List-Unsubscribe=One-Click");
    assert.ok((await sub("alice"))!.lastSentAt);
    assert.ok((await sub("bob"))!.coveredUntil, "an empty week still advances the covered period");

    const again = await runAt("2999-01-08T10:00:00Z");
    assert.equal(again.kind, "already_done");
    assert.equal(sent.length, 1);
  });

  it("does not resend old offers and retries failed sends without double-sending", async () => {
    // Next week: Alice's offer is no longer new and nothing changed, so she is skipped.
    const quiet = await runAt("2999-01-14T15:00:00Z");
    assert.equal(quiet.kind === "finished" && quiet.run.sent, 0);
    assert.equal(sent.length, 1);

    await db.insert(favoritesTable).values({ userId: ids.alice!, entityType: "offer", entityId: ids.offer! });
    await db.update(offersTable).set({ expiresAt: new Date("2999-01-24T00:00:00Z") }).where(eq(offersTable.id, ids.offer!));
    const coveredBefore = (await sub("alice"))!.coveredUntil;
    failNext = 1;
    const failed = await runAt("2999-01-21T15:00:00Z");
    assert.equal(failed.kind === "finished" && failed.run.status, "partial");
    assert.equal(failed.kind === "finished" && failed.run.failed, 1);
    assert.deepEqual((await sub("alice"))!.coveredUntil, coveredBefore, "a failed send does not advance the covered period");
    const [delivery] = await db.select().from(emailDigestDeliveriesTable)
      .where(eq(emailDigestDeliveriesTable.runId, failed.kind === "finished" ? failed.run.id : -1));
    assert.ok(delivery);

    const retried = await runAt("2999-01-21T17:00:00Z");
    assert.equal(retried.kind === "finished" && retried.run.status, "done");
    assert.equal(sent.length, 2);
    assert.match(sent[1]!.subject, /عرض محفوظ ينتهي خلال 7 أيام/);
    assert.equal((await runAt("2999-01-21T18:00:00Z")).kind, "already_done");
  });

  it("never emails someone who unsubscribed, even with new items", async () => {
    await call("PUT", "/me/email-digest", { enabled: false }, clerk("alice"));
    const outcome = await runAt("2999-01-28T15:00:00Z");
    assert.equal(outcome.kind === "finished" && outcome.run.candidates, 1, "only Bob remains opted in");
    assert.equal(sent.filter((m) => m.to.startsWith(clerk("alice"))).length, 2);
  });

  it("shows the admin the opted-in count and recent runs, and blocks a second send", async () => {
    const status = await call("GET", "/admin/email-digest", undefined, clerk("admin"));
    assert.equal(status.status, 200);
    assert.ok(status.body.optedIn >= 1);
    assert.equal(status.body.providerConnected, true);
    assert.ok(Array.isArray(status.body.runs));
    assert.equal((await call("GET", "/admin/email-digest", undefined, clerk("bob"))).status, 403);
    const preview = await call("GET", "/admin/email-digest/preview", undefined, clerk("admin"));
    assert.equal(preview.status, 200);
    assert.match(preview.body.html, /dir="rtl"/);
  });
});
