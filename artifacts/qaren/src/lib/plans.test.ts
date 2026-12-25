import test from "node:test";
import assert from "node:assert/strict";
import { capFromCut, cleanPlans, planRows, planSummary, suggestCut } from "./plans";

const KEYS = ["groceries", "dining", "fuel", "shopping", "bills", "other"];

test("a goal to bring a kind down comes to its ceiling in whole riyals", () => {
  assert.equal(capFromCut(1240, 20), 992);
  assert.equal(capFromCut(1000, 10), 900);
  assert.equal(capFromCut(0, 20), null);
  assert.equal(capFromCut(1000, 0), null);
  assert.equal(capFromCut(1000, 95), null);
});

test("only plans the page can use are read back from the device", () => {
  const kept = cleanPlans({ dining: { kind: "cut", cap: 992, base: 1240, pct: 20 }, fuel: { kind: "cap", cap: "500" }, shopping: { cap: -4 }, unknown: { cap: 9 }, other: "x" }, KEYS);
  assert.deepEqual(kept, { dining: { kind: "cut", cap: 992, base: 1240, pct: 20 }, fuel: { kind: "cap", cap: 500 } });
  assert.deepEqual(cleanPlans(null, KEYS), {});
});

test("rows with a plan come first, the one furthest over its ceiling at the top; the rest by spending", () => {
  const rows = planRows({ groceries: 1450, dining: 1180, fuel: 420, shopping: 760, other: 0 }, { groceries: { kind: "cap", cap: 1600 }, dining: { kind: "cap", cap: 900 }, fuel: { kind: "cap", cap: 500 } }, KEYS);
  assert.deepEqual(rows.map((row) => row.key), ["dining", "groceries", "fuel", "shopping"]);
  assert.deepEqual(rows.map((row) => row.state), ["over", "near", "ok", null]);
  assert.equal(rows[0].left, -280);
  assert.equal(rows[1].left, 150);
});

test("a kind he does not spend on is shown only when it has a plan", () => {
  const rows = planRows({ other: 0 }, { other: { kind: "cap", cap: 200 } }, KEYS);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].state, "ok");
});

test("the plan in one line: ceilings together, spending under them, how many are over, what the goals save", () => {
  const rows = planRows({ groceries: 1450, dining: 1180, shopping: 760 }, { groceries: { kind: "cap", cap: 1600 }, dining: { kind: "cut", cap: 944, base: 1180, pct: 20 } }, KEYS);
  assert.deepEqual(planSummary(rows), { planned: 2, caps: 2544, spent: 2630, left: -86, over: 0, saving: 236 });
  // a goal not reached yet is where he started, not a ceiling he broke
  assert.equal(rows.find((row) => row.key === "dining")?.state, "goal");
  assert.deepEqual(planSummary(planRows({ shopping: 760 }, {}, KEYS)), { planned: 0, caps: 0, spent: 0, left: 0, over: 0, saving: 0 });
});

test("the suggested goal: the kind he spends most on that has no plan, down by ten per cent, never a bill", () => {
  const spend = { groceries: 1450, dining: 1180, bills: 2000, fuel: 420 };
  assert.deepEqual(suggestCut(spend, {}, KEYS), { key: "groceries", pct: 10, base: 1450, cap: 1305, saving: 145 });
  assert.equal(suggestCut(spend, { groceries: { kind: "cap", cap: 1600 } }, KEYS)?.key, "dining");
  assert.equal(suggestCut({ bills: 900 }, {}, KEYS), null);
  assert.equal(suggestCut({}, {}, KEYS), null);
});
