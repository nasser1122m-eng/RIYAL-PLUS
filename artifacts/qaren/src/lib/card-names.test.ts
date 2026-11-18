/**
 * Short card names, bank first (loop 1.2, 18 Nov 2026): the Copywriter's examples in
 * `claude/riyal-plus-default-card-words-and-short-names-2026-11-18.md` §2, and the cases found in the live catalogue.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { cardShortName } from "./card-names";

describe("short card names start with the bank", () => {
  it("follows the Copywriter's examples", () => {
    assert.equal(cardShortName("بطاقة بلاتينيوم الائتمانية", "alrajhi"), "الراجحي بلاتينيوم");
    assert.equal(cardShortName("بطاقة الأول الائتمانية للاسترداد النقدي", "sab"), "الأول كاش باك");
    assert.equal(cardShortName("بطاقة مزيد بلاتينوم الائتمانية", "enbd"), "الإمارات دبي الوطني مزيد بلاتينوم");
    assert.equal(cardShortName("بطاقة الأول – نون فيزا الائتمانية", "sab"), "الأول نون");
    assert.equal(cardShortName("الإنماء الفرسان إنفينيت", "alinma"), "الإنماء الفرسان إنفينيت");
    assert.equal(cardShortName("بطاقة الاسترداد النقدي البلاتينية الائتمانية", "saib"), "السعودي للاستثمار كاش باك بلاتينيوم");
    assert.equal(cardShortName("بطاقة موبايلي باي البلاتينية مسبقة الدفع", "mobilypay"), "موبايلي باي بلاتينيوم مسبقة الدفع");
  });
  it("names partner cards with the bank, as published", () => {
    assert.equal(cardShortName("بطاقة UEFA Champions League الائتمانية", "snb"), "الأهلي UEFA Champions League");
    assert.equal(cardShortName("بطاقة Marriott Bonvoy® الائتمانية من مصرف الراجحي", "alrajhi"), "الراجحي Marriott Bonvoy");
  });
  it("keeps the network where the name is only the network and a tier", () => {
    assert.equal(cardShortName("فيزا بلاتينوم", "anb"), "العربي فيزا بلاتينوم");
    assert.equal(cardShortName("ماستر كارد بلاتينوم", "anb"), "العربي ماستركارد بلاتينوم");
    assert.equal(cardShortName("بطاقة الأول سيجنتشر فيزا الائتمانية", "sab"), "الأول سيجنتشر فيزا");
  });
  it("drops the network where the product's name tells the cards apart", () => {
    assert.equal(cardShortName("أجواء فيزا إنفينيت", "aljazira"), "الجزيرة أجواء إنفينيت");
    assert.equal(cardShortName("بطاقة الأول بريميير ماستركارد الائتمانية", "sab"), "الأول بريميير");
  });
  it("keeps the network where two of the bank's cards would read the same", () => {
    assert.equal(cardShortName("مكافآتي ماستركارد البلاتينية", "aljazira"), "الجزيرة مكافآتي ماستركارد بلاتينيوم");
    assert.equal(cardShortName("مكافآتي فيزا البلاتينية", "aljazira"), "الجزيرة مكافآتي فيزا بلاتينيوم");
  });
  it("keeps what tells a card apart: the monthly charge, the account card", () => {
    assert.equal(cardShortName("البطاقة الائتمانية البلاتينية (الحسم الشهري)", "alinma"), "الإنماء بلاتينيوم الحسم الشهري");
    assert.notEqual(cardShortName("بطاقة الحساب بلاتينيوم", "stcbank"), cardShortName("بطاقة بلاتينيوم الائتمانية", "stcbank"));
  });
  it("never shortens the bank to «الاستثمار», and keeps a name it doesn't know as it is", () => {
    assert.doesNotMatch(cardShortName("بطاقة فيزا البلاتينية", "saib"), /^الاستثمار/);
    assert.equal(cardShortName("بطاقة جديدة الائتمانية", "xyz"), "جديدة");
  });
});
