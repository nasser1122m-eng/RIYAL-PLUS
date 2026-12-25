import test from "node:test";
import assert from "node:assert/strict";
import { cleanSaudiMobile } from "./phone";

test("a Saudi mobile number is kept in one form however he types it", () => {
  for (const typed of ["0551234567", "551234567", "+966 55 123 4567", "00966551234567", "966551234567", "٠٥٥١٢٣٤٥٦٧", "055-123-4567"]) {
    assert.equal(cleanSaudiMobile(typed), "0551234567", typed);
  }
});

test("what is not a Saudi mobile number is refused", () => {
  for (const typed of ["", "0112345678", "05512345", "05512345678", "abc", null, undefined]) assert.equal(cleanSaudiMobile(typed), null, String(typed));
});
