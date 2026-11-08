import assert from "node:assert/strict";
import test from "node:test";
import { CATEGORY_MAX, SALARY_MAX } from "./spending";
import { WALLET_DEFAULTS, parseWalletLink, serializeWalletLink } from "./wallet-link";

test("a partial shared link restores the given figures and keeps the planner defaults for the rest", () => {
  const state = parseWalletLink("?salary=20000&dining=3000&size=two");
  assert.equal(state.salary, 20000);
  assert.equal(state.spend.dining, 3000);
  assert.equal(state.spend.travel, WALLET_DEFAULTS.spend.travel);
  assert.equal(state.spend.international, WALLET_DEFAULTS.spend.international);
  assert.equal(state.size, "two");
});

test("an empty or absent query string is exactly the planner's starting point", () => {
  assert.deepEqual(parseWalletLink(""), WALLET_DEFAULTS);
  assert.deepEqual(parseWalletLink("?utm_source=share"), WALLET_DEFAULTS);
  // The defaults object is never shared by reference, so later edits cannot leak into it.
  assert.notEqual(parseWalletLink("").spend, WALLET_DEFAULTS.spend);
});

test("hand-edited values are clamped to the slider ranges or fall back to the defaults", () => {
  const state = parseWalletLink("salary=999999&dining=-50&fuel=abc&groceries=1234.6&online=&size=five");
  assert.equal(state.salary, SALARY_MAX);
  assert.equal(state.spend.dining, 0);
  assert.equal(state.spend.fuel, WALLET_DEFAULTS.spend.fuel);
  assert.equal(state.spend.groceries, 1235);
  assert.equal(state.spend.online, WALLET_DEFAULTS.spend.online);
  assert.equal(state.size, WALLET_DEFAULTS.size);
  assert.equal(parseWalletLink("shopping=50000").spend.shopping, CATEGORY_MAX);
});

test("serialize writes the whole wallet and round-trips through parse", () => {
  const state = {
    salary: 22000,
    spend: { dining: 2500, travel: 800, groceries: 2000, fuel: 600, online: 1200, shopping: 900, international: 300, other: 400 },
    size: "three" as const,
  };
  const query = serializeWalletLink(state);
  assert.equal(
    query,
    "salary=22000&dining=2500&travel=800&groceries=2000&fuel=600&online=1200&shopping=900&international=300&other=400&size=three",
  );
  assert.deepEqual(parseWalletLink(`?${query}`), state);
  assert.deepEqual(parseWalletLink(serializeWalletLink(WALLET_DEFAULTS)), WALLET_DEFAULTS);
});
