// «ناوي أشترك»: the published plans that cover what he needs, the cheapest a month first (lib/new-commitment.ts).
import assert from "node:assert/strict";
import test from "node:test";
import { NEEDS, NEW_KINDS, newOptions } from "./new-commitment";
import { MOBILE_PLANS, NET_PLANS } from "./subs-catalog";

const TODAY = "2026-12-29";
const ascending = (rows: { monthly: number }[]) => rows.every((row, i) => i === 0 || rows[i - 1]!.monthly <= row.monthly);

test("every kind he can compare has plans, the cheapest a month first, each with its page and the day it was read", () => {
  for (const kind of NEW_KINDS) {
    const rows = newOptions(kind, NEEDS[kind]?.start ?? null, TODAY);
    assert.ok(rows.length > 0, kind);
    assert.ok(ascending(rows), kind);
    for (const row of rows) {
      assert.ok(row.monthly > 0, row.key);
      assert.match(row.source, /^https:\/\//, row.key);
      assert.match(row.readOn, /^\d{4}-\d{2}-\d{2}$/, row.key);
      assert.ok(row.titleAr.length > 1 && row.payAr.includes("ر.س"), row.key);
    }
    assert.equal(new Set(rows.map((row) => row.key)).size, rows.length, kind);
  }
});

test("a phone line: only plans with at least the internet he asked for", () => {
  for (const need of ["10", "30", "60"]) {
    for (const row of newOptions("mobile", need, TODAY, 99)) {
      const plan = MOBILE_PLANS.find((p) => `m:${p.id}` === row.key)!;
      assert.ok(plan.dataGb == null || plan.dataGb >= Number(need), `${row.key} for ${need}`);
    }
  }
  const all = newOptions("mobile", "all", TODAY, 99);
  assert.ok(all.length > 0);
  assert.ok(all.every((row) => MOBILE_PLANS.find((p) => `m:${p.id}` === row.key)!.dataGb == null));
  // Asking for more never brings a cheaper first plan.
  assert.ok(newOptions("mobile", "60", TODAY)[0]!.monthly >= newOptions("mobile", "10", TODAY)[0]!.monthly);
});

test("home internet: only plans at least as fast as he asked for", () => {
  for (const need of ["100", "200", "500", "1000"]) {
    const rows = newOptions("internet", need, TODAY, 99);
    assert.ok(rows.length > 0, need);
    assert.ok(rows.every((row) => NET_PLANS.find((p) => `n:${p.id}` === row.key)!.mbps >= Number(need)), need);
  }
});

test("each plan names the commitment it is added as", () => {
  assert.ok(newOptions("mobile", "30", TODAY).every((row) => row.choice === row.key));
  assert.ok(newOptions("video", null, TODAY).every((row) => /^s:[a-z0-9-]+:/.test(row.choice)));
  assert.ok(newOptions("gym", null, TODAY).every((row) => row.choice === "b:gym"));
  assert.ok(newOptions("help", null, TODAY).every((row) => row.choice === "b:help"));
});

test("the list is cut to what the page shows", () => {
  assert.ok(newOptions("mobile", "10", TODAY).length <= 8);
  assert.equal(newOptions("mobile", "10", TODAY, 3).length, 3);
});
