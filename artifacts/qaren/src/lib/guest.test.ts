import { afterEach, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import { guestStartsOver, guestStatementKept, markSignedIn, noteGuestStatement, startGuestVisit } from "./guest";

/**
 * A visitor without an account (lib/guest.ts): his try is his wallet's answers, and, since 29 Nov 2026, what his
 * statement filled in «التزاماتي» and «صرفي». It goes when a new visit starts or he starts again from the home page;
 * a member's own work in those two is never touched.
 */
const store = new Map<string, string>();
const visit = new Map<string, string>();
const area = (m: Map<string, string>) => ({ getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) });

beforeEach(() => {
  store.clear();
  visit.clear();
  (globalThis as { window?: unknown }).window = { localStorage: area(store), sessionStorage: area(visit), location: { hostname: "www.riyalplus.org" } };
});
afterEach(() => {
  delete (globalThis as { window?: unknown }).window;
});

const fillByStatement = () => {
  store.set("rp-commitments", JSON.stringify({ v: 1, items: [{ id: "a" }] }));
  store.set("rp-commitments-at", "10");
  store.set("rp-commitments-unsent", "1");
  store.set("rp-daily", JSON.stringify({ v: 1, set: true }));
  store.set("rp-daily-at", "10");
};

describe("a visitor's statement is part of his try", () => {
  it("a new visit clears what his statement filled, with his wallet's answers", () => {
    markSignedIn(false); // the sign-in service has answered here: he is a visitor
    store.set("rp-my-wallet", "{}");
    store.set("rp-my-wallet-asked", "1");
    fillByStatement();
    noteGuestStatement();
    assert.equal(guestStatementKept(), true);
    startGuestVisit();
    for (const key of ["rp-my-wallet", "rp-my-wallet-asked", "rp-commitments", "rp-commitments-at", "rp-commitments-unsent", "rp-daily", "rp-daily-at", "rp-guest-statement"]) assert.equal(store.has(key), false, key);
    assert.equal(guestStatementKept(), false);
  });

  it("within the visit it stays: a refresh, or coming back from the sign-up page", () => {
    markSignedIn(false);
    startGuestVisit();
    fillByStatement();
    noteGuestStatement();
    startGuestVisit(); // the same tab again
    assert.equal(store.has("rp-commitments"), true);
    assert.equal(guestStatementKept(), true);
  });

  it("starting again from the home page clears it too", () => {
    markSignedIn(false);
    fillByStatement();
    noteGuestStatement();
    guestStartsOver();
    assert.equal(store.has("rp-commitments"), false);
    assert.equal(store.has("rp-daily"), false);
  });

  it("what was kept there before him is never cleared: the mark is not set by the try itself", () => {
    markSignedIn(false);
    fillByStatement(); // a member's unsent work, left for his next sign-in
    store.set("rp-my-wallet-asked", "1");
    guestStartsOver();
    assert.equal(store.has("rp-commitments"), true);
    assert.equal(store.has("rp-commitments-unsent"), true);
    assert.equal(store.has("rp-daily"), true);
    assert.equal(store.has("rp-my-wallet-asked"), false);
  });

  it("when he signs in they are his account's: the mark goes, and nothing of his is cleared after", () => {
    markSignedIn(false);
    fillByStatement();
    noteGuestStatement();
    markSignedIn(true);
    assert.equal(guestStatementKept(), false);
    visit.clear(); // a new tab
    startGuestVisit();
    guestStartsOver();
    assert.equal(store.has("rp-commitments"), true);
    assert.equal(store.has("rp-daily"), true);
  });

  it("a signed-in member's statement is never marked", () => {
    markSignedIn(true);
    fillByStatement();
    noteGuestStatement();
    assert.equal(guestStatementKept(), false);
  });
});
