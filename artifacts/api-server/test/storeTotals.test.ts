/**
 * Decision 6 (18 Nov 2026): a store row's total is the sum of its lines as shown. On 17 Nov Golden Scent's page said
 * «12 ريال» while its lines said 10 and 1.6, and the store list said 11.6%.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ownPicture, shownTotal } from "../src/routes/stores";

describe("a store row's total", () => {
  it("is the sum of the lines as shown: 10 and 1.6 make 11.6", () => {
    assert.equal(shownTotal(10, 1.6), 11.6);
  });
  it("rounds each line before adding, so the total never disagrees with them", () => {
    // The lines show 10 and 1.6; the raw sum, 11.68, would have said 11.7.
    assert.equal(shownTotal(10.04, 1.64), 11.6);
    assert.equal(shownTotal(0.05, 0.05), 0.2);
  });
  it("leaves out a reward that has no riyal value", () => {
    assert.equal(shownTotal(15, null), 15);
    assert.equal(shownTotal(0, null), 0);
  });
});

describe("a store's picture", () => {
  it("is ours or none: never a picture from a bank's site", () => {
    assert.equal(ownPicture("https://www.riyadbank.com/documents/20121/0/VogaCloset.jpg"), null);
    assert.equal(ownPicture("/assets/stores/noon.png"), "/assets/stores/noon.png");
    assert.equal(ownPicture(null), null);
  });
});
