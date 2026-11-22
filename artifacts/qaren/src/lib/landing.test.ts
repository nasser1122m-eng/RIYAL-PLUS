import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { beginVisit, visitBegun } from "./landing";

describe("«يهبط على حصادي» once a visit", () => {
  it("a visit has not begun until its first page is shown, and stays begun after", () => {
    // No window here, as in a browser that refuses storage: the visit is kept in memory.
    assert.equal(visitBegun(), false);
    beginVisit();
    assert.equal(visitBegun(), true);
    beginVisit();
    assert.equal(visitBegun(), true);
  });

  it("a tab that already holds the visit reads it from its own storage", async () => {
    const store = new Map<string, string>();
    (globalThis as { window?: unknown }).window = { sessionStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) } };
    try {
      // A fresh copy of the module, as a refresh gives: its memory is empty.
      const fresh = (await import(`./landing.ts?refresh=${Date.now()}`)) as typeof import("./landing");
      assert.equal(fresh.visitBegun(), false);
      fresh.beginVisit();
      assert.equal(store.get("rp-landed"), "1");
      const again = (await import(`./landing.ts?refresh=${Date.now() + 1}`)) as typeof import("./landing");
      assert.equal(again.visitBegun(), true);
    } finally {
      delete (globalThis as { window?: unknown }).window;
    }
  });
});
