import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { firstYearFreeOf } from "../src/lib/catalog";

describe("the first-year line (release A3, Data Analyst E3)", () => {
  it("is never on a card with no annual fee", () => {
    assert.equal(firstYearFreeOf({ firstYearFree: true, annualFee: 0 }), false);
  });
  it("stays on a card with a fee, and on one whose fee isn't published", () => {
    assert.equal(firstYearFreeOf({ firstYearFree: true, annualFee: 300 }), true);
    assert.equal(firstYearFreeOf({ firstYearFree: true, annualFee: null }), true);
    assert.equal(firstYearFreeOf({ firstYearFree: false, annualFee: 300 }), false);
  });
});
