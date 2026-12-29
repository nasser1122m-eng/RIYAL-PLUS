// A figure that moves on the page (lib/count.ts): it stays between its two ends, whatever the clock reads.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { countAt, progress, settle, shareOf } from "./count";

describe("a figure that moves", () => {
  it("starts at the start and ends at the end", () => {
    assert.equal(countAt(0, 3684, 0), 0);
    assert.equal(countAt(0, 3684, 1), 3684);
    assert.equal(countAt(4506, 582, 0), 4506);
    assert.equal(countAt(4506, 582, 1), 582);
  });

  it("never shows a figure outside its two ends, even when the clock reads earlier than the start", () => {
    // The live site, 29 Dec 2026: «-905» for a frame before 3,684.
    const early = progress(1000, 1016.7, 1600);
    assert.equal(early, 0);
    assert.equal(countAt(0, 3684, early), 0);
    for (const t of [-5, -0.01, 0, 0.3, 0.999, 1, 1.2, 40, Number.NaN]) {
      const up = countAt(0, 3684, t);
      assert.ok(up >= 0 && up <= 3684, `up ${t} → ${up}`);
      const down = countAt(4506, 582, t);
      assert.ok(down >= 582 && down <= 4506, `down ${t} → ${down}`);
    }
  });

  it("only moves toward the end", () => {
    let last = 0;
    for (let t = 0; t <= 1.0001; t += 0.05) {
      const at = countAt(0, 3924, t);
      assert.ok(at >= last);
      last = at;
    }
    assert.equal(last, 3924);
  });

  it("is done at once when there is no time to move in", () => {
    assert.equal(progress(10, 10, 0), 1);
    assert.equal(progress(10, 10, -5), 1);
    assert.equal(settle(2), 1);
    assert.equal(settle(-2), 0);
  });

  it("reads a share of the whole as a width", () => {
    assert.equal(shareOf(0, 4506), 0);
    assert.equal(shareOf(3924, 4506), 87);
    assert.equal(shareOf(5000, 4506), 100);
    assert.equal(shareOf(10, 0), 0);
  });
});
