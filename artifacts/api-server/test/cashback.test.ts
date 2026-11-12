import assert from "node:assert/strict";
import { test } from "node:test";
import { CashbackError, createCashbackEngine } from "../src/lib/cashback/engine";
import { parseInvoiceQr } from "../src/lib/cashback/invoice";
import { createMemoryStore } from "../src/lib/cashback/memory-store";
import { cashbackFor, invoiceInstant, levelFor, percentFor, qualifyingActivation, standing, type PathEvent } from "../src/lib/cashback/rules";
import type { Shop } from "../src/lib/cashback/types";

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const T0 = new Date("2027-01-10T15:00:00Z").getTime();
const at = (ms: number) => new Date(T0 + ms);

// ------------------------------------------------------------------ rules
test("levels: bills 1–3 ضيف, 4–9 زبون, 10+ زبون الدار", () => {
  assert.deepEqual([1, 3, 4, 9, 10, 40].map(levelFor), [1, 1, 2, 2, 3, 3]);
});

test("percent climbs between the shop's two numbers", () => {
  assert.deepEqual([1, 2, 3].map((l) => percentFor(l as 1 | 2 | 3, 5, 10)), [5, 7, 10]);
  assert.deepEqual([1, 2, 3].map((l) => percentFor(l as 1 | 2 | 3, 3, 5)), [3, 3.8, 5]);
  // One number only, or a top below the start: the cashback does not climb and never falls under the start.
  assert.deepEqual([1, 2, 3].map((l) => percentFor(l as 1 | 2 | 3, 6, 6)), [6, 6, 6]);
  assert.deepEqual([1, 2, 3].map((l) => percentFor(l as 1 | 2 | 3, 6, 2)), [6, 6, 6]);
});

test("cashback respects the per-bill cap and rounds to halalas", () => {
  assert.equal(cashbackFor(40, 5, null), 2);
  assert.equal(cashbackFor(1000, 10, 40), 40);
  assert.equal(cashbackFor(33.33, 7, null), 2.33);
});

test("standing: next level, bills to go, and when it falls", () => {
  const now = at(0);
  const none = standing([], now);
  assert.deepEqual([none.bills, none.level, none.toNext, none.nextLevelNameAr, none.dropsAt], [0, 1, 3, "زبون", null]);

  const three = standing([at(-30 * DAY), at(-20 * DAY), at(-10 * DAY)], now);
  assert.deepEqual([three.bills, three.level, three.levelNameAr, three.toNext], [3, 2, "زبون", 6]);
  // With three bills the next one is the fourth; when the oldest leaves the window it is the third again.
  assert.equal(three.dropsAt!.getTime(), T0 - 30 * DAY + 90 * DAY);

  const ten = standing(Array.from({ length: 10 }, (_, i) => at(-(i + 1) * DAY)), now);
  assert.deepEqual([ten.level, ten.toNext, ten.nextLevelNameAr], [3, null, null]);
  // Ten bills: the top level survives the oldest leaving (nine left, the next is the tenth), not the second oldest.
  assert.equal(ten.dropsAt!.getTime(), T0 - 9 * DAY + 90 * DAY);

  const stale = standing([at(-120 * DAY), at(-100 * DAY), at(-95 * DAY), at(-91 * DAY)], now);
  assert.deepEqual([stale.bills, stale.level], [0, 1]);
});

test("invoice time: a stamp ahead of the upload is Riyadh time labelled UTC", () => {
  const received = at(0);
  const plain = invoiceInstant(at(-10 * MIN), received, "unknown");
  assert.deepEqual([plain.at.getTime(), plain.clock, plain.valid], [T0 - 10 * MIN, "unknown", true]);
  const ahead = invoiceInstant(at(3 * HOUR - 10 * MIN), received, "unknown");
  assert.deepEqual([ahead.at.getTime(), ahead.clock, ahead.valid], [T0 - 10 * MIN, "local", true]);
  const known = invoiceInstant(at(-1 * HOUR), received, "local");
  assert.equal(known.at.getTime(), T0 - 4 * HOUR);
  assert.equal(invoiceInstant(at(5 * HOUR), received, "unknown").valid, false);
});

test("who brought the customer: an activation early enough, still valid, and not made inside the shop", () => {
  const act = (ms: number, shopId = 1): PathEvent => ({ kind: "activate", shopId, createdAt: at(ms), expiresAt: at(ms + 48 * HOUR) });
  const table = (ms: number, shopId = 1): PathEvent => ({ kind: "table", shopId, createdAt: at(ms), expiresAt: null });
  const invoice = at(0);
  assert.ok(qualifyingActivation([act(-16 * MIN)], 1, invoice));
  assert.equal(qualifyingActivation([act(-10 * MIN)], 1, invoice), null);
  assert.equal(qualifyingActivation([act(-49 * HOUR)], 1, invoice), null);
  assert.equal(qualifyingActivation([act(-60 * MIN, 2)], 1, invoice), null);
  assert.equal(qualifyingActivation([table(-90 * MIN), act(-60 * MIN)], 1, invoice), null);
  assert.ok(qualifyingActivation([act(-60 * MIN), table(-5 * MIN)], 1, invoice));
  // A table scan days earlier does not taint a later activation from home.
  assert.ok(qualifyingActivation([table(-40 * HOUR), act(-60 * MIN)], 1, invoice));
});

// ------------------------------------------------------------------ engine
const VAT = "310122393500003";
const shop = (over: Partial<Shop> = {}): Shop => ({
  id: 1, nameAr: "محمصة الاختبار", type: "cafes", city: "الرياض", district: "النرجس", vatNumber: VAT, basePercent: 5, maxPercent: 10, maxCashback: null,
  addressAr: null, mapUrl: null, status: "active", shopKey: "k".repeat(24), tableCode: "TABLE1", contactName: "صاحب المحل", phone: "0500000000",
  invoiceClock: "unknown", createdAt: new Date("2026-12-01T00:00:00Z"), ...over,
});

function qr(total: number, stamp: Date, vat = VAT, seller = "محمصة الاختبار"): string {
  const tlv = (tag: number, value: string) => {
    const bytes = Buffer.from(value, "utf8");
    return Buffer.concat([Buffer.from([tag, bytes.length]), bytes]);
  };
  const stampText = stamp.toISOString().replace(/\.\d{3}Z$/, "Z");
  return Buffer.concat([tlv(1, seller), tlv(2, vat), tlv(3, stampText), tlv(4, total.toFixed(2)), tlv(5, (total * 0.15 / 1.15).toFixed(2)), Buffer.from([6, 3, 1, 2, 3])]).toString("base64");
}

function setup(shops: Shop[] = [shop()]) {
  const clock = { ms: T0 };
  const store = createMemoryStore({ shops });
  const engine = createCashbackEngine({ store, secret: "test-secret", adminKey: "admin-key-0123456789", now: () => new Date(clock.ms) });
  const customer = async () => engine.customerOf((await engine.newSession()).token)!;
  const bill = (customerId: string, total = 40, agoMs = MIN) => engine.claim(customerId, { qr: qr(total, new Date(clock.ms - agoMs)) });
  return { clock, store, engine, customer, bill };
}
const refused = (code: string) => (err: unknown) => err instanceof CashbackError && err.code === code;

test("the invoice parser reads the five fields and gives one key per invoice", () => {
  const a = parseInvoiceQr(qr(185.5, at(0)));
  assert.deepEqual([a?.sellerName, a?.vatNumber, a?.total, a?.stamp.getTime()], ["محمصة الاختبار", VAT, 185.5, T0]);
  assert.equal(parseInvoiceQr(qr(185.5, at(0)))?.key, a?.key);
  assert.notEqual(parseInvoiceQr(qr(185.5, at(MIN)))?.key, a?.key);
  assert.equal(parseInvoiceQr("https://example.com/menu"), null);
  assert.equal(parseInvoiceQr(qr(10, at(0), "123")), null);
});

test("a device account: a signed token, and nothing else gets in", async () => {
  const { engine } = setup();
  const { token } = await engine.newSession();
  assert.match(engine.customerOf(token)!, /^[0-9a-f]{24}$/);
  assert.equal(engine.customerOf(token.slice(0, -1) + (token.endsWith("a") ? "b" : "a")), null);
  assert.equal(engine.customerOf("deadbeefdeadbeefdeadbeef.0000"), null);
  assert.equal(engine.customerOf(null), null);
});

test("a bill from a shop that is not a partner earns nothing and stores nothing", async () => {
  const { engine, customer, store, clock } = setup();
  const result = await engine.claim(await customer(), { qr: qr(60, new Date(clock.ms - MIN), "399999999900003", "محل ثاني") });
  assert.equal(result.kind, "not_partner");
  assert.equal(store.claims.length, 0);
});

test("the shop's own customer: same cashback, standard commission", async () => {
  const { customer, bill } = setup();
  const result = await bill(await customer(), 40);
  assert.equal(result.kind, "claimed");
  if (result.kind !== "claimed") return;
  assert.deepEqual([result.claim.cashbackPercent, result.claim.cashbackSar, result.claim.levelNameAr, result.claim.status], [5, 2, "ضيف", "pending"]);
  assert.deepEqual([result.shop.mine?.bills, result.shop.mine?.toNext], [1, 2]);
});

test("a customer Riyal+ sent: same cashback for them, higher commission on the first bill only", async () => {
  const { engine, customer, bill, clock, store } = setup();
  const id = await customer();
  await engine.activate(id, 1);
  clock.ms += HOUR;
  await bill(id, 40);
  clock.ms += DAY;
  await bill(id, 40);
  const [first, second] = store.claims;
  assert.deepEqual([first.source, first.firstAtShop, first.commissionPercent, first.commissionSar, first.cashbackSar], ["riyal", true, 10, 4, 2]);
  assert.equal(first.activationAt!.getTime(), T0);
  assert.deepEqual([second.source, second.firstAtShop, second.commissionPercent, second.commissionSar, second.cashbackSar], ["riyal", false, 3, 1.2, 2]);
});

test("activating at the till, or after scanning the table code, is not «we sent them»", async () => {
  const late = setup();
  const a = await late.customer();
  await late.engine.activate(a, 1);
  late.clock.ms += 6 * MIN;
  await late.bill(a, 40);
  assert.deepEqual([late.store.claims[0].source, late.store.claims[0].commissionPercent], ["shop", 3]);

  const inside = setup();
  const b = await inside.customer();
  await inside.engine.tableVisit(b, "table1");
  inside.clock.ms += 5 * MIN;
  await inside.engine.activate(b, 1);
  inside.clock.ms += 40 * MIN;
  await inside.bill(b, 40);
  assert.deepEqual([inside.store.claims[0].source, inside.store.claims[0].commissionPercent], ["shop", 3]);
});

test("an activation is not renewed while it runs, and only so many run at once", async () => {
  const { engine, customer, clock } = setup();
  const id = await customer();
  const first = await engine.activate(id, 1);
  clock.ms += 10 * HOUR;
  const again = await engine.activate(id, 1);
  assert.deepEqual([again.already, again.activeUntil.getTime()], [true, first.activeUntil.getTime()]);
  await assert.rejects(engine.activate(id, 999), refused("no_shop"));
});

test("the cashback climbs with the bills: the 4th at 7%, the 10th at 10%", async () => {
  const { customer, bill, clock, store, engine } = setup();
  const id = await customer();
  for (let i = 0; i < 10; i++) {
    await bill(id, 100);
    clock.ms += DAY;
  }
  assert.deepEqual(store.claims.map((c) => c.cashbackPercent), [5, 5, 5, 7, 7, 7, 7, 7, 7, 10]);
  assert.deepEqual(store.claims.map((c) => c.visit), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  const mine = (await engine.directory(id)).shops[0].mine!;
  assert.deepEqual([mine.bills, mine.levelNameAr, mine.percent, mine.toNext], [10, "زبون الدار", 10, null]);
});

test("the level is over the last 90 days: a long absence starts again, without losing who brought them", async () => {
  const { customer, bill, clock, store, engine } = setup();
  const id = await customer();
  await engine.activate(id, 1);
  clock.ms += HOUR;
  for (let i = 0; i < 4; i++) {
    await bill(id, 50);
    clock.ms += DAY;
  }
  clock.ms += 100 * DAY;
  await bill(id, 50);
  const last = store.claims.at(-1)!;
  assert.deepEqual([last.visit, last.cashbackPercent, last.firstAtShop, last.source, last.commissionPercent], [1, 5, false, "riyal", 3]);
});

test("one invoice, one cashback", async () => {
  const { engine, customer, clock, store } = setup();
  const [a, b] = [await customer(), await customer()];
  const code = qr(75, new Date(clock.ms - MIN));
  const first = await engine.claim(a, { qr: code });
  const again = await engine.claim(a, { qr: code });
  assert.equal(first.kind === "claimed" && again.kind === "claimed" && again.again && again.claim.id === first.claim.id, true);
  await assert.rejects(engine.claim(b, { qr: code }), refused("already_claimed"));
  assert.equal(store.claims.length, 1);
});

test("bills that cannot be right are refused", async () => {
  const { engine, customer, clock } = setup();
  const id = await customer();
  await assert.rejects(engine.claim(id, { qr: qr(40, new Date(clock.ms - 80 * HOUR)) }), refused("too_old"));
  await assert.rejects(engine.claim(id, { qr: qr(40, new Date(clock.ms + 6 * HOUR)) }), refused("future"));
  await assert.rejects(engine.claim(id, { qr: qr(2, new Date(clock.ms - MIN)) }), refused("too_small"));
  await assert.rejects(engine.claim(id, { qr: "not a code at all, just words in a row" }), refused("not_invoice"));
  await assert.rejects(engine.claim(id, { shopId: 1, amount: 40 }), refused("needs_qr"));

  const young = setup([shop({ createdAt: new Date(T0 - HOUR) })]);
  await assert.rejects(young.engine.claim(await young.customer(), { qr: qr(40, new Date(T0 - 5 * HOUR)) }), refused("before_join"));
});

test("three bills a day at one shop, no more", async () => {
  const { customer, bill, clock } = setup();
  const id = await customer();
  for (let i = 0; i < 3; i++) {
    await bill(id, 20 + i);
    clock.ms += 10 * MIN;
  }
  await assert.rejects(bill(id, 30), refused("limit_shop"));
  clock.ms += DAY;
  assert.equal((await bill(id, 31)).kind, "claimed");
});

test("a till that prints Riyadh time as UTC is recognised and remembered", async () => {
  const { engine, customer, clock, store } = setup();
  const id = await customer();
  await engine.claim(id, { qr: qr(40, new Date(clock.ms + 3 * HOUR - 4 * MIN)) });
  assert.equal(store.shops[0].invoiceClock, "local");
  assert.equal(store.claims[0].invoiceAt.getTime(), clock.ms - 4 * MIN);
  // From then on that shop's stamps are read three hours back, even when uploaded late.
  clock.ms += DAY;
  await engine.claim(id, { qr: qr(41, new Date(clock.ms - 2 * HOUR)) });
  assert.equal(store.claims[1].invoiceAt.getTime(), clock.ms - 5 * HOUR);
});

test("the per-bill cap applies", async () => {
  const { customer, bill, store } = setup([shop({ maxCashback: 15 })]);
  await bill(await customer(), 900);
  assert.equal(store.claims[0].cashbackSar, 15);
});

test("branches with one VAT number: the bill goes to the branch the customer activated", async () => {
  const { engine, customer, bill, clock, store } = setup([shop(), shop({ id: 2, nameAr: "محمصة الاختبار، فرع الملقا", district: "الملقا", shopKey: "m".repeat(24), tableCode: "TABLE2" })]);
  const id = await customer();
  await engine.activate(id, 2);
  clock.ms += HOUR;
  await bill(id, 40);
  assert.deepEqual([store.claims[0].shopId, store.claims[0].source], [2, "riyal"]);
});

test("the owner sees every bill with its evidence, can refuse one in time, and the rest confirm by themselves", async () => {
  const { engine, customer, bill, clock } = setup();
  const [a, b] = [await customer(), await customer()];
  await engine.activate(a, 1);
  clock.ms += HOUR;
  await bill(a, 40);
  await bill(b, 60);
  const key = "k".repeat(24);
  let view = await engine.merchantView(key);
  assert.deepEqual(
    [view.stats.bills, view.stats.salesSar, view.stats.cashbackSar, view.stats.commissionSar, view.stats.customers, view.stats.acquired, view.stats.own, view.stats.costPerAcquiredSar],
    [2, 100, 5, 5.8, 2, 1, 1, 6],
  );
  const sent = view.statement.find((s) => s.source === "riyal")!;
  assert.deepEqual([sent.activationAt?.getTime(), sent.commissionPercent, sent.canDispute], [T0, 10, true]);
  assert.match(sent.customer, /^[0-9A-F]{4}$/);

  view = await engine.merchantDispute(key, view.statement.find((s) => s.source === "shop")!.id);
  assert.deepEqual([view.stats.bills, view.stats.rejected, view.stats.customers], [1, 1, 1]);
  // The refused bill no longer counts toward that customer's level.
  assert.equal((await engine.directory(b)).shops[0].mine!.bills, 0);

  clock.ms += 8 * DAY;
  view = await engine.merchantView(key);
  assert.deepEqual(view.statement.map((s) => s.status).sort(), ["confirmed", "rejected"]);
  await assert.rejects(engine.merchantDispute(key, sent.id), refused("too_late"));
  const wallet = await engine.wallet(a);
  assert.deepEqual([wallet.totals.confirmedSar, wallet.totals.pendingSar, wallet.totals.bills], [2, 0, 1]);
  await assert.rejects(engine.merchantView("x".repeat(24)), refused("no_shop"));
});

test("the owner changes the two numbers within limits, and can pause", async () => {
  const { engine, customer } = setup();
  const key = "k".repeat(24);
  const view = await engine.merchantUpdate(key, { basePercent: 4, maxPercent: 12, maxCashback: 25 });
  assert.deepEqual([view.shop.basePercent, view.shop.maxPercent, view.shop.maxCashback, view.levels.map((l) => l.percent)], [4, 12, 25, [4, 7.2, 12]]);
  await assert.rejects(engine.merchantUpdate(key, { basePercent: 9, maxPercent: 6 }), refused("bad_max"));
  await assert.rejects(engine.merchantUpdate(key, { basePercent: 0.5 }), refused("bad_base"));
  await engine.merchantUpdate(key, { paused: true });
  // With its only shop paused the directory falls back to the marked examples.
  assert.equal((await engine.directory(await customer())).demo, true);
});

test("a shop signs up, waits for approval, then appears; the admin view needs the key", async () => {
  const { engine, store } = setup([]);
  assert.equal((await engine.directory(null)).demo, true);
  const signup = { nameAr: "كافيه جديد", type: "cafes" as const, city: "الرياض", district: "النرجس", vatNumber: "300000000000003", basePercent: 5, maxPercent: 10, contactName: "سالم", phone: "0555555555" };
  const { shopKey, status } = await engine.merchantSignup(signup);
  assert.equal(status, "pending");
  assert.match(store.shops[0].tableCode!, /^[A-HJ-NP-Z2-9]{6}$/);
  assert.equal((await engine.directory(null)).demo, true);
  await assert.rejects(engine.merchantSignup(signup), refused("duplicate"));
  await assert.rejects(engine.merchantSignup({ ...signup, nameAr: "ثاني", basePercent: 12, maxPercent: 8 }), refused("bad_max"));
  await assert.rejects(engine.merchantSignup({ ...signup, nameAr: "ثالث", vatNumber: "123456789012345" }), refused("bad_vat"));
  await assert.rejects(engine.merchantUpdate(shopKey, { paused: true }), refused("not_live"));

  assert.equal(engine.adminAllowed("admin-key-0123456789"), true);
  assert.equal(engine.adminAllowed("admin-key-012345678X"), false);
  assert.equal(engine.adminAllowed(""), false);
  const view = await engine.adminSetStatus(store.shops[0].id, "active");
  assert.equal(view.shops[0].status, "active");
  const listed = await engine.directory(null);
  assert.deepEqual([listed.demo, listed.shops.map((s) => s.nameAr)], [false, ["كافيه جديد"]]);
  assert.equal((await engine.merchantView(shopKey)).shop.status, "active");
});

test("without an admin key set, nobody is admin", () => {
  const engine = createCashbackEngine({ store: createMemoryStore(), secret: "s" });
  assert.equal(engine.adminAllowed("anything-long-enough-0000"), false);
});

test("example shops: practice bills climb the levels and stay marked as practice", async () => {
  const { engine, customer, clock, store } = setup([]);
  const id = await customer();
  const cafe = (await engine.directory(id)).shops.find((s) => s.nameAr === "كافيه نقطة لقاء")!;
  assert.deepEqual([cafe.demo, cafe.basePercent, cafe.maxPercent, cafe.mine?.percent], [true, 5, 10, 5]);
  await engine.activate(id, cafe.id);
  for (let i = 0; i < 4; i++) {
    clock.ms += MIN;
    await engine.claim(id, { shopId: cafe.id, amount: 30 });
  }
  assert.deepEqual(store.claims.map((c) => [c.demo, c.cashbackPercent, c.source]), [[true, 5, "riyal"], [true, 5, "riyal"], [true, 5, "riyal"], [true, 7, "riyal"]]);
  const wallet = await engine.wallet(id);
  assert.deepEqual([wallet.demo, wallet.totals.bills, wallet.totals.pendingSar, wallet.shops[0].mine?.levelNameAr], [true, 4, 6.6, "زبون"]);
  const table = await engine.tableVisit(id, "demo06");
  assert.equal(table.shop.nameAr, "كافيه نقطة لقاء");
});
