import assert from "node:assert/strict";
import test from "node:test";
import { placeCategory, storeMatches } from "./pay-here";

test("a shop's name is read as its kind of spending, with or without «ال» and with either spelling", () => {
  assert.equal(placeCategory("بنده"), "groceries");
  assert.equal(placeCategory("بندة"), "groceries");
  assert.equal(placeCategory("الدانوب"), "groceries");
  assert.equal(placeCategory("أسواق العثيم"), "groceries");
  assert.equal(placeCategory("Panda"), "groceries");
  assert.equal(placeCategory("ساسكو"), "fuel");
  assert.equal(placeCategory("محطة بنزين"), "fuel");
  assert.equal(placeCategory("ستاربكس"), "dining");
  assert.equal(placeCategory("مطعم"), "dining");
  assert.equal(placeCategory("هنقرستيشن"), "online");
  assert.equal(placeCategory("جرير"), "shopping");
  assert.equal(placeCategory("فندق"), "travel");
  assert.equal(placeCategory("الكترونيات"), "shopping");
});

test("it reads while he is still typing, and only when one kind fits", () => {
  assert.equal(placeCategory("بند"), "groceries");
  assert.equal(placeCategory("ستار"), "dining");
  assert.equal(placeCategory("ب"), null);
  // «م» starts names in several kinds, and so does «مط» versus nothing else: one letter is never enough.
  assert.equal(placeCategory("م"), null);
});

test("spending outside the kingdom is its own kind, and «برا» alone is not", () => {
  assert.equal(placeCategory("برا السعودية"), "international");
  assert.equal(placeCategory("خارج المملكة"), "international");
  assert.equal(placeCategory("برا"), null);
});

test("an unknown place is not guessed, and a word inside another word does not count", () => {
  assert.equal(placeCategory("صيدلية"), null);
  assert.equal(placeCategory("تمويل"), null);
  assert.equal(placeCategory(""), null);
});

test("a store is found by its Arabic name or its address", () => {
  assert.equal(storeMatches("نون", "نون", "noon"), true);
  assert.equal(storeMatches("noon", "نون", "noon"), true);
  assert.equal(storeMatches("بوكي", "بوكينج", "booking"), true);
  assert.equal(storeMatches("قولدن", "قولدن سنت", "golden-scent"), true);
  assert.equal(storeMatches("ن", "نون", "noon"), false);
  assert.equal(storeMatches("جرير", "نون", "noon"), false);
});
