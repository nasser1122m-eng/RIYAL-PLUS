// The cards list ships inside the site (app/data/cards.json) and is what «الرئيسية», «البطاقات» and the end of
// the start are drawn from (30 and 31 Dec 2026). A list that is cut short, that calls an unpublished fee zero, or
// that points at pictures the site does not hold, breaks those pages for every visitor.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import data from "../app/data/cards.json";
// @ts-expect-error plain JavaScript
import { CARD_TERMS } from "../app/lib/card-terms.js";
// @ts-expect-error plain JavaScript
import { feeOf, toAdvisorCard } from "../app/lib/card-products.server.js";
// @ts-expect-error the engine is plain JavaScript
import { allocate, banksOf, feesMonthly, poolOf, suggestWallet, swapsFor } from "../app/lib/cards-engine.js";
// @ts-expect-error plain JavaScript
import { POINT_CASH, POINT_CASH_HELD, pointCashOf } from "../app/lib/point-cash.js";
// @ts-expect-error plain JavaScript
import { CARD_CONDITIONS, acceptLine } from "../app/lib/card-conditions.js";
// @ts-expect-error plain JavaScript
import { lastDayIn, standingWelcome } from "../app/lib/welcome-offer.js";

// The tests are bundled into a folder inside the app before they run (scripts/run-qaren-lib-tests.mjs); run
// straight from the repository they start one or two folders higher.
const here = typeof __dirname === "string" ? __dirname : process.cwd();
const ROOT = [join(here, ".."), process.cwd(), join(process.cwd(), "artifacts", "qaren")].find((dir) => existsSync(join(dir, "public", "assets")));
const PUBLIC = join(ROOT as string, "public");

type Card = Record<string, any>;
const cards = (data as { cards: Card[] }).cards;
const bySlug = new Map(cards.map((card) => [card.slug, card]));

describe("the cards list inside the site", () => {
  it("says the day its pages were read", () => {
    assert.match(String((data as any).readOn), /^\d{4}-\d{2}-\d{2}$/);
  });

  it("holds each card once, and none of the 156 it had on 9 Dec 2026 is gone", () => {
    assert.ok(cards.length >= 213, `only ${cards.length} cards`);
    assert.equal(new Set(cards.map((card) => card.slug)).size, cards.length);
    assert.equal(new Set(cards.map((card) => String(card.id))).size, cards.length);
    for (const slug of ["bsf-lifestyle-cashback", "enbd-mazeed-platinum", "sab-cashback-visa", "anb-currencies-digital-card", "snb-cashback", "amex-platinum"]) assert.ok(bySlug.has(slug), `${slug} is gone`);
  });

  // 31 Dec 2026, the owner: «the cards with wrong images dont add it». A card the list did not have before, whose
  // picture in the reading is a person, a banner, an advert or a cut thumbnail and not the card, is left out.
  it("holds none of the ten cards left out for their picture, and no picture of them", () => {
    const leftOut = [
      "alrajhi-swar-pro-wearable",
      "bsf-corporate-platinum",
      "bsf-corporate-platinum-low-limit",
      "bsf-disc-mastercard-gold",
      "bsf-disc-visa-classic",
      "bsf-disc-visa-gold",
      "bsf-payday-prepaid",
      "gib-meem-go",
      "riyad-level-up-virtual",
      "stcbank-business-debit",
    ];
    for (const slug of leftOut) {
      assert.ok(!bySlug.has(slug), `${slug} is in the list`);
      assert.ok(!existsSync(join(PUBLIC, "assets", "cards", "official", `${slug}.webp`)), `a picture of ${slug} is in the site`);
    }
  });

  it("is the number the front page prints", () => {
    const landing = readFileSync(join(ROOT as string, "src", "app", "pages", "landing.jsx"), "utf8");
    const printed = Number(landing.match(/\[(\d+), "بطاقة في قاعدتنا"\]/)?.[1]);
    assert.equal(printed, cards.length);
  });

  it("gives every card what the pages read from it", () => {
    for (const card of cards) {
      assert.ok(card.id != null && card.slug && card.nameAr, `a card without id, slug or name: ${card.slug}`);
      assert.ok(card.bank && card.bank.slug && (card.bank.nameAr || card.bank.shortNameAr), `no bank on ${card.slug}`);
      assert.ok(["active", "discontinued"].includes(card.status), `status of ${card.slug}`);
      assert.ok(["credit", "charge", "prepaid", "debit"].includes(card.cardType), `type of ${card.slug}`);
      assert.ok(card.earnRates == null || typeof card.earnRates === "object", `rates of ${card.slug}`);
      assert.match(String(card.updatedAt), /^\d{4}-\d{2}-\d{2}/, `read date of ${card.slug}`);
    }
  });

  it("never holds an unpublished fee as a number", () => {
    for (const card of cards) {
      if (card.annualFee == null) {
        assert.equal(card.annualFeeVat, null, `${card.slug}: no fee, yet a word on its VAT`);
        assert.deepEqual(feeOf({ annual_fee: card.annualFee, annual_fee_vat: card.annualFeeVat }), { fee: 0, known: false, vat: null });
      } else {
        assert.ok(typeof card.annualFee === "number" && card.annualFee >= 0, `fee of ${card.slug}`);
        assert.ok(["included", "excluded", "unstated"].includes(card.annualFeeVat), `VAT of ${card.slug}'s fee`);
        assert.match(String(card.feeReadOn), /^\d{4}-\d{2}-\d{2}$/, `the day ${card.slug}'s fee was read`);
      }
    }
  });

  it("adds the 15% only to a fee its bank prints before VAT", () => {
    assert.deepEqual(feeOf({ annual_fee: 200, annual_fee_vat: "excluded" }), { fee: 230, known: true, vat: "excluded" });
    assert.deepEqual(feeOf({ annual_fee: 287.5, annual_fee_vat: "included" }), { fee: 287.5, known: true, vat: "included" });
    assert.deepEqual(feeOf({ annual_fee: 450, annual_fee_vat: "unstated" }), { fee: 450, known: true, vat: "unstated" });
    assert.deepEqual(feeOf({ annual_fee: 0, annual_fee_vat: "unstated" }), { fee: 0, known: true, vat: "unstated" });
    assert.deepEqual(feeOf({ annual_fee: null }), { fee: 0, known: false, vat: null });
  });

  it("points only at pictures the site holds", () => {
    const missing = cards.filter((card) => card.imageUrl && !existsSync(join(PUBLIC, String(card.imageUrl).split("?")[0]))).map((card) => card.slug);
    assert.deepEqual(missing, []);
  });

  // 1 Jan 2027: the 148 cards the list had before the merge pointed at PNG files of 1012 x 638, 310 KB each on
  // average and up to 1.3 MB, for a picture drawn 76 px high: the two suggested cards alone were 952 KB of a
  // first visit. Each now points at a light copy (scripts/cards-pictures/lighten.py); the heaviest is 99 KB.
  it("points only at light pictures, each named with its own weight", () => {
    for (const card of cards) {
      if (!card.imageUrl) continue;
      const [path, query] = String(card.imageUrl).split("?");
      assert.match(path, /^\/assets\/cards\/(light|official)\/[a-z0-9-]+\.webp$/, `${card.slug} points at ${path}; scripts/cards-pictures/lighten.py makes the light copy`);
      const bytes = statSync(join(PUBLIC, path)).size;
      assert.ok(bytes <= 120 * 1024, `the picture of ${card.slug} is ${Math.round(bytes / 1024)} KB`);
      // The address carries the file's weight, so a picture that is made again is fetched again by a browser that holds the old one.
      assert.equal(query, `v=${bytes}`, `${card.slug}: the address says ${query}, the file is ${bytes} bytes`);
    }
  });

  it("keeps the original of every picture it made a light copy of", () => {
    const light = cards.filter((card) => String(card.imageUrl || "").startsWith("/assets/cards/light/"));
    assert.ok(light.length >= 148, `only ${light.length} cards point at a light copy`);
    const gone = light.filter((card) => !existsSync(join(PUBLIC, String(card.imageUrl).split("?")[0].replace("/light/", "/official/").replace(/\.webp$/, ".png")))).map((card) => card.slug);
    assert.deepEqual(gone, []);
  });

  it("has a card for every set of terms on file", () => {
    for (const slug of Object.keys(CARD_TERMS)) assert.ok(bySlug.has(slug), `terms for ${slug}, which is not in the list`);
  });
});

describe("what the engine does with the list", () => {
  // The catalogue as the pages build it (app/api/base44Client.js, toProduct, then toAdvisorCard).
  const catalog = cards.map((one) => ({ ...one, earnRates: one.earnRates ?? {} })).map((card) =>
    toAdvisorCard({
      id: String(card.id), slug: card.slug, name_ar: card.nameAr, bank_ar: card.bank.shortNameAr, bank_slug: card.bank.slug, card_type: card.cardType, status: card.status,
      audience: card.audience ?? null, annual_fee: card.annualFee ?? null, annual_fee_vat: card.annualFeeVat ?? null, cashback_max_monthly: card.cashbackMaxMonthly,
      earn_dining: card.earnRates.dining, earn_travel: card.earnRates.travel, earn_groceries: card.earnRates.groceries, earn_fuel: card.earnRates.fuel, earn_online: card.earnRates.online,
      earn_shopping: card.earnRates.shopping, earn_international: card.earnRates.international, earn_other: card.earnRates.other,
      points_program: card.pointsProgram, points_per_riyal: card.pointsPerRiyal, point_value_sar: card.pointValueSar, miles_program: card.milesProgram, miles_per_riyal: card.milesPerRiyal,
    }),
  );
  const caps = Object.fromEntries(cards.map((card) => [card.slug, Number(card.cashbackMaxMonthly || 0)]));
  const shapes = [
    { groceries: 1800, dining: 1400, fuel: 500, online: 900, other: 400 },
    { groceries: 600, dining: 300, fuel: 200, other: 400 },
    { groceries: 4000, dining: 3500, fuel: 1200, online: 2500, shopping: 2000, travel: 3000, international: 1500, bills: 1500, other: 1800 },
    { dining: 2500 },
    { travel: 12000, international: 8000, other: 5000 },
  ];

  it("never suggests a card with an unpublished fee, a company's card, or one closed to new holders", () => {
    for (const monthly of shapes) {
      for (const wants of [{}, { free: true }, { one: true }, { free: true, one: true }]) {
        for (const card of suggestWallet(catalog, monthly, caps, "cashback", wants)) {
          const raw = bySlug.get(card.slug) as Card;
          assert.ok(raw.annualFee != null || CARD_TERMS[card.slug]?.fee != null, `${card.slug} was suggested with no published fee`);
          assert.notEqual(raw.audience, "business", `${card.slug} is a company's card`);
          assert.equal(raw.status, "active", `${card.slug} is closed to new holders`);
          assert.notEqual(raw.cardType, "debit");
          if ((wants as any).free) assert.equal(card.annual_fee, 0, `${card.slug} has a yearly fee`);
        }
      }
    }
  });

  // 1 Jan 2027, the owner: «people cant shose the banks they want the cards from, they cant look for other options
  // when the banks refuse to give this cards».
  const open = (raw: Card) => raw.status === "active" && raw.audience !== "business" && raw.cardType !== "debit" && (raw.annualFee != null || CARD_TERMS[raw.slug]?.fee != null);
  const left = (list: Card[], monthly: Record<string, number>) => (list.length ? allocate(list, monthly, caps).total - feesMonthly(list) : 0);

  it("gives him a choice of banks, and each bank's figure is what choosing it alone gives", () => {
    for (const monthly of shapes) {
      const banks = banksOf(catalog, monthly, caps, "cashback", {});
      assert.ok(banks.length >= 8, `only ${banks.length} banks to choose between`);
      assert.equal(new Set(banks.map((bank: Card) => bank.slug)).size, banks.length);
      const best = left(suggestWallet(catalog, monthly, caps, "cashback", {}), monthly);
      for (const bank of banks) {
        const alone = suggestWallet(catalog, monthly, caps, "cashback", { banks: [bank.slug] });
        assert.ok(alone.every((card: Card) => card.bank_slug === bank.slug), `${bank.slug}: another bank's card`);
        assert.ok(Math.abs(bank.net - left(alone, monthly)) < 1e-6, `${bank.slug}: listed ${bank.net}, gives ${left(alone, monthly)}`);
        assert.ok(bank.net <= best + 1, `${bank.slug} alone (${bank.net}) beats the suggestion from every bank (${best})`);
      }
    }
  });

  it("offers other cards in a suggested card's place, each one open to a new holder, none better than the suggestion", () => {
    for (const monthly of shapes) {
      for (const wants of [{}, { free: true }, { one: true }]) {
        const wallet = suggestWallet(catalog, monthly, caps, "cashback", wants);
        const best = left(wallet, monthly);
        for (const card of wallet) {
          const { rows, alone } = swapsFor(catalog, monthly, caps, "cashback", wants, wallet, card.slug);
          assert.ok(rows.length > 0 || wallet.length > 1, `${JSON.stringify(monthly)}: nothing to offer in place of ${card.slug}`);
          for (const row of rows) {
            assert.ok(open(bySlug.get(row.card.slug) as Card), `${row.card.slug} is offered and cannot be suggested`);
            assert.ok(!wallet.includes(row.card), `${row.card.slug} is already suggested`);
            assert.ok(row.net <= best + 1, `${row.card.slug} in place of ${card.slug} leaves ${row.net}, over the suggestion's ${best}`);
            assert.ok(row.keys.length > 0 && row.keys.every((key: string) => Number((monthly as Record<string, number>)[key] || 0) > 0), `${row.card.slug}: kinds he does not spend on`);
            if ((wants as any).free) assert.equal(row.card.annual_fee, 0);
          }
          if (wallet.length === 1) assert.equal(alone, null);
        }
      }
    }
  });

  it("does not suggest again a card he set aside, whichever it is", () => {
    for (const monthly of shapes) {
      const skip: string[] = [];
      // Set the suggestion aside five times over: each answer is made of cards not set aside before it.
      for (let turn = 0; turn < 5; turn += 1) {
        const wallet = suggestWallet(catalog, monthly, caps, "cashback", { skip });
        assert.ok(wallet.every((card: Card) => !skip.includes(card.slug)), `a card set aside came back: ${wallet.map((card: Card) => card.slug)}`);
        skip.push(...wallet.map((card: Card) => card.slug));
      }
    }
  });

  it("suggests something on each of the spending shapes", () => {
    for (const monthly of shapes) assert.ok(suggestWallet(catalog, monthly, caps, "cashback", {}).length > 0, JSON.stringify(monthly));
  });

  it("counts a card without a published fee as unknown, not free", () => {
    const unknown = catalog.filter((card) => card.fee_known === false);
    assert.ok(unknown.length > 0);
    for (const card of unknown) assert.equal(bySlug.get(card.slug)?.annualFee ?? null, null);
  });

  // 1 Jan 2027, the owner: «now lets do 1,4», then «abn» to the table of what the banks' pages say.
  const hostOf = (url: string) => new URL(url).hostname.replace(/^www\./, "");
  const counted = catalog.filter((card) => card.point_cash);

  it("counts a point in cash only at the value its bank's own page publishes, with the page and the day it was read", () => {
    // The bank's own site, by the bank's slug in the list.
    const site: Record<string, string> = { sab: "sab.com", enbd: "emiratesnbd.com.sa", alrajhi: "alrajhibank.com.sa", alinma: "alinma.com", amex: "americanexpress.com.sa", bsf: "bsf.sa" };
    assert.deepEqual(POINT_CASH.map((one: Card) => one.bank).sort(), ["alinma", "enbd"]);
    for (const one of POINT_CASH) {
      assert.equal(hostOf(one.source), site[one.bank], `${one.bank}: ${one.source} is not the bank's own page`);
      assert.match(one.readOn, /^\d{4}-\d{2}-\d{2}$/);
      assert.ok(one.sar > 0 && one.sar <= 0.1, `${one.bank}: ${one.sar} riyals a point`);
      assert.ok(one.nameAr && one.howAr && one.zeroAr);
      // No bank read gives points on fuel or on bills, so neither is ever counted.
      assert.ok(one.zero.includes("fuel") && one.zero.includes("bills"), `${one.bank} is counted on fuel or bills`);
      assert.ok(cards.some((card) => card.bank.slug === one.bank && pointCashOf(card.bank.slug, card.pointsProgram) === one), `${one.bank}: no card of this programme in the list`);
    }
    // Read and not counted: each says why, with the bank's own page, and none of them is counted.
    assert.deepEqual(POINT_CASH_HELD.map((one: Card) => one.bank).sort(), ["alrajhi", "amex", "bsf", "sab"]);
    for (const one of POINT_CASH_HELD) {
      assert.equal(hostOf(one.source), site[one.bank], `${one.bank}: ${one.source} is not the bank's own page`);
      assert.ok(one.why && one.sar > 0);
      assert.ok(!POINT_CASH.some((counted: Card) => counted.bank === one.bank));
    }
    // A programme that is not counted, and another programme of a bank that is, have no cash value.
    for (const [bank, program] of [["sab", "ICSAB+"], ["alrajhi", "Mokafaa (مكافأة)"], ["amex", "Membership Rewards"], ["bsf", "BSF Jana"], ["albilad", "مكافآت البلاد"], ["aljazira", "مكافآتي"], ["snb", "لك"], ["anb", "anb Rewards"], ["riyad", "Hassad (حصاد)"], ["gib", "ajeeb Rewards (عجيب)"], ["saib", "WooW (وااو)"], ["alinma", "Harrods Rewards"], ["enbd", "Jarir Points"]]) {
      assert.equal(pointCashOf(bank, program), null, `${bank} ${program}`);
    }
  });

  it("weighs 9 points cards in cash, each at its programme's value on what a riyal earns, and nothing on fuel or bills", () => {
    assert.equal(counted.length, 9);
    assert.deepEqual([...new Set(counted.map((card) => card.bank_slug))].sort(), ["alinma", "enbd"]);
    for (const card of counted) {
      const raw = bySlug.get(card.slug) as Card;
      const cash = pointCashOf(raw.bank.slug, raw.pointsProgram);
      assert.equal(card.reward_kind, "points");
      assert.equal(card.riyal_known, true);
      assert.equal(card.point_cash.sar, cash.sar);
      assert.equal(card.point_cash.per_riyal, raw.pointsPerRiyal);
      const percent = Math.round(raw.pointsPerRiyal * cash.sar * 100 * 100) / 100;
      assert.equal(card.point_cash.percent, percent);
      for (const key of ["groceries", "dining", "online", "shopping", "travel", "international", "subscriptions", "other"]) assert.equal(card[`reward_${key}`], percent, `${card.slug} ${key}`);
      assert.equal(card.reward_fuel, 0, `${card.slug} is paid on fuel`);
      assert.equal(card.reward_bills, 0, `${card.slug} is paid on bills`);
      assert.ok(card.point_cash.zero_note);
      assert.ok(percent > 0 && percent <= 1.1, `${card.slug}: ${percent}% is not a cash value of points`);
    }
  });

  it("suggests from 30 cards of 11 banks, and a points card among them is one counted in cash", () => {
    const pool = poolOf(catalog, "cashback", {});
    assert.equal(pool.length, 30);
    assert.equal(new Set(pool.map((card: Card) => card.bank_slug)).size, 11);
    for (const card of pool) assert.ok(card.reward_kind === "cashback" || card.point_cash, `${card.slug} is suggested with no cash value`);
    // The programmes read and not counted stay out: their points go by the shop, or their value is not cash.
    const points = pool.filter((card: Card) => card.reward_kind === "points");
    assert.deepEqual([...new Set(points.map((card: Card) => card.bank_slug))].sort(), ["alinma", "enbd"]);
    assert.ok(!pool.some((card: Card) => card.bank_slug === "amex"));
    assert.ok(!pool.some((card: Card) => /icsab|mokafaa|مكافأة|jana|المسافر/i.test(String(bySlug.get(card.slug)?.pointsProgram || ""))));
  });

  it("answers the example spending as before, and answers «الإنماء فقط» where it had no answer", () => {
    const monthly = shapes[0];
    assert.deepEqual(suggestWallet(catalog, monthly, caps, "cashback", {}).map((card: Card) => card.slug).sort(), ["bsf-lifestyle-cashback", "enbd-mazeed-platinum"]);
    const alinma = suggestWallet(catalog, monthly, caps, "cashback", { banks: ["alinma"] });
    assert.ok(alinma.length > 0 && alinma.every((card: Card) => card.bank_slug === "alinma" && card.point_cash));
    assert.ok(left(alinma, monthly) >= 1);
  });

  it("«مسبقة الدفع فقط» suggests prepaid cards only, on each of the spending shapes", () => {
    for (const monthly of shapes) {
      const wallet = suggestWallet(catalog, monthly, caps, "cashback", { prepaid: true });
      assert.ok(wallet.length > 0, JSON.stringify(monthly));
      for (const card of wallet) assert.equal((bySlug.get(card.slug) as Card).cardType, "prepaid", `${card.slug} is not prepaid`);
    }
  });

  it("holds the American Express business card as a company's card", () => {
    assert.equal(bySlug.get("amex-business")?.audience, "business");
  });

  it("has read who can take each card the suggestion is made from", () => {
    const pool = poolOf(catalog, "cashback", {}) as Card[];
    assert.deepEqual(pool.filter((card) => !CARD_CONDITIONS[card.slug]).map((card) => card.slug), []);
    assert.equal(Object.keys(CARD_CONDITIONS).length, pool.length);
  });

  // 1 Jan 2027: the cards that joined the suggestion brought their welcome texts with them.
  it("leaves no ended offer on a card the suggestion is made from", () => {
    const jan1 = new Date(2027, 0, 1);
    const pool = poolOf(catalog, "cashback", {}) as Card[];
    for (const card of pool) {
      const text = bySlug.get(card.slug)?.welcomeBonusAr ?? null;
      const last = text ? lastDayIn(text) : null;
      if (last && last < "2027-01-01") assert.notEqual(standingWelcome(text, jan1), text, `${card.slug} still says an offer that ended ${last}`);
    }
    for (const slug of ["alinma-platinum-credit", "alinma-signature-credit", "alinma-infinite-credit"]) {
      assert.ok(pool.some((card) => card.slug === slug), `${slug} is not in the suggestion`);
      assert.equal(standingWelcome(bySlug.get(slug)?.welcomeBonusAr, jan1), null, slug);
    }
    // An offer with no last day is left as its bank says it.
    assert.equal(standingWelcome(bySlug.get("alinma-travel-akthr-infinite")?.welcomeBonusAr, jan1), bySlug.get("alinma-travel-akthr-infinite")?.welcomeBonusAr);
  });
});

// 1 Jan 2027, the owner: «now lets do 1,4», then «abn»: what each bank's page says about who can take a card.
describe("what the banks' pages say about who can take a card", () => {
  const hostOf = (url: string) => new URL(url).hostname.replace(/^www\./, "");
  const slugs = Object.keys(CARD_CONDITIONS);

  it("is on file for the 30 cards read, each a card in the list, with its bank's own page and the day it was read", () => {
    assert.equal(slugs.length, 30);
    for (const slug of slugs) {
      const raw = bySlug.get(slug) as Card;
      const one = CARD_CONDITIONS[slug];
      assert.ok(raw, `${slug} is not in the list`);
      assert.equal(hostOf(one.source), hostOf(raw.sourceUrl), `${slug}: ${one.source} is not on the site of the card's own page`);
      assert.match(one.readOn, /^\d{4}-\d{2}-\d{2}$/);
      assert.ok(["unpublished", "none", "conflict", "unconfirmed"].includes(one.salary), `${slug}: ${one.salary}`);
      assert.ok(one.fullAr);
      if (one.salary === "none") assert.equal(raw.cardType, "prepaid", `${slug}: only a prepaid card was read as asking for no salary`);
    }
  });

  // 1 Jan 2027, the evening: Emirates NBD's pages name two incomes for its Infinite cards (20,000 on the card's own
  // page, 30,000 on its list of cards and its offers page). 30,000 had been written here as the bank's word from
  // one page. A figure the bank's pages do not agree on is said with both, and no card prints one figure alone.
  it("prints no salary figure as the bank's word: one card's pages name two, and both are said", () => {
    const conflicts = slugs.filter((slug) => CARD_CONDITIONS[slug].salary === "conflict");
    assert.deepEqual(conflicts, ["enbd-infinite"]);
    for (const slug of slugs) {
      const one = CARD_CONDITIONS[slug];
      const text = `${one.shortAr ?? ""} ${one.fullAr}`;
      if (one.salary === "conflict") {
        for (const figure of ["20,000", "30,000"]) assert.ok(one.shortAr.includes(figure) && one.fullAr.includes(figure), `${slug} does not say ${figure}`);
        assert.equal(hostOf(one.also), hostOf(one.source), `${slug}: the second page is not the same bank's`);
        assert.notEqual(one.also, one.source);
      } else assert.doesNotMatch(text, /\d[\d,]{3,}/, `${slug} prints a figure`);
    }
  });

  it("says in one line what the bank asks for, then what the card's page leaves unsaid about the salary", () => {
    assert.equal(acceptLine("alrajhi-platinum-cashback-plus"), "حساب جاري في الراجحي. الراتب المطلوب: صفحة البطاقة ما تذكره.");
    assert.equal(acceptLine("mobilypay-platinum-card"), "تكفي محفظة موبايلي باي.");
    assert.equal(acceptLine("stcbank-visa-platinum"), "صفحة البطاقة ما تذكر شروط القبول ولا الراتب المطلوب.");
    // A figure that stands on one page of the bank only is not printed, and is not called unpublished either.
    assert.equal(CARD_CONDITIONS["enbd-mazeed-platinum"].salary, "unconfirmed");
    assert.equal(acceptLine("enbd-mazeed-platinum"), "يطلبون شهادة راتب وكشف حساب 6 أشهر. الراتب المطلوب: ما تأكدنا منه، فاسأل البنك.");
    // No line says what a bank does or does not publish: each speaks of the page that was read.
    for (const slug of slugs) assert.doesNotMatch(acceptLine(slug) as string, /البنك ما ينشر/, slug);
    assert.equal(acceptLine("enbd-infinite"), "دخل شهري 20,000 ريال حسب صفحة البطاقة، و30,000 حسب صفحات ثانية للبنك.");
    assert.equal(acceptLine("a-card-not-read"), null);
    for (const slug of slugs) assert.ok(acceptLine(slug));
  });
});

// 1 Jan 2027: three of Alinma's cards joined the suggestion carrying, as their welcome gift, a free-issue offer
// whose last day was in November 2026. An offer is said while it stands, and not a day longer.
describe("a welcome offer is said only while it stands", () => {
  const jan1 = new Date(2027, 0, 1);

  it("reads the last day a sentence names", () => {
    assert.equal(lastDayIn("حتى 31 أكتوبر 2026 / 1-30 نوفمبر 2026"), "2026-11-30");
    assert.equal(lastDayIn("(للبطاقات المصدرة 17 سبتمبر – 30 نوفمبر 2026)"), "2026-11-30");
    assert.equal(lastDayIn("عرض نوفمبر 2026"), "2026-11-30");
    assert.equal(lastDayIn("للبطاقات الصادرة في 2026"), "2026-12-31");
    assert.equal(lastDayIn("حتى 30 فبراير 2027"), "2027-02-28");
    assert.equal(lastDayIn("خلال 90 يوماً من الإصدار"), null);
    assert.equal(lastDayIn("2000 نقطة عند إنفاق 12,025 ريال"), null, "an amount is not a year");
  });

  it("drops an offer from the day after its last day, and keeps what names no day", () => {
    const offer = "عرض: إصدار مجاني من 1 أكتوبر إلى 31 ديسمبر 2026";
    assert.equal(standingWelcome(offer, new Date(2026, 11, 31)), offer);
    assert.equal(standingWelcome(offer, jan1), null);
    assert.equal(standingWelcome(`75,000 نقطة عند إنفاق 25,000 ريال خلال 90 يوماً من الإصدار. ${offer}`, jan1), "75,000 نقطة عند إنفاق 25,000 ريال خلال 90 يوماً من الإصدار.");
    assert.equal(standingWelcome("20,000 ميل عند تفعيل البطاقة", jan1), "20,000 ميل عند تفعيل البطاقة");
    assert.equal(standingWelcome(null, jan1), null);
    assert.equal(standingWelcome("", jan1), null);
  });
});
