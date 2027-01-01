// The sums behind «مستشار البطاقات» (app/lib/cards-engine.js), held to the rules the review of 23 Dec 2026 found
// them breaking: the same cards must pay the same whatever order they come in, a kind must not sit on a card
// that has reached its cap while another card would pay for it, and a card's own terms must be counted.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
// @ts-expect-error the engine is plain JavaScript
import { BLOCK_MONTHS, PLACE_KEYS, allocate, banksOf, feesMonthly, payGuide, poolOf, suggestWallet, swapsFor } from "../app/lib/cards-engine.js";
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
    assert.deepEqual(allocate([card("miles", 3, 0, { riyal_known: false })], monthly, {}), { rows: [], total: 0, capped: [], fills: [], landed: {} });
    assert.deepEqual(allocate([plain], spend({}), {}), { rows: [], total: 0, capped: [], fills: [], landed: {} });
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
      assert.match(terms.readOn, /^202[67]-\d\d-\d\d$/, slug);
      assert.ok(terms.noteAr.length > 20, slug);
    }
    // 22 until 1 Jan 2027; the check of every sum added the SAB noon card and six cards with one published cashback.
    assert.equal(Object.keys(CARD_TERMS).length, 29);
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

// 1 Jan 2027, the owner: «people cant shose the banks they want the cards from, they cant look for other options
// when the banks refuse to give this cards, also if they will change the suggested cards how can they optimze
// based on the spending categuries».
describe("the cards engine: his banks, and the cards he sets aside", () => {
  const grocer = card("a-grocer", { groceries: 5, dining: 1, other: 0.5 }, 120, { bank_slug: "bank-a", issuer: "A" });
  const diner = card("b-diner", { dining: 6, other: 1 }, 0, { bank_slug: "bank-b", issuer: "B" });
  const flat = card("c-flat", 1.5, 0, { bank_slug: "bank-c", issuer: "C" });
  const plain = card("a-plain", 1.2, 0, { bank_slug: "bank-a", issuer: "A" });
  const catalog = [grocer, diner, flat, plain];
  const monthly = spend({ groceries: 3000, dining: 2000, other: 1000 });
  const left = (list: any[]) => Math.round((allocate(list, monthly, {}).total - feesMonthly(list)) * 100) / 100;
  const slugs = (list: any[]) => list.map((one) => one.slug).sort();

  it("with no bank chosen, the cards of every bank can be suggested", () => {
    assert.deepEqual(slugs(suggestWallet(catalog, monthly, {}, "cashback", {})), ["a-grocer", "b-diner"]);
    assert.deepEqual(slugs(suggestWallet(catalog, monthly, {}, "cashback", { banks: [] })), ["a-grocer", "b-diner"]);
  });

  it("with banks chosen, only their cards are suggested", () => {
    const one = suggestWallet(catalog, monthly, {}, "cashback", { banks: ["bank-a"] });
    assert.ok(one.length > 0 && one.every((item: any) => item.bank_slug === "bank-a"));
    const two = suggestWallet(catalog, monthly, {}, "cashback", { banks: ["bank-b", "bank-c"] });
    assert.deepEqual(slugs(two), ["b-diner", "c-flat"]);
    assert.ok(left(two) <= left(suggestWallet(catalog, monthly, {}, "cashback", {})), "fewer banks never leave him more");
  });

  it("a bank with no card for him gives no suggestion, not another bank's card", () => {
    assert.deepEqual(suggestWallet(catalog, monthly, {}, "cashback", { banks: ["bank-z"] }), []);
  });

  it("a card set aside is not suggested again, and the next best takes its place", () => {
    const got = suggestWallet(catalog, monthly, {}, "cashback", { skip: ["a-grocer"] });
    assert.ok(!got.some((item: any) => item.slug === "a-grocer"));
    assert.deepEqual(slugs(got), ["b-diner", "c-flat"]);
    assert.deepEqual(suggestWallet(catalog, monthly, {}, "cashback", { skip: catalog.map((item) => item.slug) }), []);
  });

  it("his wishes hold together: his banks, no yearly fee, one card", () => {
    const got = suggestWallet(catalog, monthly, {}, "cashback", { banks: ["bank-a"], free: true, one: true });
    assert.deepEqual(slugs(got), ["a-plain"]);
  });

  it("the pool is what a suggestion is made from, and nothing else", () => {
    const closed = card("closed", 9, 0, { bank_slug: "bank-a", is_active: false });
    const unknown = card("unknown-fee", 9, 0, { bank_slug: "bank-a", fee_known: false });
    const company = card("company", 9, 0, { bank_slug: "bank-a", audience: "business" });
    const debit = card("debit", 9, 0, { bank_slug: "bank-a", card_type: "debit" });
    const miles = card("miles", 9, 0, { bank_slug: "bank-a", reward_kind: "miles", riyal_known: false });
    const pool = poolOf([...catalog, closed, unknown, company, debit, miles], "cashback", {});
    assert.deepEqual(slugs(pool), ["a-grocer", "a-plain", "b-diner", "c-flat"]);
    assert.deepEqual(slugs(poolOf(catalog, "cashback", { free: true, banks: ["bank-a", "bank-c"], skip: ["c-flat"] })), ["a-plain"]);
  });
});

// 1 Jan 2027, the owner: «now lets do 1,4», then «abn» to the table of what the banks' pages say: a points card
// whose bank publishes what a point pays in cash is weighed in riyals beside the cashback cards; and a third wish,
// «مسبقة الدفع فقط», for someone a bank refused a credit card.
describe("the cards engine: a points card whose bank says what a point pays in cash", () => {
  const cash = card("a-cashback", 1, 0, { bank_slug: "bank-a", issuer: "A" });
  const counted = card("b-points-cash", 1.5, 0, { bank_slug: "bank-b", issuer: "B", reward_kind: "points", point_cash: { sar: 0.005, per_riyal: 3 }, reward_bills: 0 });
  const valued = card("c-points-travel", 4, 0, { bank_slug: "bank-c", issuer: "C", reward_kind: "points" }); // worth something, but not in cash
  const unknown = card("d-points-unknown", 4, 0, { bank_slug: "bank-d", issuer: "D", reward_kind: "points", riyal_known: false });
  const miles = card("e-miles", 4, 0, { bank_slug: "bank-e", issuer: "E", reward_kind: "miles", riyal_known: false, point_cash: { sar: 1, per_riyal: 1 } });
  const catalog = [cash, counted, valued, unknown, miles];
  const monthly = spend({ groceries: 3000, dining: 2000, bills: 1000 });
  const slugs = (list: any[]) => list.map((one) => one.slug).sort();

  it("is weighed with the cashback cards, and a points card without a cash value is not", () => {
    assert.deepEqual(slugs(poolOf(catalog, "cashback", {})), ["a-cashback", "b-points-cash"]);
  });

  it("is suggested when it leaves him more, and never a points card whose value is not cash", () => {
    const got = suggestWallet(catalog, monthly, {}, "cashback", {});
    assert.ok(got.some((one: any) => one.slug === "b-points-cash"));
    assert.ok(!got.some((one: any) => ["c-points-travel", "d-points-unknown", "e-miles"].includes(one.slug)));
  });

  it("earns nothing on a bill, as no card does, and takes the kinds it pays most for", () => {
    // 1 Jan 2027, the check of every sum: a bill earns nothing on any card (see the last suite of this file).
    const used = allocate([cash, counted], monthly, {});
    assert.equal(used.rows.find((row: any) => row.key === "bills"), undefined);
    assert.equal(used.rows.find((row: any) => row.key === "groceries")?.slug, "b-points-cash");
  });

  it("gives its bank a place among the banks he chooses between, and is offered in «بدّلها»", () => {
    assert.deepEqual(banksOf(catalog, monthly, {}, "cashback", {}).map((bank: any) => bank.slug).sort(), ["bank-a", "bank-b"]);
    const { rows } = swapsFor(catalog, monthly, {}, "cashback", {}, [cash], "a-cashback");
    assert.deepEqual(rows.map((row: any) => row.card.slug), ["b-points-cash"]);
  });

  it("stays a points card: the points kind holds every points card with a riyal value, and no cashback card", () => {
    assert.deepEqual(slugs(poolOf(catalog, "points", {})), ["b-points-cash", "c-points-travel"]);
  });
});

// 1 Jan 2027, the evening: Emirates NBD cashes its points 10,000 at a time (100 riyals). On 160 riyals a month
// that is 62 months to the first riyal, and the bank may expire points after 36. A figure he cannot cash within
// a year is not a figure: the card is then counted as paying nothing.
describe("the cards engine: a points card cashed a block at a time", () => {
  // A point a riyal, a halala a point, 10,000 points a block: a block is 100 riyals, so 8.34 riyals a month fills one in a year.
  const block = card("b-block", 1, 0, { bank_slug: "bank-b", issuer: "B", reward_kind: "points", point_cash: { sar: 0.01, per_riyal: 1, block: 10000 } });
  const low = card("a-low", 0.6, 0, { bank_slug: "bank-a", issuer: "A" });
  const catalog = [low, block];
  const slugs = (list: any[]) => list.map((one) => one.slug).sort();

  it("counts a year of points: twelve months", () => {
    assert.equal(BLOCK_MONTHS, 12);
  });

  it("pays nothing where a year of his spending does not fill one block, and all of it where it does", () => {
    assert.equal(total([block], spend({ groceries: 800 })), 0); // 9,600 points a year
    assert.equal(total([block], spend({ groceries: 834 })), 8.34); // 10,008 points a year
    assert.equal(total([block], spend({ groceries: 5000 })), 50);
  });

  it("is not suggested to a small spender, who keeps the card that pays him every month", () => {
    assert.deepEqual(slugs(suggestWallet(catalog, spend({ groceries: 500, dining: 300 }), {})), ["a-low"]);
    assert.deepEqual(slugs(suggestWallet(catalog, spend({ groceries: 3000, dining: 2000 }), {})), ["b-block"]);
  });

  it("is not added to a wallet for the little that would land on it", () => {
    // The other card pays more for groceries and dining; only 160 riyals of «other» would go on the block card.
    const strong = card("c-strong", { groceries: 5, dining: 5 }, 0, { bank_slug: "bank-c", issuer: "C" });
    const monthly = spend({ groceries: 400, dining: 240, other: 160 });
    const got = suggestWallet([strong, block], monthly, {});
    assert.deepEqual(slugs(got), ["c-strong"]);
    const used = allocate([strong, block], monthly, {});
    assert.ok(used.rows.every((row: any) => row.slug === "c-strong"), JSON.stringify(used.rows));
    assert.equal(Math.round(used.total * 100) / 100, 32);
  });

  it("is not offered in «بدّلها», and gives its bank nothing, while it cannot be cashed", () => {
    const small = spend({ groceries: 500, dining: 300 });
    assert.deepEqual(swapsFor(catalog, small, {}, "cashback", {}, [low], "a-low").rows, []);
    assert.equal(banksOf(catalog, small, {}, "cashback", {}).find((bank: any) => bank.slug === "bank-b")?.net, 0);
    const large = spend({ groceries: 3000, dining: 2000 });
    assert.deepEqual(swapsFor(catalog, large, {}, "cashback", {}, [low], "a-low").rows.map((row: any) => row.card.slug), ["b-block"]);
  });

  it("a points card with no block is counted from the first riyal", () => {
    const free = card("d-no-block", 1, 0, { bank_slug: "bank-d", issuer: "D", reward_kind: "points", point_cash: { sar: 0.01, per_riyal: 1 } });
    assert.equal(total([free], spend({ groceries: 800 })), 8);
  });
});

describe("the cards engine: «مسبقة الدفع فقط»", () => {
  const credit = card("a-credit", { groceries: 5, dining: 5, other: 1 }, 0, { bank_slug: "bank-a" });
  const prepaid = card("b-prepaid", 1, 0, { bank_slug: "bank-b", card_type: "prepaid" });
  const paidPrepaid = card("c-prepaid-fee", 2, 240, { bank_slug: "bank-c", card_type: "prepaid" });
  const charge = card("d-charge", 3, 0, { bank_slug: "bank-d", card_type: "charge" });
  const catalog = [credit, prepaid, paidPrepaid, charge];
  const monthly = spend({ groceries: 3000, dining: 2000, other: 1000 });
  const slugs = (list: any[]) => list.map((one) => one.slug).sort();

  it("without the wish, a credit card that leaves him more is the answer", () => {
    assert.ok(suggestWallet(catalog, monthly, {}).some((one: any) => one.slug === "a-credit"));
  });

  it("keeps only the cards he loads with his own money", () => {
    assert.deepEqual(slugs(poolOf(catalog, "cashback", { prepaid: true })), ["b-prepaid", "c-prepaid-fee"]);
    const got = suggestWallet(catalog, monthly, {}, "cashback", { prepaid: true });
    assert.ok(got.length > 0 && got.every((one: any) => one.card_type === "prepaid"));
  });

  it("holds with his other wishes: no yearly fee, his banks, a card set aside", () => {
    assert.deepEqual(slugs(suggestWallet(catalog, monthly, {}, "cashback", { prepaid: true, free: true })), ["b-prepaid"]);
    assert.deepEqual(slugs(suggestWallet(catalog, monthly, {}, "cashback", { prepaid: true, banks: ["bank-c"] })), ["c-prepaid-fee"]);
    assert.deepEqual(suggestWallet(catalog, monthly, {}, "cashback", { prepaid: true, banks: ["bank-a"] }), []);
    assert.ok(!suggestWallet(catalog, monthly, {}, "cashback", { prepaid: true, skip: ["c-prepaid-fee"] }).some((one: any) => one.slug === "c-prepaid-fee"));
  });

  it("narrows the banks he chooses between and the cards offered in «بدّلها» the same way", () => {
    assert.deepEqual(banksOf(catalog, monthly, {}, "cashback", { prepaid: true }).map((bank: any) => bank.slug).sort(), ["bank-b", "bank-c"]);
    const wallet = suggestWallet(catalog, monthly, {}, "cashback", { prepaid: true, one: true });
    const { rows } = swapsFor(catalog, monthly, {}, "cashback", { prepaid: true }, wallet, wallet[0].slug);
    assert.ok(rows.every((row: any) => row.card.card_type === "prepaid"));
  });
});

describe("the cards engine: «بدّلها»", () => {
  const grocer = card("a-grocer", { groceries: 5, dining: 1, other: 0.5 }, 120, { bank_slug: "bank-a", issuer: "A" });
  const diner = card("b-diner", { dining: 6, other: 1 }, 0, { bank_slug: "bank-b", issuer: "B" });
  const flat = card("c-flat", 1.5, 0, { bank_slug: "bank-c", issuer: "C" });
  const plain = card("a-plain", 1.2, 0, { bank_slug: "bank-a", issuer: "A" });
  const costly = card("d-costly", 1.6, 2400, { bank_slug: "bank-d", issuer: "D" }); // pays a little more than it costs nobody
  const fuel = card("e-fuel", { fuel: 10 }, 0, { bank_slug: "bank-e", issuer: "E" }); // pays only where he spends nothing
  const catalog = [grocer, diner, flat, plain, costly, fuel];
  const monthly = spend({ groceries: 3000, dining: 2000, other: 1000 });
  const left = (list: any[]) => allocate(list, monthly, {}).total - feesMonthly(list);
  const wallet = suggestWallet(catalog, monthly, {}, "cashback", {});

  it("offers the cards that can take a card's place while the other stays, the best first", () => {
    assert.deepEqual(wallet.map((one: any) => one.slug).sort(), ["a-grocer", "b-diner"]);
    const { rows, alone } = swapsFor(catalog, monthly, {}, "cashback", {}, wallet, "a-grocer");
    assert.deepEqual(rows.map((row: any) => row.card.slug), ["c-flat", "a-plain"]);
    for (const row of rows) {
      assert.ok(Math.abs(row.net - left([diner, row.card])) < 1e-9, `${row.card.slug}: the figure is not the wallet's own`);
      assert.ok(row.net <= left(wallet) + 1e-9, `${row.card.slug} beats the suggestion it replaces a card of`);
      assert.ok(row.net >= alone + 1, `${row.card.slug} adds nothing to the other card alone`);
    }
    assert.ok(Math.abs(alone - left([diner])) < 1e-9);
  });

  it("says which kinds he would pay with each, the biggest first, and what the card itself pays", () => {
    const { rows } = swapsFor(catalog, monthly, {}, "cashback", {}, wallet, "a-grocer");
    const row = rows.find((one: any) => one.card.slug === "c-flat");
    // The diner keeps restaurants (6%); the flat card takes groceries and the rest (1.5% against 0 and 1%).
    assert.deepEqual(row.keys, ["groceries", "other"]);
    assert.equal(Math.round(row.gain * 100) / 100, 60);
  });

  it("never offers a card already in the wallet, one with nothing to put on it, or one that costs more than it adds", () => {
    for (const slug of ["a-grocer", "b-diner"]) {
      const got = swapsFor(catalog, monthly, {}, "cashback", {}, wallet, slug).rows.map((row: any) => row.card.slug);
      assert.ok(!got.includes("a-grocer") && !got.includes("b-diner"), "a card of the wallet is offered");
      assert.ok(!got.includes("e-fuel"), "a card that pays only where he spends nothing is offered");
      assert.ok(!got.includes("d-costly"), "a card whose fee is more than it adds is offered");
    }
  });

  it("keeps to what he asks: his banks, no yearly fee, the cards set aside", () => {
    const banks = swapsFor(catalog, monthly, {}, "cashback", { banks: ["bank-a", "bank-b"] }, wallet, "a-grocer").rows.map((row: any) => row.card.slug);
    assert.deepEqual(banks, ["a-plain"]);
    const skipped = swapsFor(catalog, monthly, {}, "cashback", { skip: ["c-flat"] }, wallet, "a-grocer").rows.map((row: any) => row.card.slug);
    assert.deepEqual(skipped, ["a-plain"]);
  });

  it("for a wallet of one card there is nothing to keep alone, and every other card that pays is offered", () => {
    const single = suggestWallet(catalog, monthly, {}, "cashback", { one: true });
    const { rows, alone } = swapsFor(catalog, monthly, {}, "cashback", { one: true }, single, single[0].slug);
    assert.equal(alone, null);
    assert.ok(rows.length >= 3 && rows.every((row: any, index: number) => index === 0 || rows[index - 1].net >= row.net));
    assert.ok(rows.every((row: any) => row.card.slug !== single[0].slug));
  });

  it("lists no more than it is asked for", () => {
    assert.equal(swapsFor(catalog, monthly, {}, "cashback", {}, wallet, "a-grocer", 1).rows.length, 1);
  });
});

describe("the cards engine: the banks he chooses between", () => {
  const grocer = card("a-grocer", { groceries: 5, dining: 1, other: 0.5 }, 120, { bank_slug: "bank-a", issuer: "A" });
  const diner = card("b-diner", { dining: 6, other: 1 }, 0, { bank_slug: "bank-b", issuer: "B" });
  const flat = card("c-flat", 1.5, 0, { bank_slug: "bank-c", issuer: "C" });
  const plain = card("a-plain", 1.2, 0, { bank_slug: "bank-a", issuer: "A" });
  const fuel = card("e-fuel", { fuel: 10 }, 0, { bank_slug: "bank-e", issuer: "E" });
  const catalog = [grocer, diner, flat, plain, fuel];
  const monthly = spend({ groceries: 3000, dining: 2000, other: 1000 });
  const left = (list: any[]) => (list.length ? allocate(list, monthly, {}).total - feesMonthly(list) : 0);

  it("lists each bank once with its cards counted, the one that leaves him the most first", () => {
    const banks = banksOf(catalog, monthly, {}, "cashback", {});
    assert.deepEqual(banks.map((bank: any) => [bank.slug, bank.name, bank.cards]), [["bank-a", "A", 2], ["bank-b", "B", 1], ["bank-c", "C", 1], ["bank-e", "E", 1]]);
    assert.ok(banks.every((bank: any, index: number) => index === 0 || banks[index - 1].net >= bank.net));
  });

  it("a bank's figure is what choosing that bank alone gives him", () => {
    for (const bank of banksOf(catalog, monthly, {}, "cashback", {})) {
      const alone = suggestWallet(catalog, monthly, {}, "cashback", { banks: [bank.slug] });
      assert.ok(Math.abs(bank.net - left(alone)) < 1e-9, `${bank.slug}: ${bank.net} against ${left(alone)}`);
    }
  });

  it("a bank whose cards leave him nothing is listed with nothing", () => {
    assert.equal(banksOf(catalog, monthly, {}, "cashback", {}).find((bank: any) => bank.slug === "bank-e").net, 0);
  });

  it("the list is not narrowed by the banks he already chose, and it follows his other wishes", () => {
    assert.equal(banksOf(catalog, monthly, {}, "cashback", { banks: ["bank-b"] }).length, 4);
    const free = banksOf(catalog, monthly, {}, "cashback", { free: true });
    assert.equal(free.find((bank: any) => bank.slug === "bank-a").cards, 1);
    assert.ok(!banksOf(catalog, monthly, {}, "cashback", { skip: ["b-diner"] }).some((bank: any) => bank.slug === "bank-b"));
  });
});

// 1 Jan 2027, the owner: «CHECK ALL ALGORTHEMS ... PICTURE PERFECT». An independent calculator that tries every
// wallet and every share-out was set against the engine; these are the ways it found the engine short, each held
// here with figures small enough to check by hand. (The calculator itself: verify/h5/audit/oracle.cjs.)
describe("the cards engine: every share-out and every pair is weighed", () => {
  it("two kinds move together to reach a bank's threshold", () => {
    // The Riyad card pays 5% on restaurants, groceries and fuel from 2,500 a month on the card, and nothing under.
    // 1,500 + 1,500 reach it together; moved one at a time, neither did, and the wallet was paid by the plain card.
    const riyad = card("riyad-visa-signature-cashback-islamic", { groceries: 5, dining: 5, fuel: 5 });
    const plain = card("plain", 1);
    const monthly = spend({ groceries: 1500, dining: 1500 });
    const used = allocate([riyad, plain], monthly, { "riyad-visa-signature-cashback-islamic": 500 });
    assert.equal(Math.round(used.total * 100) / 100, 150);
    assert.ok(used.rows.every((row: any) => row.slug === "riyad-visa-signature-cashback-islamic"));
  });

  it("a kind that earns nothing on a card is put on it only to take it over a threshold, and is named", () => {
    // 2,000 of restaurants is under the 2,500; with 600 of shopping on the card (which the card pays nothing for)
    // it is over: 5% of 2,000 is 100, capped at 100 a kind. Without the threshold to reach, shopping is left off.
    const riyad = card("riyad-visa-signature-cashback-islamic", { groceries: 5, dining: 5, fuel: 5 });
    const under = allocate([riyad], spend({ dining: 2000, shopping: 600 }), { "riyad-visa-signature-cashback-islamic": 500 });
    assert.equal(Math.round(under.total), 100);
    assert.deepEqual(under.fills, [{ key: "shopping", slug: "riyad-visa-signature-cashback-islamic" }]);
    assert.equal(under.landed["riyad-visa-signature-cashback-islamic"], 2600);
    const over = allocate([riyad], spend({ dining: 3000, shopping: 600 }), { "riyad-visa-signature-cashback-islamic": 500 });
    assert.deepEqual(over.fills, []);
    // With a second card that pays for shopping, the fill is weighed against what it would earn there.
    const plain = card("plain", 1);
    const both = allocate([riyad, plain], spend({ dining: 2000, shopping: 600 }), { "riyad-visa-signature-cashback-islamic": 500 });
    assert.equal(Math.round(both.total), 100); // 100 on the Riyad card with shopping as its fill, against 20 + 6 on the plain one
    assert.deepEqual(both.fills, [{ key: "shopping", slug: "riyad-visa-signature-cashback-islamic" }]);
  });

  it("a kind the bank excludes does not count towards the card's minimum spend", () => {
    // Mazeed asks for 1,000 a month on the card and pays nothing for fuel. 800 of restaurants with 500 of fuel is
    // 800 towards the minimum, not 1,300: nothing is paid. With 300 of shopping as well it is 1,100, and 10% of 800 is paid.
    const mazeed = card("enbd-mazeed-platinum", { groceries: 5, dining: 10, fuel: 0.5, shopping: 0.5 });
    assert.equal(allocate([mazeed], spend({ dining: 800, fuel: 500 }), {}).total, 0);
    const reached = allocate([mazeed], spend({ dining: 800, fuel: 500, shopping: 300 }), {});
    assert.equal(Math.round(reached.total * 100) / 100, 81.5);
    assert.equal(reached.landed["enbd-mazeed-platinum"], 1100);
  });

  it("the kinds he picks on a card are the ones put on it, in the order that pays most", () => {
    // BSF Lifestyle: 10% on one kind and 3% on two, of restaurants, groceries and travel, 250 a month a kind.
    const bsf = card("bsf-lifestyle-cashback", 0.5);
    const mazeed = card("enbd-mazeed-platinum", { groceries: 5, dining: 10, travel: 2 });
    // Restaurants are his biggest kind, and Mazeed pays 10% for them: the BSF card's 10% then goes to groceries.
    const both = allocate([bsf, mazeed], spend({ dining: 2000, groceries: 1800 }), { "bsf-lifestyle-cashback": 250 });
    assert.equal(both.rows.find((row: any) => row.key === "groceries")?.rate, 10);
    assert.equal(Math.round(both.total), 200 + 180);
    // Alone, with both kinds over the cap at 10%: the 10% goes to the smaller and the 3% to the bigger (250 + 150),
    // not the other way round (250 + 75).
    const alone = allocate([bsf], spend({ groceries: 5000, dining: 2500 }), { "bsf-lifestyle-cashback": 250 });
    assert.equal(Math.round(alone.total), 400);
    assert.equal(alone.rows.find((row: any) => row.key === "dining")?.rate, 10);
  });

  it("the best pair is found when neither of its cards is the best alone", () => {
    const solo = card("solo", 2, 0);
    const food = card("food", { groceries: 6, dining: 6 });
    const rest = card("rest", { travel: 6, shopping: 6, other: 6 });
    const monthly = spend({ groceries: 2000, dining: 2000, travel: 2000, shopping: 2000, other: 2000 });
    assert.deepEqual(suggestWallet([solo, food, rest], monthly, {}, "cashback", {}).map((one: any) => one.slug).sort(), ["food", "rest"]);
    // And a second card is added only when it leaves him a riyal more than the best single card.
    const twin = card("twin", 2.005, 0);
    assert.deepEqual(suggestWallet([solo, twin], spend({ other: 1000 }), {}, "cashback", {}).map((one: any) => one.slug), ["twin"]);
  });

  it("a cap several kinds share is cut between them", () => {
    // Al Rajhi's Cashback Plus: «Other Local Spend 0.5%, 200 monthly». 30,000 of shopping and 30,000 of «أخرى» would
    // pay 150 each; between them they pay 200, 100 each. Restaurants keep their own cap beside it.
    const rajhi = card("alrajhi-signature-cashback-plus", { dining: 10, groceries: 5, shopping: 0.5, other: 0.5, international: 2 });
    const used = allocate([rajhi], spend({ shopping: 30000, other: 30000, dining: 1000 }), { "alrajhi-signature-cashback-plus": 500 });
    assert.equal(Math.round(used.total * 100) / 100, 300);
    assert.equal(Math.round(used.rows.find((row: any) => row.key === "shopping").gain * 100) / 100, 100);
    assert.deepEqual(used.capped, ["alrajhi-signature-cashback-plus"]);
    const guide = payGuide([rajhi], spend({ shopping: 30000, other: 30000, dining: 1000 }), { "alrajhi-signature-cashback-plus": 500 });
    assert.equal(guide.find((row: any) => row.key === "shopping")?.kindCap, 200);
    assert.equal(guide.find((row: any) => row.key === "shopping")?.sharedCap, true);
    assert.equal(guide.find((row: any) => row.key === "dining")?.sharedCap, false);
  });

  it("a card whose page publishes one cashback on every purchase is counted when he holds it, and is not suggested", () => {
    // STC Bank's Signature debit card: 1% on all purchases on the page, no rate a kind in the catalogue.
    const debit = card("stcbank-signature-debit", 0, 500, { card_type: "debit" });
    assert.equal(Math.round(allocate([debit], spend({ groceries: 3000, other: 2000 }), {}).total), 50);
    assert.deepEqual(poolOf([debit], "cashback", {}), []);
  });

  it("a bill earns nothing on any card", () => {
    const any = card("any", 2);
    assert.equal(allocate([any], spend({ bills: 3000 }), {}).total, 0);
    assert.equal(Math.round(allocate([any], spend({ bills: 3000, other: 1000 }), {}).total), 20);
    assert.equal(payGuide([any], spend({ bills: 3000, other: 1000 }), {}).find((row: any) => row.key === "other")?.rate, 2);
  });
});
