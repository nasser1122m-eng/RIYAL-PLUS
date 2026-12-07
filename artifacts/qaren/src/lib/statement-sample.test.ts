/**
 * The statement for trying (4 Dec 2026): it must read like a real one, in full, whatever the day.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { sampleGrid } from "./statement-sample";
import { lastMonths, readRows, summarize } from "./statement";

describe("the statement for trying", () => {
  for (const today of ["2026-12-04", "2027-01-31", "2027-03-01"]) {
    it(`reads in full on ${today}: three months, every shop placed, the twelve payments that repeat`, () => {
      const read = readRows(sampleGrid(today));
      assert.equal(read.unread, 0);
      assert.equal(read.ignored, 0);
      assert.ok(read.txs.length >= 70);
      assert.ok(read.txs.every((t) => t.date < today), "all before today");
      const span = lastMonths(read.txs, 3);
      const sum = summarize(span.txs, {}, [], { months: span.months, verdicts: {} });
      assert.equal(sum.unknown, 0);
      for (const kind of ["dining", "groceries", "fuel", "online", "shopping", "travel", "other"] as const) assert.ok(sum.monthly[kind] > 0, kind);
      assert.deepEqual(sum.recurring.map((r) => r.kind).sort(), ["bill", "bill", "bill", "bill", "loan", "sub", "sub", "sub", "sub", "sub", "sub", "sub"]);
      assert.ok(sum.recurring.every((r) => r.sure));
    });
  }

  it("the last month carries one purchase twice, the same day and the same sum, and comes under the month before", () => {
    const { txs } = readRows(sampleGrid("2026-12-05"));
    const last = txs.filter((t) => t.date.startsWith("2026-11"));
    const seen = new Map<string, number>();
    for (const t of last) seen.set(`${t.date}|${t.name}|${t.amount}`, (seen.get(`${t.date}|${t.name}|${t.amount}`) ?? 0) + 1);
    assert.deepEqual([...seen.values()].filter((n) => n > 1), [2]);
    // His shopping alone (what repeats is the same every month): the month «صرفي» opens on is not the dearest.
    const sums = (ym: string) => txs.filter((t) => t.date.startsWith(ym)).reduce((sum, t) => sum + t.amount, 0);
    assert.ok(sums("2026-11") < sums("2026-10"));
    // The ring on «لوحتي» says 8,138: 8,000 of purchases and the 137.50 instalment. The subscriptions and the bills, 1,810.44 a
    // month, are counted in «الاشتراكات» and stand outside it.
    assert.equal(Math.round((sums("2026-11") - 1810.44) * 100) / 100, 8137.5);
  });
});

describe("this month so far, with the statement for trying", () => {
  it("has purchases from the month's first days up to today, all read, none after today", async () => {
    const { sampleNowGrid } = await import("./statement-sample");
    for (const today of ["2026-12-01", "2026-12-06", "2027-02-28"]) {
      const read = readRows(sampleNowGrid(today));
      assert.equal(read.unread, 0);
      assert.ok(read.txs.length >= 1, today);
      assert.ok(read.txs.every((t) => t.date.slice(0, 7) === today.slice(0, 7) && t.date <= today), today);
    }
  });
});
