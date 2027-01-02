import test from "node:test";
import assert from "node:assert/strict";
import { cleanMonths, cycleAdverb, cycleName, cyclePer, monthsOf, perMonth } from "./cycle";

test("a commitment paid every N months comes to its price over N in a month", () => {
  assert.equal(perMonth({ cycle: "months", every_months: 3, amount: 900 }), 300);
  assert.equal(perMonth({ cycle: "months", every_months: 6, amount: 900 }), 150);
  assert.equal(perMonth({ cycle: "yearly", amount: 1200 }), 100);
  assert.equal(perMonth({ cycle: "monthly", amount: 50 }), 50);
  assert.equal(perMonth({ amount: 50 }), 50);
  // A weekly payment is 52 weeks over 12 months, the count the comparison uses for it (1 Jan 2027; it was 4.33).
  assert.equal(perMonth({ cycle: "weekly", amount: 120 }), 520);
});

test("a four-week renewal has thirteen payments a year and a distinct label", () => {
  const sub = { cycle: "four", amount: 120 };
  assert.equal(perMonth(sub), 130);
  assert.equal(cycleName(sub), "كل 28 يوم");
  assert.equal(cyclePer(sub), "كل 28 يوم");
  assert.equal(cycleAdverb(sub), "كل 28 يوم");
});

test("a number of months that cannot be kept is counted as monthly, never as zero", () => {
  assert.equal(monthsOf({ cycle: "months", every_months: 0 }), null);
  assert.equal(monthsOf({ cycle: "months" }), null);
  assert.equal(monthsOf({ cycle: "monthly", every_months: 3 }), null);
  assert.equal(perMonth({ cycle: "months", every_months: 0, amount: 90 }), 90);
});

test("the typed number of months is a whole number from 2 to 36", () => {
  assert.equal(cleanMonths("3"), 3);
  assert.equal(cleanMonths(36), 36);
  assert.equal(cleanMonths("1"), null);
  assert.equal(cleanMonths("2.5"), null);
  assert.equal(cleanMonths("37"), null);
  assert.equal(cleanMonths(""), null);
});

test("the cycle in words, with the Arabic count", () => {
  assert.equal(cycleName({ cycle: "months", every_months: 2 }), "كل شهرين");
  assert.equal(cycleName({ cycle: "months", every_months: 3 }), "كل 3 شهور");
  assert.equal(cyclePer({ cycle: "months", every_months: 6 }), "كل 6 شهور");
  assert.equal(cycleAdverb({ cycle: "months", every_months: 18 }), "كل 18 شهر");
  assert.equal(cycleName({ cycle: "yearly" }), "سنوي");
  assert.equal(cyclePer({}), "بالشهر");
  assert.equal(cycleAdverb({ cycle: "weekly" }), "أسبوعياً");
});
