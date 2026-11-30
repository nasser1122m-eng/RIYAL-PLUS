import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { SAVED_MAX_BYTES, cleanSaved, isSavedKind, keeps } from "../src/lib/account-saved";

describe("«التزاماتي» and «صرفي» in the account: the rules", () => {
  it("only the two kinds are kept", () => {
    assert.equal(isSavedKind("commitments"), true);
    assert.equal(isSavedKind("daily"), true);
    assert.equal(isSavedKind("via"), true);
    assert.equal(isSavedKind("wallet"), false);
    assert.equal(isSavedKind(undefined), false);
  });
  it("refuses what is not one of the pages' objects", () => {
    assert.equal(cleanSaved(null), null);
    assert.equal(cleanSaved({ data: [] }), null);
    assert.equal(cleanSaved({ data: { v: 2 } }), null);
    assert.equal(cleanSaved({ data: { v: 1, big: "x".repeat(SAVED_MAX_BYTES) } }), null);
  });
  it("keeps the browser's time, but not one from the future", () => {
    assert.deepEqual(cleanSaved({ data: { v: 1, items: [] }, savedAt: 500 }, 1000), { data: { v: 1, items: [] }, savedAt: 500 });
    assert.equal(cleanSaved({ data: { v: 1 }, savedAt: 9_999_999 }, 1000)?.savedAt, 61_000);
    assert.equal(cleanSaved({ data: { v: 1 } }, 1000)?.savedAt, 1000);
  });
  it("newer wins; an older copy never replaces what the account holds", () => {
    const held = { data: { v: 1, n: "held" }, savedAt: 100 };
    assert.equal(keeps(held, { data: { v: 1 }, savedAt: 50 }), held);
    assert.equal(keeps(held, { data: { v: 1 }, savedAt: 100 }), held);
    assert.equal(keeps(held, { data: { v: 1, n: "new" }, savedAt: 150 }).savedAt, 150);
    assert.equal(keeps(null, { data: { v: 1 }, savedAt: 1 }).savedAt, 1);
  });
});
