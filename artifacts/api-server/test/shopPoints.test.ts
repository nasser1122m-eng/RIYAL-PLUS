import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { eq, sql } from "drizzle-orm";
import { db, loyaltyLedgerTable, usersTable } from "@workspace/db";
import { STORES } from "../src/data/stores";
import {
  CHALLENGE,
  WELCOME_BONUS,
  applyPurchaseReport,
  ensureShopPointsTables,
  myShopPoints,
  normalizeStatus,
  outboundUrl,
  pointsForCommission,
  recordClick,
  storePoints,
} from "../src/lib/shop-points";
import { balanceOf } from "../src/lib/loyalty";

const tag = `shoptest-${Date.now()}`;
let userId = 0;
const store = (slug: string) => STORES.find((s) => s.slug === slug)!;

describe("«نقاط ريال+» from store purchases", () => {
  before(async () => {
    await ensureShopPointsTables();
    const [u] = await db.insert(usersTable).values({ clerkId: tag, email: `${tag}@example.test`, displayName: "test" }).returning();
    userId = u!.id;
  });
  after(async () => {
    await db.execute(sql`delete from shop_purchases where user_id = ${userId}`);
    await db.execute(sql`delete from shop_clicks where user_id = ${userId}`);
    await db.execute(sql`delete from shop_bonuses where user_id = ${userId}`);
    await db.delete(loyaltyLedgerTable).where(eq(loyaltyLedgerTable.userId, userId));
    await db.delete(usersTable).where(eq(usersTable.id, userId));
  });

  it("gives 80% of the commission, 100 points to the riyal (Nasser, 18 Nov 2026)", () => {
    assert.equal(pointsForCommission(60), 4800);
    assert.equal(pointsForCommission(0.37), 30);
  });

  it("reads the networks' status words", () => {
    assert.equal(normalizeStatus("approved"), "approved");
    assert.equal(normalizeStatus("Declined"), "rejected");
    assert.equal(normalizeStatus("pending"), "pending");
    assert.equal(normalizeStatus(undefined), "pending");
  });

  it("shows no points while the program is off, examples in the demo and by default (18 Nov 2026)", () => {
    const before = process.env.SHOP_POINTS;
    process.env.SHOP_POINTS = "off";
    assert.equal(storePoints(store("namshi")), null);
    delete process.env.SHOP_POINTS;
    assert.deepEqual(storePoints(store("namshi")), { rate: 4.8, example: true }, "unset: the founder's examples");
    process.env.SHOP_POINTS = "demo";
    assert.deepEqual(storePoints(store("namshi")), { rate: 4.8, example: true });
    process.env.SHOP_POINTS = "on";
    assert.equal(storePoints(store("namshi")), null, "on: only stores with a real link and commission");
    if (before === undefined) delete process.env.SHOP_POINTS;
    else process.env.SHOP_POINTS = before;
  });

  it("puts the click ID into the affiliate link", () => {
    const s = { ...store("noon"), affiliateUrl: "https://ad.example/?o=1&aff_sub={click_id}" };
    assert.equal(outboundUrl(s, "rpabc"), "https://ad.example/?o=1&aff_sub=rpabc");
    assert.equal(outboundUrl(store("noon"), "rpabc"), store("noon").url);
  });

  it("holds points as pending, adds them on approval with the welcome bonus, and is safe to repeat", async () => {
    const click = await recordClick(store("namshi"), userId);
    const txn = `${tag}-1`;
    const pending = await applyPurchaseReport({ network: "test", transactionId: txn, clickId: click, status: "pending", orderSar: 600, commissionSar: 36 });
    assert.equal(pending.status, "pending");
    assert.equal(pending.points, 2880);
    assert.equal(await balanceOf(db, userId), 0);
    const mine = await myShopPoints(userId);
    assert.equal(mine.pendingPoints, 2880);

    const ok = await applyPurchaseReport({ network: "test", transactionId: txn, clickId: click, status: "approved", orderSar: 600, commissionSar: 36 });
    assert.equal(ok.status, "approved");
    assert.equal(await balanceOf(db, userId), 2880 + WELCOME_BONUS);

    const again = await applyPurchaseReport({ network: "test", transactionId: txn, clickId: click, status: "approved", orderSar: 600, commissionSar: 36 });
    assert.equal(again.status, "approved");
    assert.equal(await balanceOf(db, userId), 2880 + WELCOME_BONUS, "the same report twice changes nothing");
  });

  it("pays the monthly challenge once, at the third store", async () => {
    const start = await balanceOf(db, userId);
    let added = 0;
    for (const [i, slug] of ["goldenscent", "jarir", "booking"].entries()) {
      const click = await recordClick(store(slug), userId);
      const r = await applyPurchaseReport({ network: "test", transactionId: `${tag}-c${i}`, clickId: click, status: "approved", orderSar: 100, commissionSar: 4 });
      added += r.points;
    }
    assert.equal(await balanceOf(db, userId), start + added + CHALLENGE.bonus);
    const mine = await myShopPoints(userId);
    assert.equal(mine.challenge.done, true);
  });

  it("takes the points back when an approved purchase is cancelled", async () => {
    const before = await balanceOf(db, userId);
    const click = await recordClick(store("noon"), userId);
    const r = await applyPurchaseReport({ network: "test", transactionId: `${tag}-r`, clickId: click, status: "approved", orderSar: 200, commissionSar: 8 });
    assert.equal(await balanceOf(db, userId), before + r.points);
    await applyPurchaseReport({ network: "test", transactionId: `${tag}-r`, clickId: click, status: "rejected", orderSar: 200, commissionSar: 8 });
    assert.equal(await balanceOf(db, userId), before);
  });
});
