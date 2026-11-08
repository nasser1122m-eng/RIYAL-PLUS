/**
 * HTTP coverage for POST /api/recommendations/wallet with optional Clerk auth.
 *
 * The engine (`planWallet`) is unit-tested in walletEngine.test.ts; this test
 * proves the route around it: anonymous visitors get `current: null`, and a
 * signed-in visitor who asks for `includeOwnedCards` gets their saved cards
 * valued as the current wallet (valued cards, unvalued miles card, best
 * addition). A regression here shows «لم نجد بطاقات محفوظة» to every signed-in
 * visitor without any engine test failing.
 *
 * Runs against the development database and removes every row it creates.
 */
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import express from "express";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { eq, inArray } from "drizzle-orm";
import {
  banksTable,
  creditCardsTable,
  companiesTable,
  offersTable,
  searchTermsTable,
  db,
  pool,
  userCardsTable,
  usersTable,
} from "@workspace/db";
import router from "../src/routes";
import { errorHandler } from "../src/lib/http";
import { WALLET_ENGINE_ID, WALLET_MIN_GAIN_SAR } from "../src/lib/scoring/wallet";
import { parseSearchIntent, normalizeArabic } from "../src/lib/search-intent";
import { buildMarketSnapshot, marketTile } from "../src/lib/market-snapshot";
import { loadCatalog } from "../src/lib/catalog";

const suffix = `${Date.now()}-${process.pid}`;
const clerkId = `wallet-route-test-${suffix}`;

/**
 * Test-harness stand-in for the Clerk session cookie: a request carrying this
 * header is treated as that Clerk user, everything else is signed out. The
 * header exists only inside this harness; production identity still comes
 * from `clerkMiddleware` and the application's `optionalAuth` is untouched.
 */
const SESSION_HEADER = "x-wallet-test-clerk-user";

type Json = Record<string, any>;

let server: Server | undefined;
let baseUrl = "";
let userId: number | undefined;
let bankId: number | undefined;
let companyId: number | undefined;
let fixtureOfferId: number | undefined;
let expiredOfferId: number | undefined;
const intentQueries = ["بطاقة سفر بدون رسوم", "أعلى كاش باك", "عروض المطاعم"].map((q) => `${q} ${suffix}`);
const cardIds: { flat: number; miles: number; diner: number } = { flat: 0, miles: 0, diner: 0 };

// 2,000 SAR dining + 2,000 SAR groceries a month, no international spend.
const profile = {
  monthlySalary: 15_000,
  dining: 2_000,
  groceries: 2_000,
  travel: 0,
  fuel: 0,
  online: 0,
  shopping: 0,
  international: 0,
};

const allRates = (over: Partial<Record<string, number>>, base = 1) => ({
  dining: base,
  travel: base,
  groceries: base,
  fuel: base,
  online: base,
  shopping: base,
  international: base,
  other: base,
  ...over,
});

async function planWallet(
  body: Json,
  session: { clerkId: string } | null,
): Promise<{ status: number; body: Json }> {
  const response = await fetch(`${baseUrl}/api/recommendations/wallet`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(session ? { [SESSION_HEADER]: session.clerkId } : {}),
    },
    body: JSON.stringify(body),
  });
  const text = await response.text();
  let parsed: Json;
  try {
    parsed = text ? JSON.parse(text) : {};
  } catch {
    parsed = { raw: text };
  }
  return { status: response.status, body: parsed };
}

async function planOk(body: Json, session: { clerkId: string } | null): Promise<Json> {
  const result = await planWallet(body, session);
  assert.equal(
    result.status,
    200,
    `POST /api/recommendations/wallet failed (${result.status}): ${JSON.stringify(result.body)}`,
  );
  return result.body;
}

const cardIdsOf = (plan: Json): number[] =>
  (plan.cards as Json[]).map((c) => c.card.id as number).sort((a, b) => a - b);

before(async () => {
  const [bank] = await db
    .insert(banksTable)
    .values({
      slug: `wallet-route-bank-${suffix}`,
      nameAr: "بنك اختبار المحفظة",
      nameEn: "Wallet Route Test Bank",
    })
    .returning({ id: banksTable.id });
  bankId = bank!.id;
  const [company] = await db.insert(companiesTable).values({
    slug: `wallet-route-company-${suffix}`, nameAr: "شركة اختبار السوق", nameEn: "Market Test", category: "dining",
  }).returning();
  companyId = company!.id;
  const [offer] = await db.insert(offersTable).values({
    companyId, titleAr: "عرض اختبار السوق", descriptionAr: "عرض معزول للاختبار",
    category: "dining", discountType: "percent", discountPercent: 10, discountValueAr: "10%",
    status: "active",
  }).returning();
  fixtureOfferId = offer!.id;
  // A bigger, already-expired offer at the same store must never be attached to a purchase.
  const [expired] = await db.insert(offersTable).values({
    companyId, titleAr: "عرض منتهٍ للاختبار", descriptionAr: "انتهى أمس",
    category: "dining", discountType: "percent", discountPercent: 50, discountValueAr: "50%",
    status: "active", expiresAt: new Date(Date.now() - 2 * 86_400_000).toISOString().slice(0, 10),
  }).returning();
  expiredOfferId = expired!.id;

  const baseCard = {
    bankId,
    status: "active" as const,
    cardType: "credit" as const,
    network: "visa" as const,
    minSalary: 5_000,
    firstYearFree: false,
    foreignTxFee: 2,
  };
  const [flat, miles, diner] = await db
    .insert(creditCardsTable)
    .values([
      {
        // Saved by the visitor: 1% everywhere, no fee → 4,000 × 1% × 12 = 480 SAR/yr.
        ...baseCard,
        slug: `wallet-route-flat-${suffix}`,
        nameAr: "بطاقة ثابتة للاختبار",
        nameEn: "Wallet Route Flat Card",
        annualFee: 0,
        cashbackRate: 1,
        categories: ["cashback"],
      },
      {
        // Saved by the visitor: a miles card has no riyal value, so it is reported, never valued.
        ...baseCard,
        slug: `wallet-route-miles-${suffix}`,
        nameAr: "بطاقة أميال للاختبار",
        nameEn: "Wallet Route Miles Card",
        annualFee: 300,
        milesProgram: "برنامج أميال الاختبار",
        milesPerRiyal: 1,
        categories: ["travel"],
      },
      {
        // Not saved: 10% on dining for 200 SAR/yr. Added to the flat card it takes dining
        // (2,400 − 200) while the flat card keeps groceries (240): 2,440 vs 480 → +1,960.
        ...baseCard,
        slug: `wallet-route-diner-${suffix}`,
        nameAr: "بطاقة مطاعم للاختبار",
        nameEn: "Wallet Route Dining Card",
        annualFee: 200,
        cashbackRate: 1,
        earnRates: allRates({ dining: 10 }),
        categories: ["cashback", "dining"],
      },
    ])
    .returning({ id: creditCardsTable.id });
  cardIds.flat = flat!.id;
  cardIds.miles = miles!.id;
  cardIds.diner = diner!.id;

  // A plain (non-admin) local user with an email, so resolveUser never calls Clerk.
  const [user] = await db
    .insert(usersTable)
    .values({
      clerkId,
      email: `wallet-route-test-${suffix}@example.test`,
      displayName: "زائر اختبار المحفظة",
      role: "user",
    })
    .returning({ id: usersTable.id });
  userId = user!.id;
  await db.insert(userCardsTable).values([
    { userId, cardId: cardIds.flat },
    { userId, cardId: cardIds.miles },
  ]);

  const app = express();
  app.use(express.json());
  // getAuth() only accepts a req.auth branded by Clerk's middleware; the fixture
  // returns a session-token auth object (signed in or signed out) per request.
  app.use((req, _res, next) => {
    (req as typeof req & { log: Record<"error" | "warn" | "info", (...args: unknown[]) => void> }).log = {
      error: (...args) => console.error("wallet route test error", ...args),
      warn: (...args) => console.warn("wallet route test warning", ...args),
      info: () => undefined,
    };
    const header = req.header(SESSION_HEADER);
    const auth = Object.assign(
      () =>
        header
          ? { userId: header, sessionId: `session-${suffix}`, tokenType: "session_token" }
          : { userId: null, sessionId: null, tokenType: "session_token" },
      { [Symbol.for("@clerk/express.auth")]: true },
    );
    (req as typeof req & { auth: () => unknown }).auth = auth;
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
  if (server) await new Promise<void>((resolve) => server!.close(() => resolve()));
  // user_cards rows cascade from the user; cards must go before their bank.
  if (userId != null) await db.delete(usersTable).where(eq(usersTable.id, userId));
  const created = Object.values(cardIds).filter(Boolean);
  if (created.length > 0) await db.delete(creditCardsTable).where(inArray(creditCardsTable.id, created));
  if (bankId != null) await db.delete(banksTable).where(eq(banksTable.id, bankId));
  if (fixtureOfferId != null) await db.delete(offersTable).where(eq(offersTable.id, fixtureOfferId));
  if (expiredOfferId != null) await db.delete(offersTable).where(eq(offersTable.id, expiredOfferId));
  if (companyId != null) await db.delete(companiesTable).where(eq(companiesTable.id, companyId));
  await db.delete(searchTermsTable).where(inArray(searchTermsTable.term, intentQueries));
  await pool.end();
});

test("bulk card values match estimates, preserve miles and rank all valued cards contiguously", async () => {
  const spending = { ...profile, international: 731.17 };
  // Other validation suites share the development database and may add or remove
  // their own fixture cards while this runs, so accept the catalogue size seen
  // just before or just after the request.
  const before = await loadCatalog();
  const response = await fetch(`${baseUrl}/api/cards/values`, {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(spending),
  });
  assert.equal(response.status, 200);
  const body = await response.json() as Json;
  const after = await loadCatalog();
  // Concurrent suites can add and remove fixtures in between, so the response may fall anywhere in the range seen.
  const [low, high] = [Math.min(before.cards.length, after.cards.length), Math.max(before.cards.length, after.cards.length)];
  assert.ok(body.results.length >= low - 1 && body.results.length <= high + 1, `values for ${body.results.length} cards; catalogue had ${before.cards.length} then ${after.cards.length}`);
  assert.equal(new Set(body.results.map((r: Json) => r.cardId)).size, body.results.length);
  for (const id of Object.values(cardIds)) {
    const value = body.results.find((r: Json) => r.cardId === id);
    assert.ok(value);
    const estimateResponse = await fetch(`${baseUrl}/api/cards/${value.slug}/estimate`, {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(spending),
    });
    assert.equal(estimateResponse.status, 200);
    const estimate = await estimateResponse.json() as Json;
    for (const key of ["netValue", "yearlyRewards", "annualFee", "eligible"]) assert.equal(value[key], estimate[key]);
    if (id === cardIds.miles) {
      assert.equal(value.status, "miles");
      assert.equal(value.netValue, null);
      assert.equal(value.rank, null);
    } else {
      assert.equal(value.status, "valued");
      assert.ok(Math.abs(value.fxCost - (estimate.yearlyRewards - estimate.annualFee - estimate.netValue)) < 1e-8);
    }
  }
  const valued = body.results.filter((r: Json) => r.status === "valued").sort((a: Json, b: Json) => a.rank - b.rank);
  assert.deepEqual(valued.map((r: Json) => r.rank), valued.map((_: Json, i: number) => i + 1));
  valued.forEach((r: Json, i: number) => { if (i) assert.ok(valued[i - 1].netValue >= r.netValue); });
});

test("saved spending profile requires a branded session and round-trips privately with bounds validation", async () => {
  const endpoint = `${baseUrl}/api/me/spending-profile`;
  for (const method of ["GET", "PUT"]) {
    assert.equal((await fetch(endpoint, { method, headers: { "content-type": "application/json" },
      ...(method === "PUT" ? { body: JSON.stringify(profile) } : {}) })).status, 401);
  }
  const headers = { "content-type": "application/json", [SESSION_HEADER]: clerkId };
  const empty = await fetch(endpoint, { headers });
  assert.equal(empty.status, 200);
  assert.deepEqual(await empty.json(), { profile: null, updatedAt: null });
  for (const bad of [-1, 1_000_001, "1000"]) {
    const invalid = await fetch(endpoint, { method: "PUT", headers, body: JSON.stringify({ ...profile, dining: bad }) });
    assert.equal(invalid.status, 400);
  }
  const saved = await fetch(endpoint, { method: "PUT", headers, body: JSON.stringify(profile) });
  assert.equal(saved.status, 200);
  const savedBody = await saved.json() as Json;
  assert.deepEqual(savedBody.profile, profile);
  assert.ok(Number.isFinite(Date.parse(savedBody.updatedAt)));
  assert.deepEqual(await (await fetch(endpoint, { headers })).json(), savedBody);
  const replaced = { ...profile, monthlySpend: 12_000, dining: 1_000_000 };
  assert.equal((await fetch(endpoint, { method: "PUT", headers, body: JSON.stringify(replaced) })).status, 200);
  assert.deepEqual((await (await fetch(endpoint, { headers })).json() as Json).profile, replaced);
});

test("Arabic search intent uses only declared filters and exact public URL parameters", () => {
  assert.deepEqual(parseSearchIntent("بطاقة سفر بدون رسوم")?.filters, { category: "travel", maxFee: 0 });
  assert.equal(parseSearchIntent("بطاقة سفر بدون رسوم")?.href, "/cards?category=travel&maxFee=0");
  assert.equal(parseSearchIntent("أعلى كاش باك")?.href, "/cards?category=cashback&sort=cashback");
  assert.equal(parseSearchIntent("عروض المطاعم")?.href, "/offers?category=dining");
  assert.equal(parseSearchIntent("بطاقه اسلاميه صالات مجانيه")?.href, "/cards?maxFee=0&lounge=1&islamic=1");
  assert.equal(parseSearchIntent("استثمار صندوق")?.href, "/investments?type=funds");
  assert.equal(parseSearchIntent("الراجحي"), null);
  assert.equal(normalizeArabic("إِسْتِثْمَار ١٢۳"), "استثمار 123");
});

test("intent-aware search groups honour category, annual fee, and reward ordering", async () => {
  for (const query of intentQueries) {
    const response = await fetch(`${baseUrl}/api/search?q=${encodeURIComponent(query)}&limit=1000`);
    assert.equal(response.status, 200);
    const result = await response.json() as Json;
    assert.ok(result.intent);
    if (result.intent.kind === "cards") {
      assert.equal(result.offers.length, 0);
      assert.equal(result.platforms.length, 0);
      result.cards.forEach((c: Json) => {
        assert.ok(c.categories.includes(result.intent.filters.category));
        if (result.intent.filters.maxFee === 0) assert.equal(c.annualFee, 0);
      });
    } else {
      result.offers.forEach((o: Json) => assert.equal(o.category, "dining"));
      assert.equal(result.cards.length, 0);
    }
  }
  const response = await fetch(`${baseUrl}/api/search?q=${encodeURIComponent(`wallet-route-flat-${suffix}`)}`);
  assert.equal((await response.json() as Json).intent, null);
});

test("market snapshot means exclude unknown values and offers in other currencies", async () => {
  const catalog = await loadCatalog();
  const card = catalog.cards.find((c) => c.id === cardIds.flat)!;
  const stamp = new Date();
  const item = { kind: "card" as const, id: card.id, slug: card.slug, nameAr: card.nameAr,
    subtitleAr: card.bank.nameAr, imageUrl: null, href: `/cards/${card.slug}` };
  const observations = [10, null, 30].map((value) => ({ value, item, updatedAt: stamp }));
  const tile = marketTile("test", "أعلى نسبة معلنة", "percent", "higher", "المتوسط", observations)!;
  assert.deepEqual(tile.average, { value: 20, sampleSize: 2 });
  assert.equal(tile.best.value, 30);
  assert.equal(tile.best.tiedCount, 0);
  // Ties name the most recently updated record and report how many others share the value.
  const older = new Date(stamp.getTime() - 86_400_000);
  const tied = marketTile("test", "", "sar", "lower", "", [
    { value: 0, item: { ...item, id: 9001 }, updatedAt: older },
    { value: 0, item: { ...item, id: 9002 }, updatedAt: stamp },
    { value: 5, item: { ...item, id: 9003 }, updatedAt: stamp },
  ])!;
  assert.equal(tied.best.item.id, 9002);
  assert.equal(tied.best.tiedCount, 1);
  assert.equal(marketTile("test", "", "sar", "lower", "", observations.slice(0, 2))?.average, null);
  assert.equal(marketTile("test", "", "sar", "lower", "", [{ value: null, item, updatedAt: stamp }]), null);
  const offer = catalog.activeOffers.find((o) => o.id === fixtureOfferId);
  assert.ok(offer);
  const mixed = buildMarketSnapshot([], [
    { ...offer, id: 101, discountType: "percent", discountPercent: 10 },
    { ...offer, id: 102, discountType: "percent", discountPercent: 30 },
    { ...offer, id: 103, discountType: "fixed", discountPercent: 999 },
    { ...offer, id: 104, discountType: "points", discountPercent: 500 },
    { ...offer, id: 105, discountType: "percent", discountPercent: null },
  ], []);
  assert.deepEqual(mixed.groups[1]!.tiles[0]!.average, { value: 20, sampleSize: 2 });
  assert.equal(mixed.groups[1]!.tiles[0]!.best.value, 30);
  assert.deepEqual(buildMarketSnapshot([], [], []), {
    updatedAt: null, groups: [
      { key: "cards", labelAr: "البطاقات", tiles: [] }, { key: "offers", labelAr: "العروض", tiles: [] },
      { key: "investments", labelAr: "الاستثمار", tiles: [] },
    ],
  });
  const response = await fetch(`${baseUrl}/api/market/snapshot`);
  assert.equal(response.status, 200);
  assert.equal((await response.json() as Json).groups.length, 3);
});

test("an anonymous visitor can plan a wallet but gets no current-wallet section", async () => {
  const body = await planOk({ profile, includeOwnedCards: true }, null);
  assert.equal(body.current, null, "no session → current must be null");
  assert.ok(["single", "two", "three", "none"].includes(body.verdict));
  assert.match(String(body.engine), new RegExp(`\\+${WALLET_ENGINE_ID}$`));
  assert.equal(body.minGainSar, WALLET_MIN_GAIN_SAR);
});

test("«أتأهل لها»: hidden cards never join the plan, even when shown, and owned cards are never hidden", async () => {
  // A 1 SAR salary in «وضعك» fails every published minimum above it.
  const situation = { monthlySalary: 1 };
  const hiddenOff = await planOk({ profile: { ...profile, eligibility: { situation } }, includeOwnedCards: true }, { clerkId });
  const hiddenOn = await planOk({ profile: { ...profile, eligibility: { situation, showHidden: true } }, includeOwnedCards: true }, { clerkId });
  const ineligible = new Set((hiddenOff.qualifications as Json[]).filter((q) => q.status === "ineligible").map((q) => q.cardId as number));
  assert.ok(hiddenOff.hiddenCount > 0, "a 1 SAR salary must exclude some catalogue card");
  assert.deepEqual(hiddenOff.hiddenCards, [], "hidden cards are listed only when asked for");
  assert.equal((hiddenOn.hiddenCards as Json[]).length, hiddenOn.hiddenCount);
  // Owned cards stay in play; everything else that fails stays out of the plan.
  const hiddenIds = (hiddenOn.hiddenCards as Json[]).map((c) => c.id as number);
  assert.ok(!hiddenIds.includes(cardIds.flat), "a card the visitor holds is never hidden");
  for (const plan of [hiddenOff, hiddenOn]) {
    const planned = [plan.recommended, plan.alternatives.two, plan.alternatives.three].filter(Boolean).flatMap((p: Json) => cardIdsOf(p));
    if (plan.singleBest) planned.push(plan.singleBest.card.id);
    assert.ok(planned.every((id: number) => !hiddenIds.includes(id) && (!ineligible.has(id) || id === cardIds.flat)));
  }
  // Showing hidden cards does not change the plan.
  assert.deepEqual(hiddenOn.recommended, hiddenOff.recommended);
  assert.deepEqual(hiddenOn.singleBest, hiddenOff.singleBest);
});

test("a signed-in visitor only gets the current wallet when includeOwnedCards is requested", async () => {
  const body = await planOk({ profile }, { clerkId });
  assert.equal(body.current, null, "includeOwnedCards omitted → current must stay null");
});

test("a signed-in visitor's saved cards are valued, the miles card is listed as unvalued and the best addition clears the minimum gain", async () => {
  const body = await planOk({ profile, includeOwnedCards: true }, { clerkId });
  const current = body.current as Json | null;
  assert.ok(current, "a session with saved cards must produce a current wallet section");

  // The saved cashback card is valued on the visitor's own spend.
  assert.ok(current.wallet, "the valued saved card must appear as the current wallet");
  assert.equal(current.wallet.size, 1);
  assert.deepEqual(cardIdsOf(current.wallet), [cardIds.flat]);
  assert.equal(current.wallet.netValue, 480);
  assert.equal(current.wallet.totalFees, 0);
  assert.equal(current.wallet.cards[0].card.nameAr, "بطاقة ثابتة للاختبار");

  // The saved miles card is reported as unvalued instead of silently dropped.
  assert.deepEqual(
    (current.unvaluedCards as Json[]).map((c) => c.id),
    [cardIds.miles],
  );
  assert.equal(current.unvaluedCards[0].nameAr, "بطاقة أميال للاختبار");

  // The best addition is the strongest eligible catalogue card; the test dining card
  // guarantees a gain of at least 1,960 SAR, so the result must clear that floor.
  const addition = current.bestAddition as Json | null;
  assert.ok(addition, "a best addition must be found when a card beats the saved wallet");
  assert.ok(addition.gain >= WALLET_MIN_GAIN_SAR);
  assert.ok(addition.gain >= 1960, `best addition gain ${addition.gain} is below the dining card's 1,960 SAR`);
  assert.equal(addition.wallet.size, 2);
  assert.ok(cardIdsOf(addition.wallet).includes(cardIds.flat), "the saved card stays in the enlarged wallet");
  assert.ok(cardIdsOf(addition.wallet).includes(addition.card.id), "the addition is part of the enlarged wallet");
  assert.ok(!cardIdsOf(addition.wallet).includes(cardIds.miles), "the unvalued miles card is never priced");
  assert.ok(
    Math.abs(addition.wallet.netValue - (480 + addition.gain)) < 0.01,
    `gain ${addition.gain} must be the enlarged wallet (${addition.wallet.netValue}) minus the current 480`,
  );
});

test("a signed-in visitor without saved cards gets an empty current wallet, not a missing one", async () => {
  await db.delete(userCardsTable).where(eq(userCardsTable.userId, userId!));
  try {
    const body = await planOk({ profile, includeOwnedCards: true }, { clerkId });
    const current = body.current as Json | null;
    assert.ok(current, "the section must still be returned so the page can explain the empty wallet");
    assert.equal(current.wallet, null);
    assert.deepEqual(current.unvaluedCards, []);
    assert.equal(current.bestAddition, null);
  } finally {
    await db.insert(userCardsTable).values([
      { userId: userId!, cardId: cardIds.flat },
      { userId: userId!, cardId: cardIds.miles },
    ]);
  }
});

async function recommendPurchase(body: Json): Promise<{ status: number; body: Json }> {
  const response = await fetch(`${baseUrl}/api/recommendations/purchase`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  return { status: response.status, body: (await response.json()) as Json };
}

test("a store purchase maps to the store's category, adds its live offer, skips expired offers and lists miles unvalued", async () => {
  const { status, body } = await recommendPurchase({
    cardIds: [cardIds.miles, cardIds.flat, cardIds.diner],
    amount: 200,
    companySlug: `wallet-route-company-${suffix}`,
  });
  assert.equal(status, 200, JSON.stringify(body));
  assert.equal(body.category, "dining");
  assert.equal(body.categorySource, "company");
  const rows = body.results as Json[];
  assert.deepEqual(rows.map((r) => [r.card.id, r.status, r.rank]), [
    [cardIds.diner, "valued", 1],
    [cardIds.flat, "valued", 2],
    [cardIds.miles, "miles", null],
  ]);
  // 200 × 10% reward + 10% live offer; the expired 50% offer would have given 100.
  assert.equal(rows[0].rewardValue, 20);
  assert.equal(rows[0].offer.id, fixtureOfferId);
  assert.equal(rows[0].offerSaving, 20);
  assert.equal(rows[0].totalValue, 40);
  assert.equal(rows[2].milesEarned, 200);
  assert.equal(rows[2].totalValue, null);
  for (const row of rows) assert.notEqual(row.offer?.id, expiredOfferId);
});

test("an explicit category overrides the store mapping, and unknown stores or missing targets are rejected", async () => {
  const online = await recommendPurchase({
    cardIds: [cardIds.diner], amount: 100, companySlug: `wallet-route-company-${suffix}`, category: "online",
  });
  assert.equal(online.status, 200);
  assert.equal(online.body.category, "online");
  assert.equal(online.body.categorySource, "chosen");
  assert.equal(online.body.results[0].rewardValue, 1);
  assert.equal((await recommendPurchase({ cardIds: [cardIds.flat], amount: 100, companySlug: `missing-${suffix}` })).status, 404);
  assert.equal((await recommendPurchase({ cardIds: [cardIds.flat], amount: 100 })).status, 400);
});

async function postJson(path: string, body: Json): Promise<{ status: number; body: Json }> {
  const response = await fetch(`${baseUrl}/api${path}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  return { status: response.status, body: (await response.json().catch(() => ({}))) as Json };
}

test("the current-card check compares with best-card's first result for the same profile and names its criterion", async () => {
  const best = await postJson("/recommendations/cards", profile);
  assert.equal(best.status, 200);
  const top = best.body.results[0] as Json;
  const values = await postJson("/cards/values", profile);
  const flatValue = (values.body.results as Json[]).find((r) => r.cardId === cardIds.flat)!;

  const check = await postJson("/recommendations/current-card", { profile, cardId: cardIds.flat });
  assert.equal(check.status, 200, JSON.stringify(check.body));
  assert.equal(check.body.current.card.id, cardIds.flat);
  assert.equal(check.body.current.status, "valued");
  // The same card shows the same yearly value here as on the card pages and best-card.
  assert.equal(check.body.current.netValue, flatValue.netValue);
  assert.equal(check.body.best.card.id, top.card.id);
  assert.equal(check.body.best.netValue, top.netValue);
  assert.equal(check.body.gap, Math.max(0, Math.round((top.netValue - flatValue.netValue) * 100) / 100));
  assert.match(check.body.criterionAr, /صافي القيمة السنوية لإنفاقك/);
  if (check.body.verdict === "gap") assert.ok(check.body.gap > check.body.marginSar);

  const milesCheck = await postJson("/recommendations/current-card", { profile, cardId: cardIds.miles });
  assert.equal(milesCheck.status, 200);
  assert.equal(milesCheck.body.current.status, "miles");
  assert.equal(milesCheck.body.verdict, "unvalued");
  assert.equal(milesCheck.body.gap, null);

  // A chosen comparison card is measured instead of the best card.
  const vsDiner = await postJson("/recommendations/current-card", { profile, cardId: cardIds.flat, compareCardId: cardIds.diner });
  assert.equal(vsDiner.status, 200);
  assert.equal(vsDiner.body.mode, "chosen");
  assert.equal(vsDiner.body.compared.card.id, cardIds.diner);
  assert.equal(vsDiner.body.best.card.id, top.card.id);
  // Diner: 2,000 × 10% + 2,000 × 1% = 220/month → 2,640 − 200 fee = 2,440; flat: 480 → gap 1,960.
  assert.equal(vsDiner.body.compared.netValue, 2440);
  assert.equal(vsDiner.body.gap, 1960);
  assert.equal(vsDiner.body.verdict, "gap");
  assert.equal(vsDiner.body.reasons[0].category, "dining");

  assert.equal((await postJson("/recommendations/current-card", { profile, cardId: 2_000_000_000 })).status, 404);
  assert.equal((await postJson("/recommendations/current-card", { profile, cardId: cardIds.flat, compareCardId: 2_000_000_000 })).status, 404);
  assert.equal((await postJson("/recommendations/current-card", { cardId: cardIds.flat })).status, 400);
});
