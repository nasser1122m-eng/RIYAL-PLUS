/**
 * The offer tile's words (release A2, 18 Nov 2026): which card, the figure, the short card name and the last day.
 * Design's offer-row doc §1–2; Head of Product's words §5. Never a card the bank doesn't name.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { coveredCards, dayMonthAr, offerCardLine, offerFigure, shortCardName } from "./offer-words";

const offer = (over: Partial<{ bankSlug: string; network: "visa" | "mastercard" | null; cardsAr: string }>) => ({ bankSlug: "riyad", network: null, cardsAr: "بطاقات بنك الرياض الائتمانية", ...over });
const card = (nameAr: string, bank: string, network: "visa" | "mastercard" | "amex" | "mada" | null) => ({ nameAr, network, bank: { slug: bank } });

describe("the card line, until offers are matched card by card", () => {
  it("names the visitor's own card when the offer covers it, by bank and network", () => {
    const held = [card("بطاقة الأهلي للاسترداد النقدي الائتمانية", "snb", "mastercard"), card("كاش باك بلس سيجنتشر الائتمانية", "alrajhi", "visa")];
    const snbAll = offer({ bankSlug: "snb", cardsAr: "بطاقات SNB" });
    assert.deepEqual(coveredCards(snbAll, held).map((c) => c.bank.slug), ["snb"]);
    assert.equal(offerCardLine(snbAll, coveredCards(snbAll, held)), "على بطاقتك: الأهلي كاش باك");
    // A Visa-only offer doesn't cover his Mastercard: the bank's own words instead.
    const snbVisa = offer({ bankSlug: "snb", network: "visa", cardsAr: "بطاقات SNB فيزا" });
    assert.deepEqual(coveredCards(snbVisa, held), []);
    assert.equal(offerCardLine(snbVisa, []), "على بطاقات البنك الأهلي فيزا");
  });
  it("words the bank's cards as the bank does: all its credit cards, prepaid, mada", () => {
    assert.equal(offerCardLine(offer({}), []), "على كل بطاقات بنك الرياض الائتمانية");
    assert.equal(offerCardLine(offer({ bankSlug: "sab", cardsAr: "بطاقات الأول الائتمانية ومدى" }), []), "على كل بطاقات البنك السعودي الأول الائتمانية ومدى");
    assert.equal(offerCardLine(offer({ bankSlug: "alinma", cardsAr: "بطاقات الإنماء الائتمانية ومسبقة الدفع ومدى" }), []), "على كل بطاقات مصرف الإنماء الائتمانية ومسبقة الدفع ومدى");
    assert.equal(offerCardLine(offer({ bankSlug: "alrajhi", cardsAr: "كل بطاقات مصرف الراجحي" }), []), "على كل بطاقات مصرف الراجحي");
    assert.equal(offerCardLine(offer({ bankSlug: "sab", network: "mastercard", cardsAr: "بطاقات الأول ماستركارد الائتمانية" }), []), "على بطاقات البنك السعودي الأول ماستركارد الائتمانية");
    assert.equal(offerCardLine(offer({ bankSlug: "amex", cardsAr: "بطاقات أمريكان إكسبريس السعودية" }), []), "على بطاقات أمريكان إكسبريس");
  });
  it("never names a bank by a city: «بنك الرياض», not «الرياض»", () => {
    assert.match(offerCardLine(offer({}), []), /بنك الرياض/);
  });
  it("keeps the bank's own words for a bank not on the list", () => {
    assert.equal(offerCardLine(offer({ bankSlug: "xyz", cardsAr: "بطاقات بنك جديد" }), []), "على بطاقات بنك جديد");
    assert.equal(offerCardLine(offer({ bankSlug: "xyz", cardsAr: "بطاقات بنك جديد" }), [], "بنك جديد"), "على بطاقات بنك جديد");
  });
  it("names two of his cards, then counts the rest", () => {
    const two = [card("بطاقة أ", "snb", null), card("بطاقة ب", "snb", null)];
    assert.equal(offerCardLine(offer({ bankSlug: "snb" }), two), "على بطاقاتك: الأهلي أ والأهلي ب");
    assert.equal(offerCardLine(offer({ bankSlug: "snb" }), [...two, card("ج", "snb", null)]), "على بطاقاتك: الأهلي أ و2 ثانية");
  });
});

describe("the offer's figure and what it applies to", () => {
  it("splits the figure from what it applies to", () => {
    assert.deepEqual(offerFigure({ titleAr: "خصم 52% على رسوم التسجيل", pct: 52 }), { figure: "خصم 52%", words: null, scope: "على رسوم التسجيل" });
    assert.deepEqual(offerFigure({ titleAr: "خصم 15%", pct: 15 }), { figure: "خصم 15%", words: null, scope: null });
    assert.deepEqual(offerFigure({ titleAr: "خصم حتى 30% كل يوم اثنين", pct: 30 }), { figure: "خصم حتى 30%", words: null, scope: "كل يوم اثنين" });
    assert.deepEqual(offerFigure({ titleAr: "استرداد نقدي 7%", pct: 7 }), { figure: "كاش باك 7%", words: null, scope: null });
  });
  it("keeps the bank's own words when the offer has no percent up front", () => {
    assert.deepEqual(offerFigure({ titleAr: "اطلب أي مشروب واحصل على الثاني مجاناً", pct: null }), { figure: null, words: "اطلب أي مشروب واحصل على الثاني مجاناً", scope: null });
    // 19 Nov 2026 (brief B3.2): an amount is the figure, and its condition goes under it.
    assert.deepEqual(offerFigure({ titleAr: "خصم 100 ريال عند شراء 400 ريال", pct: null }), { figure: "خصم 100 ريال", words: null, scope: "عند شراء 400 ريال" });
    assert.deepEqual(offerFigure({ titleAr: "وفّر حتى 500 ريال", pct: null }), { figure: "وفّر حتى 500 ريال", words: null, scope: null });
    assert.deepEqual(offerFigure({ titleAr: "خصم حتى 150 دولار بحسب قيمة الشراء", pct: null }), { figure: "خصم حتى 150 دولار", words: null, scope: "بحسب قيمة الشراء" });
    assert.deepEqual(offerFigure({ titleAr: "خصم حتى 1,000 ريال", pct: null }), { figure: "خصم حتى 1,000 ريال", words: null, scope: null });
    assert.deepEqual(offerFigure({ titleAr: "خصم يصل الى 25%", pct: 25 }), { figure: "خصم حتى 25%", words: null, scope: null });
    assert.deepEqual(offerFigure({ titleAr: "10% كاش باك على حجوزات الفنادق و5% على حجوزات الطيران", pct: 10 }), { figure: "كاش باك 10%", words: null, scope: "على حجوزات الفنادق و5% على حجوزات الطيران" });
    assert.deepEqual(offerFigure({ titleAr: "حلى مجاني", pct: null }), { figure: null, words: "حلى مجاني", scope: null });
  });
});

describe("short card names and last days", () => {
  it("drops «بطاقة» and «الائتمانية», and keeps to 24 characters", () => {
    assert.equal(shortCardName("كاش باك بلس سيجنتشر الائتمانية"), "كاش باك بلس سيجنتشر");
    assert.equal(shortCardName("بطاقة الأول الائتمانية للاسترداد النقدي"), "الأول للاسترداد النقدي");
    const long = shortCardName("بطاقة فيزا سيجنتشر للسفر والتسوق من بنك الجزيرة");
    assert.ok(long.length <= 25 && long.endsWith("…"), long);
    // A cut never leaves a dash or a bracket hanging before «…».
    assert.equal(shortCardName("بطاقة الأهلي الوسام الذهبي - فيزا الائتمانية"), "الأهلي الوسام الذهبي…");
    assert.equal(shortCardName("بطاقة الإنماء الفرسان إنفينيت (فيزا) الائتمانية"), "الإنماء الفرسان إنفينيت…");
  });
  it("says the last day as a day and a month, with the year only when it isn't this one", () => {
    assert.equal(dayMonthAr("2026-12-31", "2026-11-18"), "31 ديسمبر");
    assert.equal(dayMonthAr("2027-09-01", "2026-11-18"), "1 سبتمبر 2027");
  });
});
