import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { and, eq, inArray } from "drizzle-orm";
import {
  banksTable,
  creditCardsTable,
  db,
  insurancePlansTable,
  investmentPlatformsTable,
  loanProductsTable,
  loyaltyClaimsTable,
  loyaltyLedgerTable,
  loyaltyProductOverridesTable,
  loyaltyRedemptionsTable,
  loyaltyRewardsTable,
  loyaltySettingsTable,
  usersTable,
} from "@workspace/db";
import {
  DEFAULT_LOYALTY_RULES,
  capFor,
  levelFor,
  loanPointsForAmount,
  pointsFor,
} from "@workspace/loyalty-rules";
import router from "../src/routes";
import { errorHandler } from "../src/lib/http";
import {
  cleanupOldProofs,
  invalidateCardPoints,
  listLoyaltyProducts,
  loadSettings,
  setProofStoreForTests,
  sniffProofType,
  type ProofStore,
} from "../src/lib/loyalty";

const R = DEFAULT_LOYALTY_RULES;

// ------------------------------------------------------------------ pure engine

describe("points engine", () => {
  it("scales cards from yearly value with a floor and a cap", () => {
    assert.deepEqual(pointsFor({ type: "card", yearlyValue: 600 }, R), { points: 1200, basis: "calculated", cap: 3000 });
    assert.equal(pointsFor({ type: "card", yearlyValue: 50 }, R).points, R.card.floor, "below the floor");
    assert.equal(pointsFor({ type: "card", yearlyValue: 9_999 }, R).points, R.card.cap, "above the cap");
    assert.equal(pointsFor({ type: "card", yearlyValue: 333 }, R).points, 670, "rounded to the nearest 10");
    for (const v of [null, -400, 0, Number.NaN]) {
      const p = pointsFor({ type: "card", yearlyValue: v }, R);
      assert.equal(p.points, R.card.floor);
      assert.equal(p.basis, "minimum", "unknown or negative value never leaves a blank");
    }
  });

  it("puts loans in tiers by financed amount and caps them", () => {
    assert.equal(loanPointsForAmount(30_000, R), 3000);
    assert.equal(loanPointsForAmount(50_000, R), 3000, "tier limits are inclusive");
    assert.equal(loanPointsForAmount(100_000, R), 6000);
    assert.equal(loanPointsForAmount(900_000, R), 15_000);
    assert.equal(pointsFor({ type: "loan", amount: null }, R).points, 3000, "unknown amount = the lowest tier");
    const capped = { ...R, loan: { ...R.loan, cap: 1500 } };
    assert.equal(pointsFor({ type: "loan", amount: 900_000 }, capped).points, 1500);
    assert.equal(capFor("loan", capped), 1500);
  });

  it("scales insurance by premium with floor and cap", () => {
    assert.equal(pointsFor({ type: "insurance", premium: 3_000 }, R).points, 3000);
    assert.equal(pointsFor({ type: "insurance", premium: 500 }, R).points, R.insurance.floor);
    assert.equal(pointsFor({ type: "insurance", premium: 90_000 }, R).points, R.insurance.cap);
    assert.equal(pointsFor({ type: "insurance", premium: null }, R).basis, "minimum");
  });

  it("gives platforms a flat amount and honours per-product overrides", () => {
    assert.deepEqual(pointsFor({ type: "platform" }, R), { points: 500, basis: "flat", cap: 500 });
    assert.deepEqual(pointsFor({ type: "loan", amount: 900_000, override: 4200 }, R), { points: 4200, basis: "override", cap: 4200 });
    assert.equal(pointsFor({ type: "card", yearlyValue: null, override: 0 }, R).points, 0, "an override of zero is respected");
  });

  it("derives levels from lifetime points", () => {
    assert.equal(levelFor(0).level.key, "bronze");
    assert.equal(levelFor(4999).level.key, "bronze");
    assert.equal(levelFor(5000).level.key, "silver");
    assert.equal(levelFor(12_500).progress, 0.5);
    assert.equal(levelFor(60_000).level.key, "platinum");
    assert.equal(levelFor(99_000).next, null);
  });

  it("recognises proof files by their bytes", () => {
    assert.equal(sniffProofType(PNG), "image/png");
    assert.equal(sniffProofType(Buffer.from("%PDF-1.7\n...")), "application/pdf");
    assert.equal(sniffProofType(Buffer.from([0xff, 0xd8, 0xff, 0xe0])), "image/jpeg");
    assert.equal(sniffProofType(Buffer.from("<html><script>")), null);
  });
});

// ------------------------------------------------------------------ routes

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]);
const suffix = `${Date.now()}-${process.pid}`;
const ids: Record<string, number> = {};
let actingClerkId = "";
let server: Server | undefined;
let baseUrl = "";
const files = new Map<string, Buffer>();
const removed: string[] = [];
let savedSettings: Awaited<ReturnType<typeof loadSettings>> | null = null;

const memoryStore: ProofStore = {
  async signUpload(userId, ext) {
    const objectPath = `/objects/loyalty-proofs/u${userId}/${files.size}-${Math.random().toString(36).slice(2)}.${ext}`;
    return { uploadURL: `memory://${objectPath}`, objectPath };
  },
  async read(path) { return files.get(path) ?? null; },
  async remove(path) { files.delete(path); removed.push(path); },
};

type Json = Record<string, any>;
async function call(method: string, path: string, body?: Json, as = actingClerkId) {
  actingClerkId = as;
  const res = await fetch(`${baseUrl}/api${path}`, {
    method,
    headers: body ? { "content-type": "application/json" } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
  const type = res.headers.get("content-type") ?? "";
  const text = type.includes("json") ? await res.text() : "";
  return { status: res.status, body: (text ? JSON.parse(text) : {}) as Json, type, res };
}
const clerk = (name: string) => `loyalty-${name}-${suffix}`;
const userIds = () => ["alice", "bob", "admin", "helper"].map((n) => ids[n]!);

/** Upload a proof the way the browser does: ask for a URL, then "PUT" the bytes. */
async function upload(as: string, data: Buffer, contentType = "image/png") {
  const res = await call("POST", "/me/points/proof-upload-url", { contentType, size: data.length }, clerk(as));
  assert.equal(res.status, 200);
  files.set(res.body.objectPath, data);
  return res.body.objectPath as string;
}
const issue = (as: string, productType: string, productId: number) =>
  call("POST", "/me/points/codes", { productType, productId, source: "card_page" }, clerk(as));

before(async () => {
  process.env.ADMIN_EMAILS = `${clerk("admin")}@example.test`;
  savedSettings = await loadSettings();
  await db.update(loyaltySettingsTable).set({ enabled: true, rules: DEFAULT_LOYALTY_RULES }).where(eq(loyaltySettingsTable.id, 1));
  invalidateCardPoints();
  setProofStoreForTests(memoryStore);
  // "helper" is a delegated admin: admin role, but not a configured owner.
  for (const name of ["alice", "bob", "admin", "helper"]) {
    const [u] = await db.insert(usersTable).values({
      clerkId: clerk(name), email: `${clerk(name)}@example.test`, displayName: name, role: name === "admin" || name === "helper" ? "admin" : "user",
    }).returning({ id: usersTable.id });
    ids[name] = u!.id;
  }
  const [bank] = await db.insert(banksTable).values({ slug: `loyalty-bank-${suffix}`, nameAr: "بنك النقاط", nameEn: "Points Bank" }).returning();
  ids.bank = bank!.id;
  const [card] = await db.insert(creditCardsTable).values({
    bankId: bank!.id, slug: `loyalty-card-${suffix}`, nameAr: "بطاقة النقاط", nameEn: "Points Card",
    status: "active", cardType: "credit", network: "visa", minSalary: 5_000, firstYearFree: false,
    annualFee: 0, foreignTxFee: 2, cashbackRate: 1, categories: ["cashback"],
  }).returning();
  ids.card = card!.id;
  const [loan] = await db.insert(loanProductsTable).values({ slug: `loyalty-loan-${suffix}`, type: "personal", nameAr: "تمويل النقاط", providerNameAr: "بنك النقاط" }).returning();
  ids.loan = loan!.id;
  const [plan] = await db.insert(insurancePlansTable).values({ slug: `loyalty-ins-${suffix}`, type: "medical", nameAr: "تأمين النقاط", providerNameAr: "شركة التأمين" }).returning();
  ids.plan = plan!.id;
  const [platform] = await db.insert(investmentPlatformsTable).values({ slug: `loyalty-pf-${suffix}`, nameAr: "منصة النقاط", nameEn: "Points Platform" }).returning();
  ids.platform = platform!.id;

  const app = express();
  app.use(express.json());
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
  // Under a full parallel validation run the event loop can stall for seconds; a short keep-alive
  // window then closes reused sockets mid-request (ECONNRESET). Keep idle sockets open for the test.
  server.keepAliveTimeout = 120_000;
  server.headersTimeout = 121_000;
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

after(async () => {
  setProofStoreForTests(null);
  const users = userIds().filter(Boolean);
  if (users.length) {
    await db.delete(loyaltyLedgerTable).where(inArray(loyaltyLedgerTable.userId, users));
    await db.delete(loyaltyRedemptionsTable).where(inArray(loyaltyRedemptionsTable.userId, users));
    await db.delete(loyaltyClaimsTable).where(inArray(loyaltyClaimsTable.userId, users));
    await db.delete(usersTable).where(inArray(usersTable.id, users));
  }
  const rewardIds = [ids.reward, ids.bigReward, ids.offer].filter((x): x is number => !!x);
  if (rewardIds.length) await db.delete(loyaltyRewardsTable).where(inArray(loyaltyRewardsTable.id, rewardIds));
  if (ids.card) {
    await db.delete(loyaltyProductOverridesTable).where(and(eq(loyaltyProductOverridesTable.productType, "card"), eq(loyaltyProductOverridesTable.productId, ids.card)));
  }
  if (ids.card) await db.delete(creditCardsTable).where(eq(creditCardsTable.id, ids.card));
  if (ids.loan) await db.delete(loanProductsTable).where(eq(loanProductsTable.id, ids.loan));
  if (ids.plan) await db.delete(insurancePlansTable).where(eq(insurancePlansTable.id, ids.plan));
  if (ids.platform) await db.delete(investmentPlatformsTable).where(eq(investmentPlatformsTable.id, ids.platform));
  if (ids.bank) await db.delete(banksTable).where(eq(banksTable.id, ids.bank));
  if (savedSettings) {
    await db.update(loyaltySettingsTable).set({ enabled: savedSettings.enabled, rules: savedSettings.rules, termsAr: savedSettings.termsAr })
      .where(eq(loyaltySettingsTable.id, 1));
  }
  await new Promise<void>((resolve) => (server ? server.close(() => resolve()) : resolve()));
});

const points = async (as: string) => (await call("GET", "/me/points", undefined, clerk(as))).body;

describe("«نجوم ريال+» routes", () => {
  it("gives every public product a points number", async () => {
    const products = await listLoyaltyProducts();
    for (const type of ["card", "loan", "insurance", "platform"]) {
      assert.ok(products.some((p) => p.type === type), `at least one public ${type}`);
    }
    const res = await call("GET", "/admin/points/products", undefined, clerk("admin"));
    assert.equal(res.status, 200);
    const byKey = new Map(res.body.map((p: Json) => [`${p.productType}:${p.productId}`, p]));
    for (const p of products) {
      const row = byKey.get(`${p.type}:${p.id}`) as Json | undefined;
      assert.ok(row, `${p.type} ${p.nameAr} is listed`);
      assert.ok(Number.isInteger(row!.points) && row!.points > 0, `${p.type} ${p.nameAr} has a points number`);
    }
    const program = await call("GET", "/loyalty/program", undefined, "");
    assert.equal(program.body.enabled, true);
    const cardIds = new Set(program.body.cards.map((c: Json) => c.productId));
    for (const p of products.filter((x) => x.type === "card")) assert.ok(cardIds.has(p.id), `card ${p.nameAr} has points on the public site`);
  });

  it("issues one open code per product to signed-in members only", async () => {
    assert.equal((await call("POST", "/me/points/codes", { productType: "card", productId: ids.card, source: "card_page" }, "")).status, 401);
    const first = await issue("alice", "card", ids.card!);
    assert.equal(first.status, 200);
    assert.match(first.body.code, /^RP-[A-Z2-9]{6}$/);
    assert.equal(first.body.productNameAr, "بطاقة النقاط");
    assert.ok(first.body.expectedPoints > 0);
    const days = (new Date(first.body.expiresAt).getTime() - Date.now()) / 86_400_000;
    assert.ok(days > 89 && days <= 90, "codes last 90 days");
    const again = await issue("alice", "card", ids.card!);
    assert.equal(again.body.code, first.body.code, "a repeat click shows the same open code");
    assert.equal((await issue("alice", "card", 999_999_999)).status, 404);
    assert.equal((await call("POST", "/me/points/codes", { productType: "card", productId: ids.card, source: "<script>" }, clerk("alice"))).status, 400);
  });

  it("accepts a claim once, with verified proof and the member's own code", async () => {
    const code = (await issue("alice", "card", ids.card!)).body.code;
    const html = await upload("alice", Buffer.from("<html>nope</html>"));
    assert.equal((await call("POST", "/me/points/claims", { code, proofPath: html }, clerk("alice"))).status, 400, "not an image or PDF");
    assert.ok(removed.includes(html), "a rejected upload is deleted");
    const bobsFile = await upload("bob", PNG);
    assert.equal((await call("POST", "/me/points/claims", { code, proofPath: bobsFile }, clerk("alice"))).status, 400, "another member's upload");
    const proof = await upload("alice", PNG);
    assert.equal((await call("POST", "/me/points/claims", { code, proofPath: proof }, clerk("bob"))).status, 404, "someone else's code");
    const ok = await call("POST", "/me/points/claims", { code: code.toLowerCase(), proofPath: proof }, clerk("alice"));
    assert.equal(ok.status, 200);
    assert.equal(ok.body.status, "pending");
    ids.cardClaim = ok.body.id;
    const proof2 = await upload("alice", Buffer.concat([PNG, Buffer.from([9])]));
    assert.equal((await call("POST", "/me/points/claims", { code, proofPath: proof2 }, clerk("alice"))).status, 409, "one claim per code");
    const me = await points("alice");
    assert.equal(me.pendingPoints, ok.body.expectedPoints);
    assert.ok(me.codes.find((c: Json) => c.code === code).usedAt);
  });

  it("requires the amount for loans and flags duplicate proof files", async () => {
    const code = (await issue("bob", "loan", ids.loan!)).body;
    assert.equal(code.needsAmount, true);
    assert.equal(code.maxPoints, 15_000);
    const proof = await upload("bob", PNG);
    assert.equal((await call("POST", "/me/points/claims", { code: code.code, proofPath: proof }, clerk("bob"))).status, 400);
    const ok = await call("POST", "/me/points/claims", { code: code.code, proofPath: proof, declaredAmount: 100_000 }, clerk("bob"));
    assert.equal(ok.status, 200);
    assert.equal(ok.body.expectedPoints, 6000);
    ids.loanClaim = ok.body.id;
    const list = await call("GET", "/admin/points/claims?status=pending", undefined, clerk("admin"));
    const row = list.body.claims.find((c: Json) => c.id === ids.loanClaim);
    assert.equal(row.duplicateOfClaimId, ids.cardClaim, "same bytes as Alice's proof");
    assert.equal(row.codeSource, "card_page");
    assert.equal(row.userEmail, `${clerk("bob")}@example.test`);
  });

  it("serves proof files and claim decisions to the site owner only", async () => {
    assert.equal((await call("GET", `/admin/points/claims/${ids.cardClaim}/proof`, undefined, "")).status, 401);
    assert.equal((await call("GET", `/admin/points/claims/${ids.cardClaim}/proof`, undefined, clerk("alice"))).status, 403, "not even the member who sent it");
    assert.equal((await call("GET", `/admin/points/claims/${ids.cardClaim}/proof`, undefined, clerk("helper"))).status, 403, "not a delegated admin");
    assert.equal((await call("GET", "/admin/points/claims?status=pending", undefined, clerk("helper"))).status, 403, "delegated admins cannot list claims");
    assert.equal((await call("POST", `/admin/points/claims/${ids.cardClaim}/approve`, {}, clerk("helper"))).status, 403, "delegated admins cannot decide");
    assert.equal((await call("GET", "/admin/points/rewards", undefined, clerk("helper"))).status, 200, "delegated admins still manage rewards");
    const res = await call("GET", `/admin/points/claims/${ids.cardClaim}/proof`, undefined, clerk("admin"));
    assert.equal(res.status, 200);
    assert.equal(res.type, "image/png");
    assert.equal(res.res.headers.get("cache-control"), "private, no-store");
    assert.equal(Buffer.from(await res.res.arrayBuffer()).length, PNG.length);
  });

  it("lets the admin approve (with an adjusted amount), reject with a visible reason, and blocks repeats", async () => {
    assert.equal((await call("POST", `/admin/points/claims/${ids.cardClaim}/approve`, {}, clerk("alice"))).status, 403);
    const approved = await call("POST", `/admin/points/claims/${ids.cardClaim}/approve`, { note: "واضح" }, clerk("admin"));
    assert.equal(approved.status, 200);
    assert.equal(approved.body.status, "approved");
    const awarded = approved.body.awardedPoints;
    assert.ok(awarded > 0);
    assert.equal((await call("POST", `/admin/points/claims/${ids.cardClaim}/approve`, {}, clerk("admin"))).status, 409, "decided once");
    let me = await points("alice");
    assert.equal(me.balance, awarded);
    assert.equal(me.lifetime, awarded);
    assert.deepEqual(me.celebrate.map((c: Json) => c.claimId), [ids.cardClaim]);
    me = (await call("POST", "/me/points/celebrated", { claimIds: [ids.cardClaim] }, clerk("alice"))).body;
    assert.deepEqual(me.celebrate, [], "the approval moment shows once");

    // A second approved claim for the same card is blocked unless the owner allows repeats.
    await db.update(loyaltyClaimsTable).set({ celebratedAt: new Date() }).where(eq(loyaltyClaimsTable.id, ids.cardClaim!));
    const code2 = await call("POST", "/me/points/codes", { productType: "card", productId: ids.card, source: "compare" }, clerk("alice"));
    assert.notEqual(code2.body.code, undefined);
    const claim2 = await call("POST", "/me/points/claims", { code: code2.body.code, proofPath: await upload("alice", Buffer.concat([PNG, Buffer.from("x")])) }, clerk("alice"));
    assert.equal((await call("POST", `/admin/points/claims/${claim2.body.id}/approve`, {}, clerk("admin"))).status, 409);
    await call("PUT", "/admin/points/products", { productType: "card", productId: ids.card, overridePoints: 700, allowRepeat: true }, clerk("admin"));
    const repeat = await call("POST", `/admin/points/claims/${claim2.body.id}/approve`, { points: 650 }, clerk("admin"));
    assert.equal(repeat.status, 200);
    assert.equal(repeat.body.awardedPoints, 650, "the admin can adjust the points");
    ids.repeatClaim = claim2.body.id;

    const loanApproved = await call("POST", `/admin/points/claims/${ids.loanClaim}/approve`, { declaredAmount: 40_000 }, clerk("admin"));
    assert.equal(loanApproved.body.awardedPoints, 3000, "points follow the corrected amount");

    const code3 = (await issue("bob", "platform", ids.platform!)).body.code;
    const claim3 = await call("POST", "/me/points/claims", { code: code3, proofPath: await upload("bob", Buffer.from("%PDF-1.4 bob")) }, clerk("bob"));
    const rejected = await call("POST", `/admin/points/claims/${claim3.body.id}/reject`, { reason: "الإثبات لا يُظهر اسمك" }, clerk("admin"));
    assert.equal(rejected.body.status, "rejected");
    const bob = await points("bob");
    assert.equal(bob.claims.find((c: Json) => c.id === claim3.body.id).rejectReason, "الإثبات لا يُظهر اسمك");
    assert.equal(bob.balance, 3000);
  });

  it("never lets concurrent redemptions take the balance below zero", async () => {
    const me = await points("alice");
    const [reward] = await db.insert(loyaltyRewardsTable).values({ nameAr: `قسيمة اختبار ${suffix}`, pointsCost: me.balance, stock: 5 }).returning();
    ids.reward = reward!.id;
    const results = await Promise.all(Array.from({ length: 5 }, () => call("POST", "/me/points/redemptions", { rewardId: reward!.id }, clerk("alice"))));
    assert.equal(results.filter((r) => r.status === 200).length, 1, "exactly one redemption fits the balance");
    assert.ok(results.filter((r) => r.status !== 200).every((r) => r.status === 409));
    const after = await points("alice");
    assert.equal(after.balance, 0);
    assert.equal(after.lifetime, me.lifetime, "reserving points does not lower the level");
    const [stock] = await db.select({ stock: loyaltyRewardsTable.stock }).from(loyaltyRewardsTable).where(eq(loyaltyRewardsTable.id, reward!.id));
    assert.equal(stock!.stock, 4);
  });

  it("refuses to reverse reserved points, refunds rejected redemptions, then reverses with history kept", async () => {
    assert.equal((await call("POST", `/admin/points/claims/${ids.cardClaim}/reverse`, { reason: "تبين أنه مكرر" }, clerk("admin"))).status, 409);
    const list = await call("GET", "/admin/points/redemptions?status=requested", undefined, clerk("admin"));
    const mine = list.body.find((r: Json) => r.userId === ids.alice);
    assert.ok(mine);
    const refunded = await call("POST", `/admin/points/redemptions/${mine.id}/reject`, { reason: "نفدت القسائم" }, clerk("admin"));
    assert.equal(refunded.body.status, "rejected");
    const before = await points("alice");
    assert.ok(before.balance > 0);
    const reversed = await call("POST", `/admin/points/claims/${ids.cardClaim}/reverse`, { reason: "تبين أنه مكرر" }, clerk("admin"));
    assert.equal(reversed.status, 200);
    assert.equal(reversed.body.status, "reversed");
    const after = await points("alice");
    assert.equal(after.balance, before.balance - reversed.body.awardedPoints);
    const kinds = after.ledger.map((l: Json) => l.kind);
    for (const k of ["earn", "reserve", "refund", "reverse"]) assert.ok(kinds.includes(k), `ledger keeps the ${k} line`);
  });

  it("marks a redemption sent with a private voucher code", async () => {
    const [reward] = await db.insert(loyaltyRewardsTable).values({ nameAr: `قسيمة كبيرة ${suffix}`, pointsCost: 100, stock: 1 }).returning();
    ids.bigReward = reward!.id;
    assert.equal((await call("POST", "/me/points/redemptions", { rewardId: reward!.id }, clerk("bob"))).status, 200);
    assert.equal((await call("POST", "/me/points/redemptions", { rewardId: reward!.id }, clerk("bob"))).status, 409, "out of stock");
    const req = (await call("GET", "/admin/points/redemptions?status=requested", undefined, clerk("admin"))).body.find((r: Json) => r.userId === ids.bob);
    const sent = await call("POST", `/admin/points/redemptions/${req.id}/send`, { voucherCode: "GIFT-123" }, clerk("admin"));
    assert.equal(sent.body.status, "sent");
    const bob = await points("bob");
    assert.equal(bob.redemptions[0].voucherCode, "GIFT-123");
    assert.equal(bob.balance, 2900);
    const vault = await call("GET", "/loyalty/rewards", undefined, "");
    assert.ok(!JSON.stringify(vault.body).includes("GIFT-123"), "voucher codes never reach the public vault");
  });

  it("market offers: the owner sets shelf, riyal value and a deal price; an ended deal leaves the market and can't be taken", async () => {
    const created = await call("POST", "/admin/points/rewards", {
      nameAr: `عرض محدود ${suffix}`, descriptionAr: "", imageUrl: null, pointsCost: 50, stock: 3, status: "active", sortOrder: 0,
      category: "dining", faceValueSar: 25, regularPointsCost: 80, endsAt: new Date(Date.now() + 86_400_000).toISOString(),
    }, clerk("admin"));
    assert.equal(created.status, 200);
    ids.offer = created.body.id;
    assert.equal(created.body.category, "dining");
    assert.equal(created.body.faceValueSar, 25);
    assert.equal(created.body.regularPointsCost, 80);
    const listed = (await call("GET", "/loyalty/rewards", undefined, "")).body.find((r: Json) => r.id === ids.offer);
    assert.ok(listed, "a running deal is on the market");
    // A "usual" cost below the deal cost would invent a saving, so it is dropped.
    const fixed = await call("PUT", `/admin/points/rewards/${ids.offer}`, {
      nameAr: `عرض محدود ${suffix}`, descriptionAr: "", imageUrl: null, pointsCost: 50, stock: 3, status: "active", sortOrder: 0,
      category: "dining", faceValueSar: 25, regularPointsCost: 40, endsAt: new Date(Date.now() - 1000).toISOString(),
    }, clerk("admin"));
    assert.equal(fixed.body.regularPointsCost, null);
    assert.ok(!(await call("GET", "/loyalty/rewards", undefined, "")).body.some((r: Json) => r.id === ids.offer), "an ended deal leaves the market");
    const taken = await call("POST", "/me/points/redemptions", { rewardId: ids.offer }, clerk("bob"));
    assert.equal(taken.status, 409, "an ended deal can't be taken");
  });

  it("deletes proof files 90 days after the decision", async () => {
    await db.update(loyaltyClaimsTable).set({ decidedAt: new Date(Date.now() - 91 * 86_400_000) }).where(eq(loyaltyClaimsTable.id, ids.loanClaim!));
    const count = await cleanupOldProofs();
    assert.ok(count >= 1);
    assert.equal((await call("GET", `/admin/points/claims/${ids.loanClaim}/proof`, undefined, clerk("admin"))).status, 410);
    assert.equal((await call("GET", `/admin/points/claims/${ids.repeatClaim}/proof`, undefined, clerk("admin"))).status, 200, "recent decisions keep their file");
  });

  it("disappears when the owner switches it off", async () => {
    const off = await call("PUT", "/admin/points/settings", { enabled: false, rules: DEFAULT_LOYALTY_RULES, termsAr: "شروط" }, clerk("admin"));
    assert.equal(off.status, 200);
    const program = await call("GET", "/loyalty/program", undefined, "");
    assert.equal(program.body.enabled, false);
    assert.deepEqual(program.body.cards, []);
    assert.deepEqual((await call("GET", "/loyalty/rewards", undefined, "")).body, []);
    assert.equal((await issue("alice", "insurance", ids.plan!)).status, 409);
    assert.equal((await call("PUT", "/admin/points/settings", { enabled: true, rules: DEFAULT_LOYALTY_RULES, termsAr: "شروط" }, clerk("alice"))).status, 403);
  });
});
