// The sums behind «مستشار البطاقات» (app/lib/cards-engine.js), held to the rules the review of 23 Dec 2026 found
// them breaking: the same cards must pay the same whatever order they come in, a kind must not sit on a card
// that has reached its cap while another card would pay for it, and a card's own terms must be counted.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
// @ts-expect-error the engine is plain JavaScript
import { PLACE_KEYS, allocate, feesMonthly, payGuide, suggestWallet } from "../app/lib/cards-engine.js";
// @ts-expect-error plain JavaScript
import { CARD_TERMS } from "../app/lib/card-terms.js";

const KEYS = ["groceries", "dining", "fuel", "online", "shopping", "travel", "international", "subscriptions", "bills", "other"] as const;
type Rates = Partial<Record<(typeof KEYS)[number], number>>;
const card = (slug: string, rates: Rates | number, fee = 0, extra: Record<string, unknown> = {}) => ({
  slug,
  name: slug,
  annual_fee: fee,
  riyal_known: true,
  reward_kind: "cashback",
  card_type: "credit",
  ...Object.fromEntries(KEYS.map((key) => [`reward_${key}`, typeof rates === "number" ? rates : rates[key] ?? 0])),
  ...extra,
});
const spend = (parts: Rates) => Object.fromEntries(KEYS.map((key) => [key, parts[key] ?? 0]));
// To the halala: the sums are floating-point, and a capped total can sit a hair under its cap.
const total = (cards: unknown[], monthly: Record<string, number>, caps: Record<string, number> = {}) => Math.round(allocate(cards, monthly, caps).total * 100) / 100;

describe("the cards engine: where each kind goes", () => {
  const capped = card("capped-high", 2); // 2% on everything, 500 a month at most
  const plain = card("plain-low", 1.5); // 1.5% on everything, no cap
  const caps = { "capped-high": 500 };
  const monthly = spend({ groceries: 20000, dining: 15000, travel: 15000, other: 10000 });

  it("a kind leaves a card that has reached its cap when another card pays for it", () => {
    // By rate alone everything would sit on the 2% card and stop at 500. Moved, the wallet pays far more.
    assert.equal(total([capped], monthly, caps), 500);
    assert.ok(total([capped, plain], monthly, caps) > 500 + 0.015 * 35000 - 1);
  });

  it("the same cards pay the same whatever order they come in", () => {
    assert.equal(total([capped, plain], monthly, caps), total([plain, capped], monthly, caps));
  });

  it("adding a card never makes the wallet pay less", () => {
    assert.ok(total([capped, plain], monthly, caps) >= total([plain], monthly, caps));
    assert.ok(total([capped, plain], monthly, caps) >= total([capped], monthly, caps));
  });

  it("a row keeps what is really paid, and the rows add up to the total", () => {
    const got = allocate([capped, plain], spend({ groceries: 333, dining: 777, other: 111 }), caps);
    assert.ok(Math.abs(got.rows.reduce((sum: number, row: { gain: number }) => sum + row.gain, 0) - got.total) < 1e-9);
    assert.ok(got.rows.some((row: { gain: number }) => !Number.isInteger(row.gain)));
  });

  it("a card with no riyal figure is left out, and no spending means no rows", () => {
    assert.deepEqual(allocate([card("miles", 3, 0, { riyal_known: false })], monthly, {}), { rows: [], total: 0, capped: [] });
    assert.deepEqual(allocate([plain], spend({}), {}), { rows: [], total: 0, capped: [] });
  });
});

describe("the cards engine: the terms read from the banks' pages", () => {
  const saib = card("saib-platinum-cashback", { dining: 3, groceries: 3, fuel: 3, international: 1.5, online: 0.5, shopping: 0.5, travel: 0.5, other: 0.5 }, 399);
  it("SAIB Platinum Cashback: nothing under 3,000 a month, then 3%, 5% and 10% by what is spent, each kind to its cap", () => {
    assert.equal(total([saib], spend({ groceries: 2900 })), 0);
    assert.equal(total([saib], spend({ groceries: 3000 })), 90);
    // It was counted at a flat 3% with no cap: 1,800 a month on 60,000 of groceries. The bank pays 100.
    assert.equal(total([saib], spend({ groceries: 60000 })), 100);
    assert.equal(total([saib], spend({ groceries: 6000, dining: 6000, fuel: 3000 })), 100 + 200 + 100);
  });

  it("Al Rajhi Signature Cashback Plus: 200 a month a kind, 500 on the card", () => {
    const rajhi = card("alrajhi-signature-cashback-plus", { dining: 10, groceries: 5, international: 2, online: 0.5, other: 0.5 }, 450);
    assert.equal(total([rajhi], spend({ dining: 6000 }), { "alrajhi-signature-cashback-plus": 500 }), 200);
    assert.equal(total([rajhi], spend({ dining: 6000, groceries: 6000, international: 20000 }), { "alrajhi-signature-cashback-plus": 500 }), 500);
  });

  it("Mobily Pay Signature: 0.8% on groceries and restaurants, nothing on fuel and bills, 1.5% on the rest", () => {
    const mobily = card("mobilypay-signature-card", 1.5, 280);
    assert.equal(total([mobily], spend({ groceries: 1000 })), 8);
    assert.equal(total([mobily], spend({ fuel: 1000, bills: 1000 })), 0);
    assert.equal(total([mobily], spend({ online: 1000 })), 15);
    assert.equal(CARD_TERMS["mobilypay-signature-card"].fee, 322);
  });

  it("STC Bank: nothing on fuel and bills, and the fee with its VAT", () => {
    const stc = card("stcbank-visa-infinite", 1.5, 1000);
    assert.equal(total([stc], spend({ bills: 5000, fuel: 1000, groceries: 1000 })), 15);
    assert.equal(CARD_TERMS["stcbank-visa-infinite"].fee, 1150);
  });

  // 31 Dec 2026: read from the page texts saved with the reading of 23 Dec.
  it("SNB Cashback: the rate goes by the month's purchases on the card, to 200 a month, and nothing on bills", () => {
    const snb = card("snb-cashback", 0.5);
    const caps = { "snb-cashback": 200 };
    assert.equal(total([snb], spend({ groceries: 499 }), caps), 0);
    assert.equal(total([snb], spend({ groceries: 500 }), caps), 2.5);
    assert.equal(total([snb], spend({ groceries: 3000, dining: 1900 }), caps), 24.5); // 4,900 at 0.5%
    assert.equal(total([snb], spend({ groceries: 3000, dining: 2000 }), caps), 50); // 5,000 at 1%
    assert.equal(total([snb], spend({ groceries: 6000, dining: 3900 }), caps), 99); // 9,900 at 1%
    // The page's own example: 10,000 a month at 2% is the 200 cap.
    assert.equal(total([snb], spend({ groceries: 6000, dining: 4000 }), caps), 200);
    assert.equal(total([snb], spend({ groceries: 30000 }), caps), 200);
    assert.equal(total([snb], spend({ bills: 30000 }), caps), 0);
    // It was counted at a flat 0.5%: 60 a month on 12,000, where the bank pays 200.
    assert.deepEqual(CARD_TERMS["snb-uefa"].tiers, CARD_TERMS["snb-cashback"].tiers);
  });

  it("SNB Cashback Premium: 11% on fuel to 100, 5% on restaurants and groceries to 200 each, 0.7% on the rest", () => {
    const premium = card("snb-cashback-premium", { fuel: 11, dining: 5, groceries: 5, international: 2, online: 0.7, shopping: 0.7, travel: 0.7, subscriptions: 0.7, bills: 0.7, other: 0.7 }, 230);
    assert.equal(total([premium], spend({ fuel: 500 })), 55);
    assert.equal(total([premium], spend({ fuel: 2000 })), 100);
    assert.equal(total([premium], spend({ dining: 6000, groceries: 6000 })), 400);
    assert.equal(total([premium], spend({ other: 10000 })), 70);
    assert.equal(total([premium], spend({ international: 10000 })), 200);
    // No cap on the whole card: the caps are a kind's.
    assert.equal(total([premium], spend({ fuel: 2000, dining: 6000, groceries: 6000, other: 100000 })), 100 + 200 + 200 + 700);
  });

  it("every card whose terms were read names its bank's page and the day it was read", () => {
    for (const [slug, terms] of Object.entries(CARD_TERMS) as [string, { source: string; readOn: string; noteAr: string }][]) {
      assert.match(terms.source, /^https:\/\//, slug);
      assert.match(terms.readOn, /^2026-\d\d-\d\d$/, slug);
      assert.ok(terms.noteAr.length > 20, slug);
    }
    assert.equal(Object.keys(CARD_TERMS).length, 22);
  });
});

describe("the cards engine: a fee the bank does not publish", () => {
  // 31 Dec 2026, the owner: «Treat null as "not published", not zero».
  const monthly = spend({ groceries: 3000, dining: 2000, other: 2000 });
  const best = card("best-rate", 3, 0, { fee_known: false });
  const good = card("good-rate", 2, 0);
  const paid = card("paid-rate", 2.5, 120);

  it("is never suggested, though its rate is the highest", () => {
    assert.deepEqual(suggestWallet([best, good], monthly, {}).map((one: { slug: string }) => one.slug), ["good-rate"]);
    assert.deepEqual(suggestWallet([best], monthly, {}), []);
  });

  it("is not a card «بدون رسوم سنوية»", () => {
    assert.deepEqual(suggestWallet([best, good, paid], monthly, {}, "cashback", { free: true }).map((one: { slug: string }) => one.slug), ["good-rate"]);
  });

  it("and a company's card is not suggested to a person", () => {
    const company = card("company-card", 5, 0, { audience: "business" });
    assert.deepEqual(suggestWallet([company, good], monthly, {}).map((one: { slug: string }) => one.slug), ["good-rate"]);
  });
});

describe("the cards engine: the wallet it suggests", () => {
  const monthly = spend({ groceries: 4000, dining: 3000, travel: 3000, other: 2000 });
  const net = (list: unknown[], caps: Record<string, number> = {}) => total(list, monthly, caps) - feesMonthly(list);

  it("is never beaten by a single card, and each card in it earns its place", () => {
    const pool = [card("a", { groceries: 5 }, 300), card("b", { dining: 6 }, 0), card("c", 1, 0), card("d", 1.2, 600), card("e", { travel: 4, other: 1 }, 120)];
    const picked = suggestWallet(pool, monthly, {});
    assert.ok(picked.length >= 1 && picked.length <= 3);
    for (const one of pool) assert.ok(net(picked) >= net([one]) - 1e-9, one.slug);
    for (const one of picked) assert.ok(net(picked) >= net(picked.filter((x: unknown) => x !== one)) + 1 - 1e-9, one.slug);
  });

  it("finds a pair that pays more together than the best single card with any second", () => {
    // Alone, «all» is the best card. The best wallet has no place for it: the two specialists and a small third.
    const all = card("all", 2, 0);
    const pair1 = card("p1", { groceries: 6, dining: 6 }, 0);
    const pair2 = card("p2", { travel: 6, other: 6 }, 0);
    const picked = suggestWallet([all, pair1, pair2], monthly, {});
    assert.ok(picked.includes(pair1) && picked.includes(pair2));
    assert.ok(net(picked) >= 0.06 * 12000 - 1e-9);
  });

  it("suggests nothing when no card leaves him a riyal after its fee", () => {
    assert.deepEqual(suggestWallet([card("dear", 1, 5000)], monthly, {}), []);
    assert.deepEqual(suggestWallet([card("debit", 3, 0, { card_type: "debit" })], monthly, {}), []);
  });
});

describe("the cards engine: where to pay", () => {
  const food = card("food-card", { groceries: 5, dining: 5, other: 0.5 });
  const flat = card("flat-card", 1);
  const monthly = spend({ groceries: 2000, dining: 1000, other: 3000 });
  const guide = payGuide([food, flat], monthly, {});
  const at = (key: string) => guide.find((row: { key: string }) => row.key === key);

  it("names one card for every place, in the page's order", () => {
    assert.deepEqual(guide.map((row: { key: string }) => row.key), PLACE_KEYS);
  });

  it("agrees with the wallet's own split for the kinds he spends on", () => {
    const rows = allocate([food, flat], monthly, {}).rows;
    for (const row of rows) {
      assert.equal(at(row.key).slug, row.slug);
      assert.equal(at(row.key).rate, row.rate);
    }
  });

  it("gives a kind he does not spend on to the card with the highest rate for it", () => {
    assert.equal(at("fuel").slug, "flat-card");
    assert.equal(at("fuel").rate, 1);
  });

  it("says no card when none pays for the kind", () => {
    const none = payGuide([card("only-food", { dining: 3 })], spend({ dining: 500 }), {});
    assert.equal(none.find((row: { key: string }) => row.key === "fuel").slug, null);
  });

  it("carries the kind's cap, the card's cap and the spending a tiered rate starts from", () => {
    const saib = card("saib-platinum-cashback", { groceries: 3, dining: 3, fuel: 3, other: 0.5 });
    const row = payGuide([saib], spend({ dining: 2500, groceries: 2500 }), {}).find((one: { key: string }) => one.key === "dining");
    assert.equal(row.rate, 3);
    assert.equal(row.kindCap, 200);
    assert.equal(row.cardCap, 1000);
    assert.equal(row.from, 3000);
  });
});

describe("the cards engine: what he asks of the suggestion", () => {
  const paid = card("paid-high", { groceries: 10, dining: 10, other: 1 }, 300);
  const free = card("free-mid", { groceries: 3, dining: 3, other: 1 });
  const other = card("free-flat", 1.5);
  const monthly = spend({ groceries: 3000, dining: 2000, other: 4000 });

  it("with no wish, takes the card with a fee when it leaves him more", () => {
    assert.ok(suggestWallet([paid, free, other], monthly, {}).some((one: { slug: string }) => one.slug === "paid-high"));
  });

  it("«بدون رسوم سنوية» leaves out every card with a yearly fee", () => {
    const got = suggestWallet([paid, free, other], monthly, {}, "cashback", { free: true });
    assert.ok(got.length > 0);
    assert.ok(got.every((one: { annual_fee: number }) => one.annual_fee === 0));
  });

  it("«بطاقة وحدة تكفيني» suggests one card, the one that leaves him the most alone", () => {
    const got = suggestWallet([paid, free, other], monthly, {}, "cashback", { one: true });
    assert.equal(got.length, 1);
    const alone = (one: unknown) => allocate([one], monthly, {}).total - feesMonthly([one]);
    assert.ok([paid, free, other].every((one) => alone(got[0]) >= alone(one) - 0.01));
  });

  it("both wishes together: one card, with no fee", () => {
    const got = suggestWallet([paid, free, other], monthly, {}, "cashback", { free: true, one: true });
    assert.equal(got.length, 1);
    assert.equal(got[0].annual_fee, 0);
  });

  it("suggests nothing when every card that pays has a fee", () => {
    assert.deepEqual(suggestWallet([paid], monthly, {}, "cashback", { free: true }), []);
  });
});
