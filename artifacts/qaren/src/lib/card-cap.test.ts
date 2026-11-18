import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { capLineAr, unstoredCapAr } from "./card-cap";

describe("the cap row when no cap is stored (release A3, Data Analyst E1)", () => {
  it("points to the benefits when they name a reward cap", () => {
    const card = { benefitsAr: ["كاش باك 10% على المطاعم", "الحد الأقصى للكاش باك 200 ريال شهرياً لكل فئة"] };
    assert.deepEqual(capLineAr(card), { kind: "cap", line: "الحد الأقصى للكاش باك 200 ريال شهرياً لكل فئة" });
    assert.equal(unstoredCapAr(card), "مذكور في المزايا");
    assert.equal(unstoredCapAr({ prosAr: ["سقف كاش باك شهري مرتفع (300 ر.س)"] }), "مذكور في المزايا");
    assert.equal(unstoredCapAr({ consAr: ["سقف شهري ١٠٠ ريال"] }), "مذكور في المزايا");
    // SAB Cashback Visa's own line.
    assert.equal(unstoredCapAr({ benefitsAr: ["المطاعم والسوبرماركت والوقود: 3% عند إنفاق 2,000 ريال شهرياً، 5% عند 10,000، و10% عند 15,000+ (بحد 200/100/100 ريال شهرياً)"] }), "مذكور في المزايا");
  });

  it("says «بدون سقف» when the card's own line says there is no cap", () => {
    // SNB Cashback Premium's own line.
    assert.equal(unstoredCapAr({ benefitsAr: ["1.25% على المشتريات المحلية و1.75% على الدولية فوق 100 ريال، بدون حد أقصى (0.5% للمشتريات تحت 100 ريال)"] }), "بدون سقف");
  });

  it("still says «غير معلن» when nothing is about a reward cap", () => {
    assert.equal(unstoredCapAr({ benefitsAr: ["كاش باك 1% على كل المشتريات"] }), "غير معلن");
    assert.equal(unstoredCapAr({}), "غير معلن");
    // Not a reward cap: the credit limit, the number of extra cards, a lounge count, a minimum.
    assert.equal(unstoredCapAr({ benefitsAr: ["بطاقة بحد ائتماني وبدون هامش ربح (0%)"] }), "غير معلن");
    assert.equal(unstoredCapAr({ benefitsAr: ["بطاقة ائتمانية بحد منخفض للتحكم بالإنفاق"] }), "غير معلن");
    assert.equal(unstoredCapAr({ benefitsAr: ["بطاقات إضافية مجانية لأفراد العائلة بحد أقصى خمس بطاقات"] }), "غير معلن");
    assert.equal(unstoredCapAr({ benefitsAr: ["حد أقصى 4 زيارات لصالات المطار"] }), "غير معلن");
    assert.equal(unstoredCapAr({ benefitsAr: ["كاش باك 2% بحد أدنى 500 ريال للعملية"] }), "غير معلن");
  });
});
