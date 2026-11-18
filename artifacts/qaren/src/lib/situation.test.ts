import assert from "node:assert/strict";
import test from "node:test";
import { cleanSituation, describeSituation, hiddenLine, situationAnswered, validSituation } from "./situation";

test("a situation is answered only by a real answer; a zero salary is not one", () => {
  assert.equal(situationAnswered(null), false);
  assert.equal(situationAnswered({}), false);
  assert.equal(situationAnswered({ monthlySalary: 0 }), false);
  assert.equal(situationAnswered({ nationality: null, employer: null, canTransferSalary: null }), false);
  assert.equal(situationAnswered({ canTransferSalary: false }), true);
  assert.equal(situationAnswered({ monthlySalary: 4000 }), true);
});

test("stored situations are validated field by field", () => {
  assert.equal(validSituation({ nationality: "saudi", employer: "private", canTransferSalary: true, monthlySalary: 9000 }), true);
  assert.equal(validSituation({}), true);
  assert.equal(validSituation({ nationality: "visitor" }), false);
  assert.equal(validSituation({ employer: "student" }), false);
  assert.equal(validSituation({ canTransferSalary: "yes" }), false);
  assert.equal(validSituation({ monthlySalary: -1 }), false);
  assert.equal(validSituation({ monthlySalary: 2_000_000 }), false);
  assert.equal(validSituation([]), false);
});

test("cleaning keeps the four answers and turns a zero salary into «not answered»", () => {
  assert.deepEqual(cleanSituation({ nationality: "resident", monthlySalary: 0 }), {
    nationality: "resident", employer: null, canTransferSalary: null, monthlySalary: null,
  });
  assert.equal(cleanSituation({ monthlySalary: 7999.6 }).monthlySalary, 8000);
});

test("the summary and hidden line read naturally", () => {
  assert.deepEqual(describeSituation({ nationality: "resident", employer: "private", canTransferSalary: false, monthlySalary: 6500 }), [
    "مقيم", "قطاع خاص", "لا أستطيع تحويل راتبي", "راتب 6,500 ريال",
  ]);
  assert.equal(hiddenLine(3), "أخفينا 3 بطاقات لا تنطبق شروطها عليك");
});
