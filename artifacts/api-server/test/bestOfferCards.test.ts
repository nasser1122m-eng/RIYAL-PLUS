import { test } from "node:test";
import assert from "node:assert/strict";
import type { OfficialOffer } from "../src/data/official-offers";
import { bestOfferCards, type OfferCardFace } from "../src/lib/advisor/offers";

const offer = (id: string, bankSlug: string, pct: number | null, network: string | null = null): OfficialOffer =>
  ({ id, bankSlug, merchantAr: id, titleAr: "خصم", pct, category: "shop", countryAr: null, endsAt: "2026-12-31", url: "https://bank.example", cardsAr: "", network, codeAr: null, needsCode: false, cardOnly: false, imageUrl: null }) as OfficialOffer;

const card = (id: number, bankSlug: string, annualFee: number | null, network: string | null = "visa", credit = true): OfferCardFace => ({
  id, bankSlug, bankNameAr: bankSlug, network, credit, slug: `c${id}`, nameAr: `بطاقة ${id}`, imageUrl: null, cardArtColor: null, tier: null, annualFee,
  bank: { shortNameAr: null, logoUrl: null, brandColor: null },
});

test("one card per bank, banks by their number of offers", () => {
  const offers = [offer("a1", "a", 10), offer("a2", "a", 30), offer("a3", "a", null), offer("b1", "b", 50), offer("c1", "c", 5), offer("c2", "c", 15)];
  const best = bestOfferCards([card(1, "a", 500), card(2, "a", 0), card(3, "b", 0), card(4, "c", 100)], offers);
  assert.deepEqual(best.map((c) => [c.bankSlug, c.count, c.topPct]), [["a", 3, 30], ["c", 2, 15], ["b", 1, 50]]);
  // Two cards of bank a cover the same 3 offers: the one with the lower annual fee is shown.
  assert.equal(best[0]!.id, 2);
});

test("a card with more offers (its network) beats a cheaper one of the same bank", () => {
  const offers = [offer("a1", "a", 10), offer("a2", "a", 20, "mastercard")];
  const best = bestOfferCards([card(1, "a", 0, "visa"), card(2, "a", 900, "mastercard")], offers);
  assert.equal(best[0]!.id, 2);
  assert.equal(best[0]!.count, 2);
});

test("only personal credit cards count, at most three banks", () => {
  const offers = ["a", "b", "c", "d"].map((b) => offer(`${b}1`, b, 10));
  const best = bestOfferCards([card(1, "a", 0, "visa", false), card(2, "b", 0), card(3, "c", 0), card(4, "d", 0), card(5, "e", 0)], offers);
  assert.equal(best.length, 3);
  assert.ok(!best.some((c) => c.bankSlug === "a" || c.bankSlug === "e"));
});
