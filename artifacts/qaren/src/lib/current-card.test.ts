import assert from "node:assert/strict";
import test from "node:test";
import { DEFAULT_SALARY, DEFAULT_SPEND } from "./spending";
import { WALLET_DEFAULTS, parseWalletLink } from "./wallet-link";
import { gapBucket, parseCurrentCardLink, serializeCurrentCardLink } from "./current-card";

test("best-card, the wallet and the current-card check start from one default spending", () => {
  assert.equal(WALLET_DEFAULTS.salary, DEFAULT_SALARY);
  assert.deepEqual(WALLET_DEFAULTS.spend, DEFAULT_SPEND);
  // best-card parses its link with the wallet defaults.
  assert.deepEqual(parseWalletLink("").spend, DEFAULT_SPEND);
  const fresh = parseCurrentCardLink("");
  assert.equal(fresh.cardSlug, null);
  assert.equal(fresh.salary, DEFAULT_SALARY);
  assert.deepEqual(fresh.spend, DEFAULT_SPEND);
});

test("a shared check link restores the card and the spending, and round-trips", () => {
  const state = parseCurrentCardLink("?card=alrajhi-visa-1&salary=22000&dining=3000&international=500");
  assert.equal(state.cardSlug, "alrajhi-visa-1");
  assert.equal(state.salary, 22000);
  assert.equal(state.spend.dining, 3000);
  assert.equal(state.spend.international, 500);
  assert.equal(state.spend.groceries, DEFAULT_SPEND.groceries);
  const query = serializeCurrentCardLink(state);
  assert.match(query, /^card=alrajhi-visa-1&salary=22000&dining=3000&/);
  assert.deepEqual(parseCurrentCardLink(`?${query}`), state);
  assert.equal(parseCurrentCardLink("?card=<script>").cardSlug, null);
  // A card page link compares with that card; comparing a card with itself is dropped.
  const vs = parseCurrentCardLink("?vs=snb-platinum");
  assert.equal(vs.vsSlug, "snb-platinum");
  assert.equal(vs.cardSlug, null);
  assert.equal(parseCurrentCardLink("?card=a&vs=a").vsSlug, null);
  assert.match(serializeCurrentCardLink({ ...state, vsSlug: "snb-platinum" }), /^card=alrajhi-visa-1&vs=snb-platinum&salary=/);
  assert.ok(!serializeCurrentCardLink({ ...state, cardSlug: null }).includes("card="));
});

test("analytics get a gap bucket, never the amount", () => {
  assert.equal(gapBucket("best", 0), "best");
  assert.equal(gapBucket("close", 80), "close");
  assert.equal(gapBucket("gap", 120), "under_500");
  assert.equal(gapBucket("gap", 500), "500_1000");
  assert.equal(gapBucket("gap", 1999), "1000_2000");
  assert.equal(gapBucket("gap", 5000), "2000_plus");
  assert.equal(gapBucket("unvalued", null), "unvalued");
  assert.equal(gapBucket("no_best", null), "no_best");
});
