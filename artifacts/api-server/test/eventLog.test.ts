import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { sql } from "drizzle-orm";
import { db } from "@workspace/db";
import { cleanEventData, ensureEventTable, eventSources, recordEvent, weeklyEventCounts } from "../src/lib/event-log";

const visitor = `evtest-${Date.now()}`;
const other = `evtest2-${Date.now()}`;

describe("Riyal+'s own event log (loop 1)", () => {
  before(async () => {
    await ensureEventTable();
  });
  after(async () => {
    await db.execute(sql`delete from site_events where visitor in (${visitor}, ${other})`);
  });

  it("keeps only small flat values", () => {
    assert.deepEqual(cleanEventData({ store: "noon", amount: 200, mine: true, nested: { a: 1 }, list: [1], "bad key": "x", nan: Number.NaN }), { store: "noon", amount: 200, mine: true });
    assert.deepEqual(cleanEventData("text"), {});
    assert.deepEqual(cleanEventData(null), {});
    assert.equal(cleanEventData({ long: "x".repeat(200) }).long, "x".repeat(80));
  });

  it("drops events that are not on the list, and visitors without a usable id", async () => {
    assert.equal(await recordEvent({ name: "page_view", visitor }), false);
    assert.equal(await recordEvent({ name: "store_open", visitor: "short" }), false);
    assert.equal(await recordEvent({ name: "store_open", visitor: "has spaces in it" }), false);
  });

  it("counts each event per week, with different visitors", async () => {
    assert.equal(await recordEvent({ name: "store_open", visitor, page: "/shops/noon", data: { store: "noon", from: "/my-wallet" } }), true);
    assert.equal(await recordEvent({ name: "store_open", visitor, page: "/shops/jarir", data: { store: "jarir", from: "/my-wallet" } }), true);
    assert.equal(await recordEvent({ name: "store_open", visitor: other, page: "/shops/noon", data: { store: "noon" } }), true);
    assert.equal(await recordEvent({ name: "wallet_finish", visitor, page: "/my-wallet", data: { quick: true } }), true);
    const rows = await weeklyEventCounts(1);
    const open = rows.find((r) => r.name === "store_open");
    assert.ok(open, "store_open is counted");
    assert.ok(open!.events >= 3 && open!.visitors >= 2);
    assert.match(open!.week, /^\d{4}-\d{2}-\d{2}$/);
    const sources = await eventSources(1);
    const fromWallet = sources.find((s) => s.name === "store_open" && s.from === "/my-wallet");
    assert.ok(fromWallet && fromWallet.events >= 2, "store visits from the wallet result");
    assert.ok(sources.some((s) => s.name === "store_open" && s.from === "direct"), "no «from» counts as direct");
  });
});
