import assert from "node:assert/strict";
import test from "node:test";
import { PAY_DEFAULT_AMOUNT, parsePayLink, parseStoredCards, payHref, serializePayLink } from "./where-to-pay";

test("a store link restores the store, amount and online choice; a store wins over a category", () => {
  assert.deepEqual(parsePayLink("?store=jahez&amount=150&online=1"), { target: { kind: "store", slug: "jahez" }, amount: 150, online: true, addCard: null });
  assert.deepEqual(parsePayLink("?store=noon&category=dining").target, { kind: "store", slug: "noon" });
});

test("a category link ignores the online flag and unknown categories are not guessed", () => {
  assert.deepEqual(parsePayLink("?category=dining&online=1"), { target: { kind: "category", category: "dining" }, amount: PAY_DEFAULT_AMOUNT, online: false, addCard: null });
  assert.equal(parsePayLink("?category=gold").target, null);
  assert.equal(parsePayLink("?store=<script>").target, null);
});

test("out-of-range amounts fall back to the default", () => {
  assert.equal(parsePayLink("?amount=0").amount, PAY_DEFAULT_AMOUNT);
  assert.equal(parsePayLink("?amount=abc").amount, PAY_DEFAULT_AMOUNT);
  assert.equal(parsePayLink("?amount=2000000").amount, PAY_DEFAULT_AMOUNT);
  assert.equal(parsePayLink("?amount=99.999").amount, 100);
});

test("serialising round-trips and drops defaults, and Arabic slugs survive", () => {
  const state = { target: { kind: "store" as const, slug: "متجر-عربي" }, amount: 500, online: true };
  assert.deepEqual(parsePayLink(`?${serializePayLink(state)}`), { ...state, addCard: null });
  assert.equal(serializePayLink({ target: null, amount: PAY_DEFAULT_AMOUNT, online: false }), "");
  assert.equal(payHref({ kind: "category", category: "fuel" }), "/where-to-pay?category=fuel");
  assert.equal(payHref({ kind: "store", slug: "noon" }), "/where-to-pay?store=noon");
});

test("a card page link adds that card once and is not written back into the address", () => {
  const state = parsePayLink("?add=12&store=noon");
  assert.equal(state.addCard, 12);
  assert.equal(serializePayLink(state), "store=noon");
  assert.equal(parsePayLink("?add=-4").addCard, null);
  assert.equal(payHref(null, 12), "/where-to-pay?add=12");
});

test("stored card ids are de-duplicated positive integers and bad storage is ignored", () => {
  assert.deepEqual(parseStoredCards("[3,3,\"x\",-1,2.5,7]"), [3, 7]);
  assert.deepEqual(parseStoredCards("{not json"), []);
  assert.deepEqual(parseStoredCards("{\"a\":1}"), []);
  assert.deepEqual(parseStoredCards(null), []);
});
