/**
 * Alerts for the banks' offers on a member's cards (src/lib/offer-alerts.ts). Pure: no database.
 *
 * What must hold: an offer first seen in the last five days is «new» for five days and no longer; the offers that
 * were there at the starting point are never «new»; an offer whose last day is within five days is «ending»; an
 * offer that has ended is not shown; and one offer is never both.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ALERT_DAYS, daysToEnd, offerAlerts } from "../src/lib/offer-alerts";
import type { WalletOffer } from "../src/lib/advisor/offers";

const now = new Date("2026-11-28T12:00:00Z"); // 15:00 in Riyadh, the same day.
const offer = (id: string, endsAt: string): WalletOffer => ({ id, bankSlug: "sab", merchantAr: `متجر ${id}`, titleAr: "خصم 10%", pct: 10, category: "dine", countryAr: null, endsAt, url: "https://example.com", cardsAr: "", network: null, codeAr: null, needsCode: false, cardOnly: false, imageUrl: null, cardIds: [1] });
const daysAgo = (n: number) => new Date(now.getTime() - n * 86_400_000);

describe("bank-offer alerts", () => {
  it("counts days to the last day in Riyadh's date", () => {
    assert.equal(daysToEnd("2026-11-28", now), 0);
    assert.equal(daysToEnd("2026-12-03", now), 5);
    assert.equal(daysToEnd("2026-11-27", now), -1);
    // 22:30 UTC is already the next day in Riyadh.
    assert.equal(daysToEnd("2026-11-29", new Date("2026-11-28T22:30:00Z")), 0);
  });

  it("an offer first seen within five days is new; after that it is not", () => {
    const offers = [offer("a", "2027-06-01"), offer("b", "2027-06-01"), offer("c", "2027-06-01")];
    const seen = new Map([["a", daysAgo(1)], ["b", daysAgo(ALERT_DAYS)], ["c", daysAgo(ALERT_DAYS + 1)]]);
    const out = offerAlerts(offers, seen, now);
    assert.deepEqual(out.map((x) => x.id), ["bank-new-a", "bank-new-b"]);
    assert.ok(out.every((x) => x.type === "new_offer_on_card"));
    assert.equal(out[0].createdAt.getTime(), daysAgo(1).getTime());
  });

  it("the starting point's offers are never new", () => {
    assert.deepEqual(offerAlerts([offer("a", "2027-06-01"), offer("b", "2027-06-01")], new Map(), now), []);
  });

  it("an offer ending within five days is «ending», in the member's words", () => {
    const out = offerAlerts([offer("t", "2026-11-28"), offer("u", "2026-11-29"), offer("v", "2026-11-30"), offer("w", "2026-12-03"), offer("x", "2026-12-04")], new Map(), now);
    assert.deepEqual(out.map((x) => x.id).sort(), ["bank-ending-t", "bank-ending-u", "bank-ending-v", "bank-ending-w"]);
    const title = (id: string) => out.find((x) => x.id === `bank-ending-${id}`)!.titleAr;
    assert.match(title("t"), /ينتهي اليوم/);
    assert.match(title("u"), /ينتهي بكرة/);
    assert.match(title("v"), /ينتهي بعد يومين/);
    assert.match(title("w"), /ينتهي بعد 5 أيام/);
  });

  it("an ended offer is not shown, and one offer is never both new and ending", () => {
    const out = offerAlerts([offer("old", "2026-11-27"), offer("both", "2026-11-30")], new Map([["old", daysAgo(1)], ["both", daysAgo(1)]]), now);
    assert.deepEqual(out.map((x) => x.id), ["bank-new-both"]);
    assert.match(out[0].bodyAr, /ينتهي بعد يومين/);
  });

  it("shows at most ten of each kind, the newest first", () => {
    const many = Array.from({ length: 14 }, (_, i) => offer(`n${i}`, "2027-06-01"));
    const seen = new Map(many.map((o, i) => [o.id, new Date(now.getTime() - (i + 1) * 3_600_000)] as [string, Date]));
    const out = offerAlerts(many, seen, now);
    assert.equal(out.length, 10);
    assert.equal(out[0].id, "bank-new-n0");
  });

  it("every alert leads to a page inside the site", () => {
    const out = offerAlerts([offer("a", "2026-11-29"), offer("b", "2027-01-01")], new Map([["b", daysAgo(2)]]), now);
    assert.ok(out.length === 2 && out.every((x) => x.href.startsWith("/")));
  });
});
