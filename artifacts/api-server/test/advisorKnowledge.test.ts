/**
 * «ريال بلس» answering from the whole catalogue (src/lib/advisor/knowledge.ts), on a snapshot of 116 real cards
 * (test/fixtures/advisor-cards.json, 3 Nov 2026). Pure: no database, no model.
 *
 * What must hold: a question is routed by what it names (bank, card, programme, trip, balance of miles); every
 * figure in an answer is one the catalogue or the calculator produced; a ranking states its criterion; salary
 * and approval are never discussed; and the model's wording is thrown away when it changes a number.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, it } from "node:test";
import type { CreditCard } from "@workspace/api-zod";
import { extractNumbers } from "../src/ai/llm";
import { alfursanOptions } from "../src/lib/advisor/awards";
import { distinctiveWords, guardWording, know, type KnowCatalog } from "../src/lib/advisor/knowledge";
import { categoryCapsFor } from "../src/lib/advisor/programs";
import type { ScorableCard } from "../src/lib/scoring";

const cards = JSON.parse(readFileSync(resolve(process.cwd(), "artifacts/api-server/test/fixtures/advisor-cards.json"), "utf8")) as CreditCard[];
const catalog: KnowCatalog = {
  cards,
  scorable: (c): ScorableCard => ({
    id: c.id,
    nameAr: c.nameAr,
    annualFee: c.annualFee,
    firstYearFree: c.firstYearFree,
    minSalary: c.minSalary,
    cashbackRate: c.cashbackRate,
    cashbackMaxMonthly: c.cashbackMaxMonthly,
    pointsProgram: c.pointsProgram,
    pointsPerRiyal: c.pointsPerRiyal,
    pointValueSar: c.pointValueSar,
    milesProgram: c.milesProgram,
    milesPerRiyal: c.milesPerRiyal,
    loungeAccess: c.loungeAccess,
    foreignTxFee: c.foreignTxFee,
    earnRates: c.earnRates,
    categories: c.categories,
    welcomeBonusAr: c.welcomeBonusAr,
    categoryCapsMonthly: categoryCapsFor(c.nameAr),
  }),
  isCredit: (c) => c.cardType === "credit" || c.cardType === "charge",
};
const ask = (q: string, spend?: Parameters<typeof know>[2]) => know(q, catalog, spend);
const bySlug = (slug: string) => cards.find((c) => c.slug === slug)!;

describe("what a question is about", () => {
  it("a bank and FX fees: that bank's cards, with their fee", () => {
    const r = ask("هل بطاقة الراجحي تنفع برا وكم رسوم العملة؟")!;
    assert.equal(r.topic, "bank");
    assert.ok(r.general);
    assert.ok(r.cards.length > 0 && r.cards.every((c) => c.bankNameAr === "مصرف الراجحي"));
    assert.match(r.answerAr, /رسوم عملتها الأجنبية 2%/);
    assert.match(r.answerAr, /فتنقبل برا السعودية/);
  });

  it("a trip abroad: the lowest FX fee first, and the criterion is stated", () => {
    const r = ask("مسافر لندن الشهر الجاي، وش أحسن بطاقة؟")!;
    assert.equal(r.topic, "abroad");
    assert.equal(r.criterionAr, "مرتّبة على أقل رسوم عملة أجنبية، ثم أقل رسوم سنوية.");
    const fees = r.cards.map((c) => cards.find((x) => x.id === c.id)!.foreignTxFee!);
    assert.deepEqual(fees, [...fees].sort((a, b) => a - b));
    assert.equal(fees[0], Math.min(...cards.filter(catalog.isCredit).map((c) => c.foreignTxFee ?? 99)));
    assert.match(r.answerAr, /قل لي كم بتصرف برا/);
  });

  it("a riyal amount abroad: the fee is worked out from the card's own percentage", () => {
    const r = ask("لو صرفت 10 آلاف برا كم تكلّفني رسوم العملة؟")!;
    assert.match(r.answerAr, /على 10,000 ريال برا: بطاقة 2% تكلّفك 200 ريال رسوم عملة/);
  });

  it("«مصرف» is not Egypt, «في الرياض» is not Riyad Bank, «الشهري» names no card", () => {
    assert.equal(ask("أفضل بطاقة من مصرف الإنماء للبنزين")!.topic, "bank");
    assert.equal(ask("وش أفضل بطاقة في الرياض؟")!.topic, "value");
    assert.equal(ask("كم القسط الشهري للبطاقة"), null);
    assert.equal(ask("وش أكثر بطاقة يستخدمونها الناس"), null);
  });

  it("a card named with its bank and tier is that one card, whatever the spelling", () => {
    const r = ask("الفرق بين سيجنتشر الراجحي وإنفينيت الراجحي")!;
    assert.equal(r.topic, "compare");
    assert.deepEqual(r.cards.map((c) => c.slug).sort(), ["alrajhi-infinite-credit", "alrajhi-signature-credit"].sort());
    const one = ask("بطاقة الرياض سيجنتشر فيها صالات؟")!;
    assert.equal(one.topic, "card");
    assert.equal(one.cards[0].bankNameAr, "بنك الرياض");
  });

  it("asking for the best of a kind ranks; it does not pick the cards whose name holds the word", () => {
    const r = ask("أفضل بطاقة كاش باك من الراجحي")!;
    assert.equal(r.topic, "bank");
    assert.match(r.criterionAr!, /^مرتّبة على اللي يبقى لك على سنتين بعد الرسوم/);
  });

  it("questions about what is on screen are left to the on-screen reader", () => {
    for (const q of ["كم الرسوم؟", "وش الفرق بينها؟", "ليش بطاقتين؟", "8000", "وش رأيك في الأسهم؟"]) assert.equal(ask(q)?.general ?? false, false, q);
  });

  it("approval is never discussed, and the word «راتب» is never said back", () => {
    const r = ask("هل يقبلوني براتب 5000؟")!;
    assert.equal(r.topic, "eligibility");
    assert.doesNotMatch(r.answerAr, /راتب/);
    assert.equal(r.cards.length, 0);
  });
});

describe("miles and points on hand", () => {
  it("50,000 AlFursan miles: the value range and what the chart covers", () => {
    const r = ask("عندي 50 ألف ميل الفرسان وين أروح؟")!;
    assert.equal(r.topic, "units");
    assert.equal(r.phrase, false);
    assert.match(r.answerAr, /من 2,000 ريال إلى 5,000 ريال/);
    assert.match(r.answerAr, /رحلتين ذهاب وعودة إلى أوروبا/);
    assert.match(r.answerAr, /5 رحلات ذهاب وعودة داخل السعودية/);
    assert.match(r.answerAr, /درجة أعمال باتجاه واحد إلى أوروبا \(44,000 ميل\)/);
    assert.equal(r.sources.length, 2);
  });

  it("a destination is answered for that zone", () => {
    const r = ask("عندي 30 الف ميل الفرسان تكفي لندن؟")!;
    assert.match(r.answerAr, /أوروبا سياحي بمستوى Reward يطلب 12,000 ميل للاتجاه، فأميالك تكفي رحلة وحدة ذهاب وعودة/);
    assert.match(r.answerAr, /ودرجة الأعمال 44,000 ميل للاتجاه، وما تكفي/);
  });

  it("the chart arithmetic", () => {
    const o = Object.fromEntries(alfursanOptions(50_000).map((x) => [x.zone.key, x]));
    assert.equal(o.domestic.economyReturns, 5);
    assert.equal(o.europe.economyReturns, 2);
    assert.equal(o.europe.businessOneWays, 1);
    assert.equal(o["north-america"].economyReturns, 1);
    assert.equal(alfursanOptions(4_000).length, 0);
  });

  it("points are valued by their programme, and the programme can come from the bank", () => {
    assert.match(ask("عندي 20 ألف نقطة مكافأة كم تسوى؟")!.answerAr, /تسوى من 40 ريال \(كاش\) إلى 80 ريال \(قسائم\)/);
    assert.match(ask("كم تسوى 100 الف نقطة في الاهلي")!.answerAr, /من 800 ريال \(كاش\) إلى 1,000 ريال \(قسائم\)/);
    assert.match(ask("عندي خمسين الف نقطة")!.answerAr, /في أي برنامج أو أي بنك/);
  });
});

describe("rankings", () => {
  it("uses the visitor's own spend when there is one, and says which spend it used", () => {
    const typical = ask("وش أفضل بطاقة كاش باك؟")!;
    assert.ok(typical.askSpend);
    assert.match(typical.criterionAr!, /على صرف 5,000 ريال بالشهر متوزّع على المصاريف المعتادة داخل السعودية/);
    const own = know("وش أفضل بطاقة كاش باك؟", catalog, { spend: { monthlyTotal: 12000, dining: 3000, groceries: 3000, fuel: 0, online: 0, shopping: 0, travel: 0, international: 0 } })!;
    assert.equal(own.askSpend, false);
    assert.match(own.criterionAr!, /على صرفك 12,000 ريال بالشهر/);
  });

  it("conditions narrow the pool", () => {
    const free = ask("ابي بطاقة بدون رسوم")!;
    assert.ok(free.cards.every((c) => cards.find((x) => x.id === c.id)!.annualFee === 0));
    const islamic = ask("أفضل بطاقة إسلامية للمطاعم")!;
    assert.ok(islamic.cards.every((c) => cards.find((x) => x.id === c.id)!.isIslamic));
    const fursan = ask("وش أفضل بطاقة تجمع أميال الفرسان؟")!;
    assert.ok(fursan.cards.every((c) => /fursan|فرسان/i.test(cards.find((x) => x.id === c.id)!.milesProgram ?? "")));
  });

  it("lounge cards are ordered by annual fee, and a count is never invented", () => {
    const r = ask("أي بطاقة فيها صالات مطارات؟")!;
    const fees = r.cards.map((c) => cards.find((x) => x.id === c.id)!.annualFee ?? 1e9);
    assert.deepEqual(fees, [...fees].sort((a, b) => a - b));
    for (const c of r.cards) if (cards.find((x) => x.id === c.id)!.loungeVisitsPerYear == null) assert.doesNotMatch(c.factAr, /زيار/);
  });

  it("every card shown carries its bank's page and the date of our record", () => {
    for (const q of ["أي بطاقة أقل رسوم عملة؟", "بطاقات الأهلي", "أفضل بطاقة للمطاعم"]) {
      const r = ask(q)!;
      assert.ok(r.cards.length > 0, q);
      for (const c of r.cards) {
        assert.ok(c.sourceUrl?.startsWith("http"), `${q}: ${c.nameAr}`);
        assert.ok(c.updatedAt, `${q}: ${c.nameAr}`);
      }
    }
  });
});

describe("no number is invented", () => {
  const questions = [
    "هل بطاقة الراجحي تنفع برا وكم رسوم العملة؟",
    "مسافر لندن الشهر الجاي، وش أحسن بطاقة؟",
    "وش أفضل بطاقة كاش باك؟",
    "أي بطاقة فيها صالات مطارات؟",
    "الفرق بين سيجنتشر الراجحي وإنفينيت الراجحي",
    "بطاقة فيها تأمين سفر",
    "وش أفضل عرض ترحيبي؟",
  ];

  it("the ready answer only uses numbers from the facts, the question or its own arithmetic", () => {
    for (const q of questions) {
      const r = ask(q)!;
      for (const n of extractNumbers(r.answerAr)) assert.ok(r.allowed.has(n), `${q}: ${n}`);
      assert.ok(guardWording(r.fullAr, r), q);
    }
  });

  it("wording that changes a figure, borrows another card's figure or names an unknown card is dropped", () => {
    const r = ask("الفرق بين سيجنتشر الراجحي وإنفينيت الراجحي")!;
    const sig = bySlug("alrajhi-signature-credit");
    const inf = bySlug("alrajhi-infinite-credit");
    assert.ok(guardWording(`«${sig.nameAr}» من الراجحي رسومها السنوية ${sig.annualFee} ريال.\n«${inf.nameAr}» رسومها ${inf.annualFee} ريال.`, r));
    assert.equal(guardWording(`«${sig.nameAr}» رسومها السنوية 123 ريال.`, r), false, "an invented figure");
    assert.equal(guardWording(`«${sig.nameAr}» رسومها السنوية ${inf.annualFee} ريال.`, r), false, "the other card's fee");
    assert.equal(guardWording("«بطاقة الأحلام الذهبية» أفضل منهم.", r), false, "a card that is not in the facts");
  });

  it("card names are read from distinctive words only", () => {
    const words = distinctiveWords(cards);
    for (const common of ["فيه", "شهري", "اكثر", "سفر", "كاش", "بلاتينيوم", "طيران", "ناس"]) assert.ok(!words.includes(common), common);
  });
});
