import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { accountWallet, hasWallet, sameWallet, syncDirection, type WalletSnapshot } from "./wallet-sync";

const w = (ids: number[], savedAt: number, asked = true, total = 8000): WalletSnapshot => ({
  choice: { ids, total, amounts: { dining: 2000 }, pref: "best" },
  asked,
  estimate: false,
  savedAt,
});
const empty: WalletSnapshot = { choice: { ids: [], total: 5000, amounts: {}, pref: "best" }, asked: false, estimate: false, savedAt: 0 };

describe("«محفظتي» between the browser and the account", () => {
  it("knows an empty browser from a wallet", () => {
    assert.equal(hasWallet(empty), false);
    assert.equal(hasWallet({ ...empty, savedAt: 999 }), false, "opening the page is not a wallet");
    assert.equal(hasWallet(w([3], 1)), true);
    assert.equal(hasWallet(w([], 1, true)), true, "answered with no cards is still a wallet");
    assert.equal(hasWallet(null), false);
  });

  it("first sign-in: the browser's wallet goes into the account", () => {
    assert.equal(syncDirection(w([3, 4], 100), null), "push");
  });

  it("a second browser, empty: takes the account's wallet", () => {
    assert.equal(syncDirection(empty, w([3, 4], 100)), "pull");
    assert.equal(syncDirection({ ...empty, savedAt: 500 }, w([3, 4], 100)), "pull", "an empty browser never wins, however new");
  });

  it("both have one: the later change wins", () => {
    assert.equal(syncDirection(w([5], 200), w([3, 4], 100)), "push");
    assert.equal(syncDirection(w([5], 50), w([3, 4], 100)), "pull");
    assert.equal(syncDirection(w([3, 4], 50), w([3, 4], 100)), "none", "the same wallet: nothing to do");
    assert.equal(syncDirection(empty, null), "none");
  });

  it("compares wallets, not key order", () => {
    const a = w([3, 4], 1);
    const b: WalletSnapshot = { ...a, choice: { pref: "best", amounts: { dining: 2000 }, total: 8000, ids: [3, 4] } as WalletSnapshot["choice"] };
    assert.equal(sameWallet(a, b), true);
    assert.equal(sameWallet(a, { ...a, estimate: true }), false);
  });

  it("reads the account's answer safely", () => {
    assert.equal(accountWallet({ wallet: null }), null);
    assert.equal(accountWallet("x"), null);
    const got = accountWallet({ wallet: { choice: { ids: [7, 7, -2], total: 3000, amounts: {}, pref: "miles" }, asked: true, estimate: true, savedAt: 123 } })!;
    assert.deepEqual(got.choice.ids, [7]);
    assert.equal(got.choice.pref, "miles");
    assert.equal(got.savedAt, 123);
  });
});
