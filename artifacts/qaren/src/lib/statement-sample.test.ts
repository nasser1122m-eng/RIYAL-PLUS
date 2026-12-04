/**
 * The statement for trying (4 Dec 2026): it must read like a real one, in full, whatever the day.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { sampleGrid } from "./statement-sample";
import { lastMonths, readRows, summarize } from "./statement";

describe("the statement for trying", () => {
  for (const today of ["2026-12-04", "2027-01-31", "2027-03-01"]) {
    it(`reads in full on ${today}: three months, every shop placed, the six payments that repeat`, () => {
      const read = readRows(sampleGrid(today));
      assert.equal(read.unread, 0);
      assert.equal(read.ignored, 0);
      assert.ok(read.txs.length >= 70);
      assert.ok(read.txs.every((t) => t.date < today), "all before today");
      const span = lastMonths(read.txs, 3);
      const sum = summarize(span.txs, {}, [], { months: span.months, verdicts: {} });
      assert.equal(sum.unknown, 0);
      for (const kind of ["dining", "groceries", "fuel", "online", "shopping"] as const) assert.ok(sum.monthly[kind] > 0, kind);
      assert.deepEqual(sum.recurring.map((r) => r.kind).sort(), ["bill", "loan", "sub", "sub", "sub", "sub"]);
      assert.ok(sum.recurring.every((r) => r.sure));
    });
  }
});
