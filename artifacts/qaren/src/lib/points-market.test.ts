import assert from "node:assert/strict";
import test from "node:test";
import type { LoyaltyReward } from "@workspace/api-client-react";
import { dealSaving, rateText, daysLeft, marketOffers, maskMember, memberNumberError, programById, sarPer100, transferQuote } from "./points-market";

const offer = (o: Partial<LoyaltyReward> & { id: number }): LoyaltyReward => ({
  nameAr: `عرض ${o.id}`, descriptionAr: "", imageUrl: null, pointsCost: 1000, stock: 5, status: "active", isExample: true, sortOrder: 0,
  category: "other", faceValueSar: null, regularPointsCost: null, endsAt: null, ...o,
});
const now = new Date("2026-10-24T12:00:00Z");

test("riyals per 100 points come only from a published face value", () => {
  assert.equal(sarPer100({ faceValueSar: 50, pointsCost: 1500 }), 3.33);
  assert.equal(sarPer100({ faceValueSar: null, pointsCost: 1500 }), null);
});

test("a deal saving needs a usual cost above the deal cost", () => {
  assert.equal(dealSaving({ regularPointsCost: 2000, pointsCost: 1500 }), 500);
  assert.equal(dealSaving({ regularPointsCost: 1000, pointsCost: 1500 }), 0);
  assert.equal(dealSaving({ regularPointsCost: null, pointsCost: 1500 }), 0);
});

test("days left counts whole days and an open offer has none", () => {
  assert.equal(daysLeft("2026-10-27T12:00:00Z", now), 3);
  assert.equal(daysLeft("2026-10-24T18:00:00Z", now), 0);
  assert.equal(daysLeft(null, now), null);
});

test("the market drops ended deals, filters by shelf and sorts without guessing missing values", () => {
  const list = [
    offer({ id: 1, pointsCost: 3000, faceValueSar: 100, category: "dining" }),
    offer({ id: 2, pointsCost: 1500, faceValueSar: 50, endsAt: "2026-10-30T00:00:00Z" }),
    offer({ id: 3, pointsCost: 800 }),
    offer({ id: 4, pointsCost: 500, endsAt: "2026-10-20T00:00:00Z" }),
    offer({ id: 5, pointsCost: 2000, faceValueSar: 100, endsAt: "2026-10-26T00:00:00Z", category: "dining" }),
  ];
  assert.deepEqual(marketOffers(list, { category: null, sort: "cost", now }).map((o) => o.id), [3, 2, 5, 1]);
  assert.deepEqual(marketOffers(list, { category: null, sort: "value", now }).map((o) => o.id), [5, 2, 1, 3]);
  assert.deepEqual(marketOffers(list, { category: null, sort: "ending", now }).map((o) => o.id), [5, 2, 3, 1]);
  assert.deepEqual(marketOffers(list, { category: "dining", sort: "cost", now }).map((o) => o.id), [5, 1]);
});

test("a transfer quote rounds down to whole units and states the first problem", () => {
  const fursan = programById("alfursan")!;
  assert.deepEqual(transferQuote(fursan, 2500, 5000), { units: 250, errorAr: null });
  assert.match(transferQuote(fursan, 500, 5000).errorAr!, /أقل تحويل/);
  assert.match(transferQuote(fursan, 1200, 5000).errorAr!, /بمضاعفات 500/);
  assert.match(transferQuote(fursan, 6000, 5000).errorAr!, /رصيدك 5,000/);
  assert.equal(transferQuote(fursan, 6000, null).errorAr, null, "signed-out visitors can try any amount");
  assert.equal(transferQuote(fursan, 6000, null).units, 600);
});

test("membership numbers are checked per program and masked in the confirmation", () => {
  const qitaf = programById("qitaf")!;
  assert.equal(memberNumberError(qitaf, "055 123 4567"), null);
  assert.ok(memberNumberError(qitaf, "123"));
  assert.ok(memberNumberError(programById("alfursan")!, ""));
  assert.equal(maskMember("0551234567"), "••••••4567");
  assert.equal(maskMember("1234"), "1234");
});

test("rates are written in words", () => {
  assert.equal(rateText(programById("alfursan")!), "ميل واحد لكل 10 نقاط");
  assert.equal(rateText(programById("qitaf")!), "نقطة واحدة لكل نقطتين");
  assert.equal(rateText(programById("skywards")!), "ميل واحد لكل 12 نقطة");
});
