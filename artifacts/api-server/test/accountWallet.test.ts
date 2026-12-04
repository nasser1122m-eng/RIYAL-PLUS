import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { eq, sql } from "drizzle-orm";
import { db, usersTable } from "@workspace/db";
import { cleanAccountWallet, ensureAccountWalletTable, getAccountWallet, saveAccountWallet } from "../src/lib/account-wallet";

const tag = `wallettest-${Date.now()}`;
let userId = 0;
const wallet = (savedAt: number, ids: number[], total = 8000) => ({ choice: { ids, total, amounts: { dining: 2000, groceries: 1500 }, pref: "best" }, asked: true, estimate: true, savedAt });

describe("«محفظتي» in the account (loop 1, step 6)", () => {
  before(async () => {
    await ensureAccountWalletTable();
    const [u] = await db.insert(usersTable).values({ clerkId: tag, email: `${tag}@example.test`, displayName: "test" }).returning();
    userId = u!.id;
  });
  after(async () => {
    await db.execute(sql`delete from user_wallets where user_id = ${userId}`);
    await db.delete(usersTable).where(eq(usersTable.id, userId));
  });

  it("cleans what a browser sends, with the page's limits", () => {
    const now = 1_800_000_000_000;
    const w = cleanAccountWallet({ choice: { ids: [3, 3, -1, 2.5, 7], plan: [7, 9, 9, 0], total: 9_999_999, amounts: { dining: 0, fuel: 400, junk: 5 }, pref: "gold" }, asked: "yes", estimate: true, savedAt: now + 60_000 }, now)!;
    assert.deepEqual(w.choice, { ids: [3, 7], plan: [7, 9], total: 5000, amounts: { fuel: 400 }, pref: "best" });
    assert.deepEqual(cleanAccountWallet({ choice: { ids: [3] } }, now)!.choice.plan, [], "an older browser sends no plan");
    assert.equal(w.asked, false, "only true is true");
    assert.equal(w.estimate, true);
    assert.equal(w.savedAt, now, "a time in the future is cut to now");
    assert.equal(cleanAccountWallet(null), null);
    assert.equal(cleanAccountWallet({ asked: true }), null, "no choice, no wallet");
    // 1 Dec 2026: «debit and prepaid cards only» is kept when he asked for it, and only then.
    assert.equal(cleanAccountWallet({ choice: { ids: [3], cards: "own" } }, now)!.choice.cards, "own");
    assert.equal("cards" in cleanAccountWallet({ choice: { ids: [3], cards: "all" } }, now)!.choice, false, "every card is the wallet as it always was");
    assert.equal("cards" in cleanAccountWallet({ choice: { ids: [3], cards: "gold" } }, now)!.choice, false);
    // 2 Dec 2026: «Sharia-compliant cards only» is kept when he chose it, and only then. Dropped, the account's copy
    // differed from the browser's and replaced it on his next visit.
    assert.equal(cleanAccountWallet({ choice: { ids: [3], compare: "islamic" } }, now)!.choice.compare, "islamic");
    assert.equal("compare" in cleanAccountWallet({ choice: { ids: [3], compare: "all" } }, now)!.choice, false, "every card is the wallet as it always was");
    assert.equal("compare" in cleanAccountWallet({ choice: { ids: [3], compare: "gold" } }, now)!.choice, false);
  });

  // 1 Dec 2026 (the owner: «نضيف بطاقات مدى ضمن اختيار العميل لبطاقاته»): his mada cards go with his wallet, by bank.
  it("keeps the banks of his mada cards: known banks only, each once; a wallet without them is stored as before", () => {
    const now = 1_800_000_000_000;
    const w = cleanAccountWallet({ choice: { ids: [3], mada: ["sab", "alrajhi", "sab", "amex", "urpay", 7, null] }, asked: true, savedAt: now }, now)!;
    assert.deepEqual(w.choice.mada, ["sab", "alrajhi"]);
    assert.deepEqual(w.choice.ids, [3], "never among the catalogue's ids");
    assert.equal("mada" in cleanAccountWallet({ choice: { ids: [3] } }, now)!.choice, false);
    assert.equal("mada" in cleanAccountWallet({ choice: { ids: [3], mada: ["amex"] } }, now)!.choice, false);
    assert.equal("mada" in cleanAccountWallet({ choice: { ids: [3], mada: "alrajhi" } }, now)!.choice, false);
  });

  it("a wallet of mada alone comes back from the account as it went in", async () => {
    const t = Date.now() - 20_000;
    const saved = await saveAccountWallet(userId, { choice: { ids: [], total: 6000, amounts: {}, pref: "best", mada: ["alrajhi"] }, asked: true, estimate: false, savedAt: t });
    assert.deepEqual(saved!.choice.mada, ["alrajhi"]);
    assert.deepEqual((await getAccountWallet(userId))!.choice.mada, ["alrajhi"]);
    await db.execute(sql`delete from user_wallets where user_id = ${userId}`);
  });

  // 1 Dec 2026 (the owner: «نضيف بطاقات مدى ضمن اختيار العميل لبطاقاته»): his mada cards go with his wallet, by bank.
  it("keeps the banks of his mada cards: known banks only, each once; a wallet without them is stored as before", () => {
    const now = 1_800_000_000_000;
    const w = cleanAccountWallet({ choice: { ids: [3], mada: ["sab", "alrajhi", "sab", "amex", "urpay", 7, null] }, asked: true, savedAt: now }, now)!;
    assert.deepEqual(w.choice.mada, ["sab", "alrajhi"]);
    assert.deepEqual(w.choice.ids, [3], "never among the catalogue's ids");
    assert.equal("mada" in cleanAccountWallet({ choice: { ids: [3] } }, now)!.choice, false);
    assert.equal("mada" in cleanAccountWallet({ choice: { ids: [3], mada: ["amex"] } }, now)!.choice, false);
    assert.equal("mada" in cleanAccountWallet({ choice: { ids: [3], mada: "alrajhi" } }, now)!.choice, false);
  });

  it("a wallet of mada alone comes back from the account as it went in", async () => {
    const t = Date.now() - 20_000;
    const saved = await saveAccountWallet(userId, { choice: { ids: [], total: 6000, amounts: {}, pref: "best", mada: ["alrajhi"] }, asked: true, estimate: false, savedAt: t });
    assert.deepEqual(saved!.choice.mada, ["alrajhi"]);
    assert.deepEqual((await getAccountWallet(userId))!.choice.mada, ["alrajhi"]);
    await db.execute(sql`delete from user_wallets where user_id = ${userId}`);
  });

  it("has no wallet before the first sign-in copy", async () => {
    assert.equal(await getAccountWallet(userId), null);
  });

  it("keeps the first browser's wallet, and a second browser reads the same one", async () => {
    const t = Date.now() - 10_000;
    const saved = await saveAccountWallet(userId, wallet(t, [11, 12]));
    assert.deepEqual(saved?.choice.ids, [11, 12]);
    const other = await getAccountWallet(userId);
    assert.deepEqual(other, saved, "the second browser gets exactly what the first saved");
  });

  it("never lets an older browser overwrite a newer wallet", async () => {
    const before = await getAccountWallet(userId);
    const after = await saveAccountWallet(userId, wallet(before!.savedAt - 5_000, [99]));
    assert.deepEqual(after?.choice.ids, [11, 12], "the account keeps the newer wallet and returns it");
    const newer = await saveAccountWallet(userId, wallet(before!.savedAt + 1_000, [21], 3000));
    assert.deepEqual(newer?.choice.ids, [21]);
    assert.equal(newer?.choice.total, 3000);
  });
});
