// «رجع لك»: the steps he said he took, and what they come to in a year (lib/gains.ts).
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { cleanCardSwitch, gainsOf, savedOf } from "./gains";

describe("what he got back", () => {
  it("reads the cards he took only when the record can be used", () => {
    assert.deepEqual(cleanCardSwitch({ on: "2026-12-29T03:00:00.000Z", year: 3924.4, from: ["a"], to: ["b", "c"] }), { on: "2026-12-29", year: 3924, from: ["a"], to: ["b", "c"] });
    assert.equal(cleanCardSwitch({ on: "2026-12-29", year: 0, to: ["b"] }), null);
    assert.equal(cleanCardSwitch({ on: "soon", year: 100, to: ["b"] }), null);
    assert.equal(cleanCardSwitch({ on: "2026-12-29", year: 100, to: [] }), null);
    assert.equal(cleanCardSwitch(null), null);
  });

  it("counts a moved commitment at the saving kept with it, or the one its note carries", () => {
    assert.equal(savedOf({ id: "1", name: "x", status: "switched", saved_year: 582 }), 582);
    assert.equal(savedOf({ id: "1", name: "x", status: "switched", notes: "انتقلت إلى GO · توفير 582 ر.س بالسنة" }), 582);
    assert.equal(savedOf({ id: "1", name: "x", status: "active", saved_year: 582 }), 0);
    assert.equal(savedOf({ id: "1", name: "x", status: "switched" }), 0);
  });

  it("adds the steps up, the biggest first", () => {
    const got = gainsOf({ on: "2026-12-29", year: 3924, from: [], to: ["b"] }, [
      { id: "1", name: "stc بيتي فايبر", status: "switched", saved_year: 582, switched_on: "2026-12-29", switched_to: "GO فايبر 300" },
      { id: "2", name: "Netflix", status: "active" },
    ]);
    assert.equal(got.year, 4506);
    assert.deepEqual(got.rows.map((row) => row.key), ["cards", "sub:1"]);
    assert.equal(got.rows[1]!.titleAr, "stc بيتي فايبر ← GO فايبر 300");
  });

  it("is empty for someone who took no step", () => {
    assert.deepEqual(gainsOf(undefined, []), { rows: [], year: 0 });
  });
});
