import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { cleanViaName, isViaStore } from "../src/lib/via-names";

describe("the count of subscriptions named by hand: only a plain name is counted", () => {
  it("one spelling for one name", () => {
    assert.equal(cleanViaName("  ChatGPT   Plus "), "chatgpt plus");
    assert.equal(cleanViaName("chatgpt plus"), "chatgpt plus");
    assert.equal(cleanViaName("Snapchat+"), "snapchat+");
    assert.equal(cleanViaName("تطبيق   تخزين"), "تطبيق تخزين");
  });
  it("nothing that could be a number of his is kept", () => {
    assert.equal(cleanViaName("اشتراك 0551234567"), "اشتراك");
    assert.equal(cleanViaName("card 4111111111111111"), "card");
    assert.equal(cleanViaName("x@y.com <b>"), "x y.com b");
    assert.equal(cleanViaName("12345"), null);
    assert.equal(cleanViaName("7"), null);
    assert.equal(cleanViaName(""), null);
    assert.equal(cleanViaName(null), null);
    assert.equal(cleanViaName({ name: "x" }), null);
  });
  it("forty letters at most", () => {
    assert.equal(cleanViaName("a".repeat(90))!.length, 40);
  });
  it("only the stores the sheet asks about", () => {
    assert.equal(isViaStore("apple"), true);
    assert.equal(isViaStore("google"), true);
    assert.equal(isViaStore("stc"), false);
    assert.equal(isViaStore(undefined), false);
  });
});
