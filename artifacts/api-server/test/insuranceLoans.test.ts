import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import express from "express";
import type { AddressInfo } from "node:net";
import { eq, inArray } from "drizzle-orm";
import {
  adminAuditLogsTable,
  db,
  insurancePlansTable,
  loanProductsTable,
  pool,
  sampleDataStateTable,
  INSURANCE_LOANS_SAMPLE_SCOPE,
  usersTable,
} from "@workspace/db";
import router from "../src/routes";
import { errorHandler } from "../src/lib/http";
import { seedInsuranceAndLoans } from "../src/seed/insurance-loans";

const suffix = `${Date.now()}-${process.pid}`;
const clerkId = `insurance-loans-test-${suffix}`;
const adminEmail = `insurance-loans-test-${suffix}@example.test`;

let server: any;
let baseUrl = "";
let userId: number;
const created = { insurance: [] as number[], loans: [] as number[] };
const fixture = { archivedPlan: 0 };
const ours = (rows: Json[]) => rows.filter((r) => String(r.slug).endsWith(suffix));

type Json = any;

async function api(path: string, init: RequestInit & { anon?: boolean } = {}): Promise<{ status: number; body: Json }> {
  const { anon, ...rest } = init;
  const response = await fetch(`${baseUrl}${path}`, {
    ...rest,
    headers: { "content-type": "application/json", ...(anon ? { "x-test-anon": "1" } : {}), ...(rest.headers ?? {}) },
  });
  const text = await response.text();
  let body: Json;
  try {
    body = text ? JSON.parse(text) : {};
  } catch {
    body = { raw: text };
  }
  return { status: response.status, body };
}

async function ok(path: string, init: RequestInit = {}): Promise<Json> {
  const result = await api(path, init);
  assert.ok(result.status >= 200 && result.status < 300, `${init.method ?? "GET"} ${path} failed (${result.status}): ${JSON.stringify(result.body)}`);
  return result.body;
}

const post = (value: unknown): RequestInit => ({ method: "POST", body: JSON.stringify(value) });
const patch = (value: unknown): RequestInit => ({ method: "PATCH", body: JSON.stringify(value) });

before(async () => {
  process.env.ADMIN_EMAILS = adminEmail;
  const [user] = await db
    .insert(usersTable)
    .values({ clerkId, email: adminEmail, displayName: "اختبار التأمين والتمويل", role: "admin" })
    .returning({ id: usersTable.id });
  userId = user!.id;
  // The test owns its catalogue rows: it never depends on (or rewrites) the development sample data.
  const plans = await db
    .insert(insurancePlansTable)
    .values([
      { slug: `fixture-medical-a-${suffix}`, type: "medical", nameAr: "خطة اختبار أ", providerNameAr: `مزود ${suffix}`, basePremium: 3000 },
      { slug: `fixture-medical-b-${suffix}`, type: "medical", nameAr: "خطة اختبار ب", providerNameAr: `مزود ${suffix}`, basePremium: 2000 },
      { slug: `fixture-travel-${suffix}`, type: "travel", nameAr: "خطة سفر اختبار", providerNameAr: `مزود ${suffix}`, basePremium: 50 },
      { slug: `fixture-archived-${suffix}`, type: "medical", nameAr: "خطة مؤرشفة", providerNameAr: `مزود ${suffix}`, basePremium: 10, archivedAt: new Date() },
    ])
    .returning({ id: insurancePlansTable.id, slug: insurancePlansTable.slug });
  created.insurance.push(...plans.map((p) => p.id));
  fixture.archivedPlan = plans[3]!.id;
  const loans = await db
    .insert(loanProductsTable)
    .values([1, 2, 3].map((n) => ({ slug: `fixture-loan-${n}-${suffix}`, type: "personal" as const, nameAr: `تمويل اختبار ${n}`, providerNameAr: `جهة ${suffix}`, aprMin: 4 + n })))
    .returning({ id: loanProductsTable.id });
  created.loans.push(...loans.map((l) => l.id));

  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    (req as any).log = { error: (...args: unknown[]) => console.error("insurance/loans test error", ...args), warn: () => undefined, info: () => undefined };
    const anon = req.header("x-test-anon") === "1";
    // getAuth() expects Clerk middleware to have installed a branded, callable req.auth.
    const auth = Object.assign(
      () => (anon
        ? { userId: null, sessionId: null, tokenType: "session_token" }
        : { userId: clerkId, sessionId: `session-${suffix}`, tokenType: "session_token" }),
      { [Symbol.for("@clerk/express.auth")]: true },
    );
    (req as any).auth = auth;
    next();
  });
  app.use("/api", router);
  app.use(errorHandler);
  server = await new Promise<any>((resolve) => {
    const listening = app.listen(0, "127.0.0.1", () => resolve(listening));
  });
  // Under a full parallel validation run the event loop can stall for seconds; a short keep-alive
  // window then closes reused sockets mid-request (ECONNRESET). Keep idle sockets open for the test.
  server.keepAliveTimeout = 120_000;
  server.headersTimeout = 121_000;
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

after(async () => {
  if (created.insurance.length) await db.delete(insurancePlansTable).where(inArray(insurancePlansTable.id, created.insurance));
  if (created.loans.length) await db.delete(loanProductsTable).where(inArray(loanProductsTable.id, created.loans));
  if (userId) {
    await db.delete(adminAuditLogsTable).where(eq(adminAuditLogsTable.userId, userId));
    await db.delete(usersTable).where(eq(usersTable.id, userId));
  }
  if (server) await new Promise<void>((resolve, reject) => server.close((error: unknown) => (error ? reject(error) : resolve())));
  await pool.end();
});

test("public insurance list filters by type and text, and hides archived plans", async () => {
  const found: Json[] = await ok(`/api/insurance?q=${encodeURIComponent(`مزود ${suffix}`)}`);
  assert.deepEqual(ours(found).map((p) => p.slug).sort(), [`fixture-medical-a-${suffix}`, `fixture-medical-b-${suffix}`, `fixture-travel-${suffix}`].sort());
  assert.ok(!found.some((p) => p.id === fixture.archivedPlan), "archived plans stay off public pages");
  const medical: Json[] = await ok("/api/insurance?type=medical");
  assert.ok(medical.every((p) => p.type === "medical"));
  assert.equal(ours(medical).length, 2);
  const limited: Json[] = await ok(`/api/insurance?q=${encodeURIComponent(`مزود ${suffix}`)}&limit=2`);
  assert.equal(limited.length, 2);
});

test("public loan list, detail and compare", async () => {
  const personal = ours(await ok("/api/loans?type=personal"));
  assert.equal(personal.length, 3);
  const detail = await ok(`/api/loans/${personal[0].slug}`);
  assert.equal(detail.id, personal[0].id);
  assert.equal((await api("/api/loans/no-such-product")).status, 404);
  const ids = [...personal].reverse().map((p) => p.id);
  const compared = await ok(`/api/loans/compare?ids=${ids.join(",")}`);
  assert.deepEqual(compared.products.map((p: Json) => p.id), ids, "compare keeps the requested order");
  const plans = ours(await ok(`/api/insurance?q=${encodeURIComponent(`مزود ${suffix}`)}`));
  const comparedPlans = await ok(`/api/insurance/compare?ids=${plans.slice(0, 2).map((p) => p.id).join(",")}`);
  assert.equal(comparedPlans.plans.length, 2);
  assert.equal((await ok(`/api/insurance/${plans[0].slug}`)).slug, plans[0].slug);
});

test("admin routes reject signed-out visitors", async () => {
  for (const [path, init] of [
    ["/api/admin/insurance", {}],
    ["/api/admin/loans", {}],
    ["/api/admin/sample-records/purge", post({ confirm: true })],
  ] as const) {
    const result = await api(path, { ...init, anon: true });
    assert.ok([401, 403].includes(result.status), `${path} answered ${result.status} for a signed-out visitor`);
  }
});

test("admin can create, edit, archive and delete an insurance plan", async () => {
  const slug = `test-plan-${suffix}`;
  const plan = await ok("/api/admin/insurance", post({
    slug,
    type: "travel",
    nameAr: "خطة اختبار",
    providerNameAr: "شركة اختبار",
    basePremium: 40,
    deductible: 100,
    coverageAr: ["الطوارئ الطبية"],
  }));
  created.insurance.push(plan.id);
  assert.equal(plan.isSample, false, "owner-entered plans are not sample data by default");
  const duplicate = await api("/api/admin/insurance", post({ slug, type: "travel", nameAr: "مكرر", providerNameAr: "شركة" }));
  assert.equal(duplicate.status, 400, "a duplicate slug is a readable 400, not a 500");

  const edited = await ok(`/api/admin/insurance/${plan.id}`, patch({ basePremium: 55, exclusionsAr: ["الرياضات الخطرة"] }));
  assert.equal(edited.basePremium, 55);
  assert.deepEqual(edited.exclusionsAr, ["الرياضات الخطرة"]);

  await ok(`/api/admin/insurance/${plan.id}`, patch({ archivedAt: new Date().toISOString() }));
  const publicList: Json[] = await ok("/api/insurance?type=travel");
  assert.ok(!publicList.some((p) => p.id === plan.id), "archived plans leave the public list");
  const adminList: Json[] = await ok("/api/admin/insurance");
  assert.ok(adminList.some((p) => p.id === plan.id), "admins still see archived plans");

  const removed = await api(`/api/admin/insurance/${plan.id}`, { method: "DELETE" });
  assert.equal(removed.status, 204);
  assert.equal((await api(`/api/admin/insurance/${plan.id}`, { method: "DELETE" })).status, 404);
  created.insurance = created.insurance.filter((id) => id !== plan.id);
});

test("admin loan writes validate the bank and record an audit entry", async () => {
  const badBank = await api("/api/admin/loans", post({ slug: `bad-bank-${suffix}`, type: "personal", nameAr: "اختبار", providerNameAr: "جهة", bankId: 99_999_999 }));
  assert.equal(badBank.status, 400);
  const loan = await ok("/api/admin/loans", post({
    slug: `test-loan-${suffix}`,
    type: "personal",
    nameAr: "تمويل اختبار",
    providerNameAr: "جهة اختبار",
    aprMin: 6,
    aprMax: 9,
    minSalary: 5000,
  }));
  created.loans.push(loan.id);
  const edited = await ok(`/api/admin/loans/${loan.id}`, patch({ aprMin: 5.5 }));
  assert.equal(edited.aprMin, 5.5);
  const logs = await db.select().from(adminAuditLogsTable).where(eq(adminAuditLogsTable.userId, userId));
  assert.ok(logs.some((l) => l.action === "loan.create"));
  assert.ok(logs.some((l) => l.action === "loan.update"));
});

test("purging sample records removes only sample rows and stays purged", async () => {
  // The purge is catalogue-wide, so snapshot the shared sample rows and put them back exactly afterwards.
  const savedPlans = await db.select().from(insurancePlansTable).where(eq(insurancePlansTable.isSample, true));
  const savedLoans = await db.select().from(loanProductsTable).where(eq(loanProductsTable.isSample, true));
  const [savedMarker] = await db.select().from(sampleDataStateTable).where(eq(sampleDataStateTable.scope, INSURANCE_LOANS_SAMPLE_SCOPE));
  try {
    const [sample] = await db
      .insert(loanProductsTable)
      .values({ slug: `sample-${suffix}`, type: "auto", nameAr: "منتج تجريبي", providerNameAr: "جهة", isSample: true })
      .returning({ id: loanProductsTable.id });
    created.loans.push(sample!.id);
    const keeper = await ok("/api/admin/loans", post({ slug: `keeper-${suffix}`, type: "auto", nameAr: "منتج حقيقي", providerNameAr: "جهة حقيقية", aprMin: 4 }));
    created.loans.push(keeper.id);
    const unconfirmed = await api("/api/admin/sample-records/purge", post({}));
    assert.equal(unconfirmed.status, 400, "the purge needs an explicit confirmation");

    const result = await ok("/api/admin/sample-records/purge", post({ confirm: true }));
    assert.equal(result.insuranceDeleted, savedPlans.length);
    assert.equal(result.loansDeleted, savedLoans.length + 1);
    const loansAfter: Json[] = await ok("/api/admin/loans");
    assert.ok(loansAfter.every((p) => !p.isSample));
    assert.ok(!loansAfter.some((p) => p.id === sample!.id));
    assert.ok(loansAfter.some((p) => p.id === keeper.id), "owner-entered records survive the purge");

    // The post-merge seed must respect the owner's removal.
    const reseed = await seedInsuranceAndLoans();
    assert.deepEqual(reseed, { insuranceInserted: 0, loansInserted: 0, skipped: true });
    const stillEmpty = (await ok("/api/admin/insurance") as Json[]).filter((p) => p.isSample);
    assert.equal(stillEmpty.length, 0, "placeholders do not come back after the purge");
  } finally {
    if (savedPlans.length) await db.insert(insurancePlansTable).values(savedPlans).onConflictDoNothing();
    if (savedLoans.length) await db.insert(loanProductsTable).values(savedLoans).onConflictDoNothing();
    if (savedMarker) {
      await db.update(sampleDataStateTable).set({ purgedAt: savedMarker.purgedAt }).where(eq(sampleDataStateTable.scope, INSURANCE_LOANS_SAMPLE_SCOPE));
    } else {
      await db.delete(sampleDataStateTable).where(eq(sampleDataStateTable.scope, INSURANCE_LOANS_SAMPLE_SCOPE));
    }
  }
});
