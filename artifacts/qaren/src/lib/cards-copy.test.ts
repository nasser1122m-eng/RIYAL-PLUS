// 30 Dec 2026: the cards list also ships inside the site (app/data/cards-copy.json), and «الرئيسية», «البطاقات»
// and the end of the start are drawn from it whenever the server does not answer. A copy that is cut short, or that
// points at pictures the site does not hold, would break those pages on the one day they depend on it.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { join } from "node:path";
import copy from "../app/data/cards-copy.json";

// The tests are bundled into a folder inside the app before they run (scripts/run-qaren-lib-tests.mjs); run
// straight from the repository they start one or two folders higher.
const here = typeof __dirname === "string" ? __dirname : process.cwd();
const PUBLIC = [join(here, "..", "public"), join(process.cwd(), "public"), join(process.cwd(), "artifacts", "qaren", "public")].find((dir) => existsSync(dir));

type Card = Record<string, unknown> & { slug: string; imageUrl?: string | null; bank?: Record<string, unknown> | null };
const cards = (copy as { cards: Card[] }).cards;

describe("the copy of the cards list inside the site", () => {
  it("says the day it was taken", () => {
    assert.match(String((copy as { takenOn: string }).takenOn), /^\d{4}-\d{2}-\d{2}$/);
  });

  it("holds the whole list, each card once", () => {
    assert.ok(cards.length >= 150, `only ${cards.length} cards`);
    assert.equal(new Set(cards.map((card) => card.slug)).size, cards.length);
    assert.equal(new Set(cards.map((card) => card.id)).size, cards.length);
  });

  it("gives every card what the pages read from it", () => {
    for (const card of cards) {
      assert.ok(card.id != null && card.slug && card.nameAr, `a card without id, slug or name: ${card.slug}`);
      assert.ok(card.bank && (card.bank.nameAr || card.bank.shortNameAr), `no bank on ${card.slug}`);
      assert.equal(card.status, "active", `${card.slug} is not an active card`);
      assert.ok(card.earnRates == null || typeof card.earnRates === "object", `rates of ${card.slug}`);
    }
  });

  it("points only at pictures the site holds", () => {
    assert.ok(PUBLIC, "the site's public folder was not found");
    const missing = cards.filter((card) => card.imageUrl && !existsSync(join(PUBLIC as string, String(card.imageUrl).split("?")[0]))).map((card) => card.slug);
    assert.deepEqual(missing, []);
  });
});
