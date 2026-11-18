import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { cleanSource } from "./analytics";

describe("the landing link's source (release A3)", () => {
  it("keeps short source names, in lower case", () => {
    assert.equal(cleanSource("x"), "x");
    assert.equal(cleanSource("TT"), "tt");
    assert.equal(cleanSource(" wa "), "wa");
    assert.equal(cleanSource("ig_story-2"), "ig_story-2");
  });

  it("drops anything that isn't a plain short name", () => {
    assert.equal(cleanSource(null), null);
    assert.equal(cleanSource(undefined), null);
    assert.equal(cleanSource(""), null);
    assert.equal(cleanSource("a b"), null);
    assert.equal(cleanSource("<script>"), null);
    assert.equal(cleanSource("ريال"), null);
    assert.equal(cleanSource("x".repeat(25)), null);
    assert.equal(cleanSource("someone@example.com"), null);
  });
});
