import assert from "node:assert/strict";
import test from "node:test";
import { DEMO_SHOPS, DEMO_STORES, RIYADH, acceptBankProof, acceptInvoice, balanceOf, cleanDeals, confirmEntry, dealParts, dealWith, distanceAr, distanceKm, emptyDeals, encodeInvoiceCode, latLngAt, partnerOf, per100Ar, simulatePurchase, worldPx, type DealsState, type InvoiceFields } from "./deals";
import { parseReceiptQr } from "./receipt-qr";

const NOW = "2026-11-26T14:00";
const partner5 = DEMO_SHOPS.find((s) => s.extraPct === 5)!;
const bill = (over: Partial<InvoiceFields> = {}): InvoiceFields => ({ sellerName: partner5.name, vatNumber: partner5.vat, issuedAt: "2026-11-26T13:05", total: 400, ...over });
const accepted = (state: DealsState, f: InvoiceFields, now = NOW): DealsState => {
  const v = acceptInvoice(state, f, now);
  assert.equal(v.ok, true);
  return v.ok ? v.state : state;
};

test("the trial's data: twenty shops, five with a rate, each rate on a made-up name and a tax number no business has", () => {
  assert.equal(DEMO_SHOPS.length, 20);
  const partners = DEMO_SHOPS.filter((s) => s.extraPct > 0);
  assert.equal(partners.length, 5);
  assert.equal(new Set(partners.map((s) => s.extraPct)).size, 5);
  for (const s of DEMO_SHOPS) assert.match(s.name, /\(تجريبي\)$/);
  // A real tax number starts with 3: these cannot be anyone's.
  for (const s of partners) assert.match(s.vat!, /^9\d{14}$/);
  assert.equal(DEMO_STORES.length, 5);
  for (const s of DEMO_STORES) assert.ok(s.extraPct > 0 && /\(تجريبي\)$/.test(s.name));
  for (const s of DEMO_SHOPS) assert.ok(distanceKm(RIYADH, s) < 15, s.name);
});

test("the brief's shop card: 400, a bank offer of 15% up to 50, a 2% card, 5% extra → 50, 7, 17.5: 74.5", () => {
  assert.deepEqual(dealParts(400, { pct: 15, cap: 50 }, 2, 5), { offer: 50, rest: 350, reward: 7, extra: 17.5, total: 74.5 });
  assert.deepEqual(dealParts(100, null, 2, 5), { offer: 0, rest: 100, reward: 2, extra: 5, total: 7 });
  assert.equal(dealParts(200, { pct: 15, cap: 50 }, 0, 0).offer, 30);
  assert.equal(dealParts(200, { pct: 10, cap: null }, 0, 0).offer, 20);
  assert.deepEqual(dealWith(400, { pct: 15, cap: 50 }, 7, 5), { offer: 50, rest: 350, reward: 7, extra: 17.5, total: 74.5 });
  assert.equal(per100Ar(7), "7%");
  assert.equal(per100Ar(4.5), "4.5%");
});

test("a partner shop's invoice of 400 at 5% adds 20, confirmed", () => {
  const v = acceptInvoice(emptyDeals(), bill(), NOW);
  assert.equal(v.ok, true);
  if (!v.ok) return;
  assert.equal(v.entry.sar, 20);
  assert.equal(v.entry.state, "confirmed");
  assert.equal(v.entry.trial, false);
  assert.equal(v.partner?.id, partner5.id);
  assert.deepEqual(balanceOf(v.state), { confirmed: 20, pending: 0 });
});

test("the same invoice again is refused: «هذه الفاتورة محسوبة من قبل»", () => {
  const v = acceptInvoice(accepted(emptyDeals(), bill()), bill(), NOW);
  assert.equal(v.ok, false);
  if (!v.ok) assert.equal(v.messageAr, "هذه الفاتورة محسوبة من قبل.");
});

test("any other valid invoice adds the trial's 1%: 230 → 2.3, marked «تجريبي»", () => {
  const v = acceptInvoice(emptyDeals(), { sellerName: "مؤسسة حقيقية للتجارة", vatNumber: "300123456700003", issuedAt: "2026-11-25T20:10", total: 230 }, NOW);
  assert.equal(v.ok, true);
  if (!v.ok) return;
  assert.equal(v.entry.sar, 2.3);
  assert.equal(v.entry.trial, true);
  assert.equal(v.partner, null);
});

test("an invoice twenty days old is refused; fourteen days is the last day taken", () => {
  const old = acceptInvoice(emptyDeals(), bill({ issuedAt: "2026-11-06T10:00" }), NOW);
  assert.equal(old.ok, false);
  if (!old.ok) assert.equal(old.reason, "old");
  assert.equal(acceptInvoice(emptyDeals(), bill({ issuedAt: "2026-11-12T10:00" }), NOW).ok, true);
  assert.equal(acceptInvoice(emptyDeals(), bill({ issuedAt: "2026-11-11T23:59" }), NOW).ok, false);
});

test("the sixth invoice of the day is refused", () => {
  let s = emptyDeals();
  for (let i = 1; i <= 5; i++) s = accepted(s, bill({ total: 100 + i, issuedAt: `2026-11-26T1${i}:00` }));
  const sixth = acceptInvoice(s, bill({ total: 999, issuedAt: "2026-11-26T09:00" }), NOW);
  assert.equal(sixth.ok, false);
  if (!sixth.ok) assert.equal(sixth.reason, "limit");
  // A new day opens five more.
  assert.equal(acceptInvoice(s, bill({ total: 999, issuedAt: "2026-11-26T09:00" }), "2026-11-27T08:00").ok, true);
});

test("an invoice and a bank message for the same purchase are counted once, whichever comes first", () => {
  const first = acceptBankProof(emptyDeals(), partner5.name, 400, "2026-11-26T13:06", NOW)!;
  assert.equal(first.entry.sar, 20);
  assert.equal(first.entry.source, "bank");
  assert.equal(acceptInvoice(first.state, bill(), NOW).ok, false);
  assert.equal(acceptBankProof(accepted(emptyDeals(), bill()), partner5.name, 400, "2026-11-26T13:06", NOW), null);
  assert.equal(acceptBankProof(first.state, partner5.name, 400, "2026-11-26T18:00", NOW), null);
  // Not a partner's: nothing is added from a bank message.
  assert.equal(acceptBankProof(emptyDeals(), "PANDA", 400, "2026-11-26T13:06", NOW), null);
});

test("a seller is matched by the tax number first, then by the name", () => {
  assert.equal(partnerOf({ sellerName: "اسم ثاني على الفاتورة", vatNumber: partner5.vat })?.id, partner5.id);
  assert.equal(partnerOf({ sellerName: partner5.name, vatNumber: null })?.id, partner5.id);
  assert.equal(partnerOf({ sellerName: "مطعم ثاني", vatNumber: "300123456700003" }), null);
});

test("«محاكاة شراء» of 300 at a 4% store adds 12, pending; «محاكاة تأكيد» confirms it", () => {
  const store = DEMO_STORES.find((s) => s.extraPct === 4)!;
  const sim = simulatePurchase(emptyDeals(), store, 300, NOW);
  assert.equal(sim.entry.sar, 12);
  assert.deepEqual(balanceOf(sim.state), { confirmed: 0, pending: 12 });
  assert.deepEqual(balanceOf(confirmEntry(sim.state, sim.entry.id)), { confirmed: 12, pending: 0 });
});

test("the test code the admin makes is a code the reader reads", () => {
  const code = encodeInvoiceCode({ sellerName: partner5.name, vatNumber: partner5.vat!, issuedAt: "2026-11-26T13:05:00Z", total: 400 });
  const read = parseReceiptQr(code)!;
  assert.equal(read.sellerName, partner5.name);
  assert.equal(read.vatNumber, partner5.vat);
  assert.equal(read.total, 400);
  assert.ok(read.issuedAt);
});

test("the map's arithmetic goes there and back, and distances read in words", () => {
  const p = worldPx(RIYADH.lat, RIYADH.lng, 12);
  const back = latLngAt(p.x, p.y, 12);
  assert.ok(Math.abs(back.lat - RIYADH.lat) < 1e-6 && Math.abs(back.lng - RIYADH.lng) < 1e-6);
  assert.ok(Math.abs(distanceKm({ lat: 24.7, lng: 46.7 }, { lat: 24.8, lng: 46.7 }) - 11.1) < 0.2);
  assert.equal(distanceAr(0.32), "300 متر");
  assert.equal(distanceAr(2.345), "2.3 كم");
  assert.equal(distanceAr(14.6), "15 كم");
});

test("what is kept is the amount, the place, the time and the state: no picture, no position", () => {
  const s = cleanDeals({ entries: [{ id: "a", sar: 20, place: "x", at: "2026-11-26T13:05", addedOn: "2026-11-26", state: "confirmed", source: "invoice", total: 400, key: "k", photo: "data:image/jpeg;base64,AAAA", lat: 24.7, lng: 46.6 }, { id: "b", sar: -5, place: "x", at: "2026-11-26T13:05", addedOn: "2026-11-26" }], visits: ["noon", 5], position: { lat: 1, lng: 2 } });
  assert.equal(s.entries.length, 1);
  assert.deepEqual(Object.keys(s.entries[0]!).sort(), ["addedOn", "at", "id", "key", "place", "sar", "source", "state", "total", "trial"]);
  assert.deepEqual(s.visits, ["noon"]);
  assert.equal("position" in s, false);
});
