import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { COUNT, countAr, NAMES } from "./names";

describe("the naming dictionary (copy release)", () => {
  it("counts the Saudi way, still correct", () => {
    assert.equal(countAr(1, COUNT.card), "بطاقة وحدة");
    assert.equal(countAr(1, COUNT.offer), "عرض واحد");
    assert.equal(countAr(2, COUNT.card), "بطاقتين");
    assert.equal(countAr(6, COUNT.card), "6 بطاقات");
    assert.equal(countAr(6, COUNT.visit), "6 زيارات");
    assert.equal(countAr(10, COUNT.perk), "10 مزايا");
    assert.equal(countAr(11, COUNT.card), "11 بطاقة");
    assert.equal(countAr(44, COUNT.offer), "44 عرض");
    assert.equal(countAr(764, COUNT.offer), "764 عرض");
    assert.equal(countAr(1250, COUNT.offer), "1,250 عرض");
  });

  it("has one name per feature", () => {
    assert.equal(NAMES.method, "كيف نحسب؟");
    assert.equal(NAMES.learn, "تعلّم");
    assert.equal(NAMES.stores, "المتاجر");
  });
});
