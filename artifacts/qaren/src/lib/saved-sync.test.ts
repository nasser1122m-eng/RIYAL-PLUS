import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { accountSaved, hasContent, savedDirection } from "./saved-sync";

const commit = (n: number) => ({ v: 1, items: Array.from({ length: n }, (_, i) => ({ id: `c${i}` })) });

describe("«التزاماتي» and «صرفي» between the browser and the account", () => {
  it("an empty page is not worth keeping", () => {
    assert.equal(hasContent("commitments", commit(0)), false);
    assert.equal(hasContent("commitments", commit(2)), true);
    assert.equal(hasContent("daily", { v: 1, set: false, txs: [] }), false);
    assert.equal(hasContent("daily", { v: 1, set: true, txs: [] }), true);
    assert.equal(hasContent("daily", { v: 1, set: false, txs: [{}] }), true);
  });
  it("a filled browser fills an empty account", () => {
    assert.equal(savedDirection("commitments", { data: commit(2), savedAt: 0 }, null), "push");
  });
  it("an empty browser takes the account's, and never overwrites it", () => {
    assert.equal(savedDirection("commitments", null, { data: commit(3), savedAt: 50 }), "pull");
    assert.equal(savedDirection("commitments", { data: commit(0), savedAt: 999 }, { data: commit(3), savedAt: 50 }), "pull");
  });
  it("newer wins both ways", () => {
    assert.equal(savedDirection("commitments", { data: commit(2), savedAt: 100 }, { data: commit(3), savedAt: 50 }), "push");
    assert.equal(savedDirection("commitments", { data: commit(2), savedAt: 10 }, { data: commit(3), savedAt: 50 }), "pull");
    assert.equal(savedDirection("commitments", { data: commit(2), savedAt: 50 }, { data: commit(2), savedAt: 50 }), "none");
  });
  it("data written before accounts kept it (no time noted) gives way to the account", () => {
    assert.equal(savedDirection("daily", { data: { v: 1, set: true, txs: [] }, savedAt: 0 }, { data: { v: 1, set: true, txs: [{}] }, savedAt: 50 }), "pull");
  });
  it("nothing on either side: nothing to do", () => {
    assert.equal(savedDirection("daily", null, null), "none");
  });
  it("reads the account's answer safely", () => {
    assert.equal(accountSaved({ saved: null }), null);
    assert.equal(accountSaved({ saved: { data: [], savedAt: 1 } }), null);
    assert.deepEqual(accountSaved({ saved: { data: { v: 1 }, savedAt: 7 } }), { data: { v: 1 }, savedAt: 7 });
  });
});
