/**
 * «كم واحد معه هذي البطاقة؟» (18 Nov 2026): a weekly count per card, and nothing else.
 */
import assert from "node:assert/strict";
import { after, describe, it } from "node:test";
import { sql } from "drizzle-orm";
import { db } from "@workspace/db";
import { countHeldCards, ensureHeldCounts, mostHeldCards } from "../src/lib/held-counts";

const A = 990_001;
const B = 990_002;

describe("held-card counts", () => {
  after(async () => {
    await db.execute(sql`DELETE FROM held_card_counts WHERE card_id IN (${A}, ${B})`);
  });

  it("adds one per card per finished wallet, each card once, and keeps no visitor", async () => {
    await ensureHeldCounts();
    assert.equal(await countHeldCards([A, A, B, -1, 0]), 2);
    await countHeldCards([A]);
    const top = await mostHeldCards(2, 100);
    assert.equal(top.find((r) => r.cardId === A)?.count, 2);
    assert.equal(top.find((r) => r.cardId === B)?.count, 1);
    assert.ok(top.findIndex((r) => r.cardId === A) < top.findIndex((r) => r.cardId === B), "most held first");
    const cols = await db.execute(sql`SELECT column_name FROM information_schema.columns WHERE table_name = 'held_card_counts' ORDER BY 1`);
    const names = ((cols as unknown as { rows?: { column_name: string }[] }).rows ?? (cols as unknown as { column_name: string }[])).map((r) => r.column_name);
    assert.deepEqual(names, ["card_id", "count", "week"]);
  });

  it("counts nothing for an empty wallet", async () => {
    assert.equal(await countHeldCards([]), 0);
  });
});
