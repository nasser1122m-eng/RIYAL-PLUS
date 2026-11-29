import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { blank, type Commitment } from "./commitments";
import { ALTS, MOBILE_PLANS, money } from "./subs-catalog";
import { agreed, cheapestElsewhere, operatorOf, talkKind, talkOf } from "./negotiate";

const TODAY = "2026-11-29";
const plan = (id: string) => MOBILE_PLANS.find((p) => p.id === id)!;
const mobile = (id: string, amount = plan(id).price): Commitment => blank({ name: `x ${plan(id).name}`, amount, ref: { type: "mobile", plan: id } });
const typed = (name: string, amount: number, over: Partial<Commitment> = {}): Commitment => ({ ...blank({ name, amount }), ...over });

describe("where a talk is offered", () => {
  it("a phone plan, a card's fee, the gym, the rent and home internet; nothing else", () => {
    assert.equal(talkKind(mobile("stc-3plus")), "mobile");
    assert.equal(talkKind(blank({ name: "رسوم بطاقة", amount: 400, every: "year", ref: { type: "card", cardId: 7 } })), "card");
    assert.equal(talkKind(blank({ name: "النادي", amount: 350, ref: { type: "bill", bill: "gym" } })), "gym");
    assert.equal(talkKind(blank({ name: "الإيجار", amount: 20000, every: "half", ref: { type: "bill", bill: "rent" } })), "rent");
    assert.equal(talkKind(typed("إنترنت البيت", 290)), "internet");
    // One public price for everyone: nothing to negotiate.
    assert.equal(talkKind(blank({ name: "Netflix Premium", amount: 71, ref: { type: "service", service: "netflix", plan: "premium" } })), null);
    // The tariff is the same for every home.
    assert.equal(talkKind(blank({ name: "الكهرباء", amount: 400, ref: { type: "bill", bill: "power" } })), null);
    assert.equal(talkKind(blank({ name: "الماء", amount: 90, ref: { type: "bill", bill: "water" } })), null);
    assert.equal(talkKind(typed("اشتراك النادي الأدبي", 50)), null);
  });

  it("never for insurance or an instalment, whatever else its name holds", () => {
    for (const name of ["تأمين السيارة", "تامين طبي", "قسط", "قسط: TABBY", "قسط جوال stc", "تمويل شخصي", "Tamara installment", "Car insurance"]) assert.equal(talkKind(typed(name, 500)), null, name);
  });

  it("never for one he paused or cancelled", () => {
    assert.equal(talkKind({ ...mobile("stc-3plus"), status: "paused" }), null);
    assert.equal(talkKind({ ...mobile("stc-3plus"), status: "cancelled" }), null);
  });

  it("a phone company is known by its name on what his statement found; its wallet, its bank and its TV are not a line", () => {
    assert.equal(operatorOf(typed("STC", 230)), "stc");
    assert.equal(operatorOf(typed("stc", 230)), "stc");
    assert.equal(operatorOf(typed("Mobily", 172.5)), "mobily");
    assert.equal(operatorOf(typed("موبايلي", 172.5)), "mobily");
    assert.equal(operatorOf(typed("زين", 120)), "zain");
    assert.equal(operatorOf(typed("ZAIN KSA", 120)), "zain");
    assert.equal(operatorOf(typed("Virgin Mobile", 138)), "virgin");
    assert.equal(operatorOf(typed("سلام", 113.85)), "salam");
    assert.equal(operatorOf(typed("فاتورة موبايلي", 172.5)), "mobily");
    assert.equal(operatorOf(typed("اس تي سي", 230)), "stc");
    assert.equal(operatorOf(typed("SADAD - STC 0551", 230)), "stc");
    assert.equal(operatorOf(typed("STC STORE RIYADH", 230)), null, "words we do not know beside the name: not taken for the line");
    // «زين» and «سلام» are everyday words: a shop or a person named with one is no phone line.
    for (const name of ["STC PAY", "stc bank", "stc tv", "stc play", "اس تي سي باي", "Mobily Pay", "زين العابدين للمقاولات", "مطعم زين الشام", "Amazing store", "مستشفى السلام", "مغسلة سلام", "Zain Fiber", "إنترنت stc"]) assert.equal(operatorOf(typed(name, 100)), null, name);
    for (const name of ["STC PAY", "stc bank", "stc tv"]) assert.equal(talkKind(typed(name, 100)), null, name);
    assert.equal(talkKind(typed("STC", 230)), "mobile");
    assert.equal(talkKind(typed("فاتورة الجوال", 230)), "mobile");
  });
});

describe("what he leans on is a published price, or what he told us", () => {
  it("another company's cheaper plan for the same need is the lever and the amount asked for", () => {
    const c = mobile("virgin-200"); // 230 a month, 90 GB
    const t = talkOf(c, [c], TODAY)!;
    const other = cheapestElsewhere(90, 230, "virgin")!;
    assert.ok(other != null && other.brand !== "virgin" && other.price < 230 && (other.dataGb == null || other.dataGb >= 90));
    assert.equal(t.target, other.price);
    assert.equal(t.yearly, (230 - other.price) * 12);
    assert.equal(t.levers.length, 1);
    assert.ok(t.levers[0].source && /^https:\/\//.test(t.levers[0].source!), "the lever carries its page");
    assert.match(t.levers[0].readOn ?? "", /^\d{4}-\d{2}-\d{2}$/);
    assert.ok(t.messages[0].textAr.includes(String(other.price)) || t.messages[0].textAr.includes(other.price.toLocaleString("en-US")));
    assert.equal(t.askNeed, false);
  });

  it("his own plan published for less than he pays comes first, and is the amount asked for", () => {
    const zain = plan("zain-180"); // the page shows it at a discount: he may still be paying the old price
    assert.ok(zain.was && zain.was > zain.price);
    const c = mobile("zain-180", zain.was);
    const t = talkOf(c, [c], TODAY)!;
    assert.equal(t.target, zain.price);
    assert.match(t.levers[0].textAr, /^باقتك نفسها/);
    assert.equal(t.yearly, (zain.was! - zain.price) * 12);
    assert.match(t.messages[0].textAr, /الباقة نفسها منشورة عندكم/);
  });

  it("with nothing cheaper published, he asks without a figure, and no figure is invented", () => {
    const cheapest = [...MOBILE_PLANS].sort((a, b) => a.price - b.price)[0];
    const c = mobile(cheapest.id);
    const t = talkOf(c, [c], TODAY)!;
    assert.equal(t.target, null);
    assert.equal(t.yearly, null);
    assert.deepEqual(t.levers, []);
    // The only numbers in the message are his own: what he pays, and his plan's name.
    const bare = t.messages[0].textAr.replace(cheapest.price.toLocaleString("en-US", { minimumFractionDigits: 2 }), "").replace(String(cheapest.price), "").replace(cheapest.name, "");
    assert.doesNotMatch(bare, /\d/, bare);
    assert.match(t.messages[0].textAr, /ريال بالشهر/);
  });

  it("a line his statement found, with no plan: the need is asked, and the lever comes once he says it", () => {
    const c = typed("STC", 230);
    const before = talkOf(c, [c], TODAY)!;
    assert.equal(before.askNeed, true);
    assert.equal(before.target, null);
    assert.deepEqual(before.levers, []);
    const after = talkOf({ ...c, needGb: 30 }, [c], TODAY)!;
    const other = cheapestElsewhere(30, 230, "stc")!;
    assert.equal(after.target, other.price);
    assert.ok(other.brand !== "stc");
    assert.equal(after.whoAr, "stc");
  });

  it("a card's fee: a message to the bank, no figure of ours, and no claim about what banks do", () => {
    const c = blank({ name: "رسوم الراجحي سيجنتشر", amount: 400, every: "year", ref: { type: "card", cardId: 7 } });
    const t = talkOf(c, [c], TODAY)!;
    assert.equal(t.kind, "card");
    assert.equal(t.target, null);
    assert.match(t.messages[0].textAr, /عندي بطاقة الراجحي سيجنتشر ورسومها 400 ريال بالسنة/);
    assert.doesNotMatch(t.messages[0].textAr, /رسوم رسوم/);
    // A card whose own name starts with «بطاقة» is not called «بطاقة بطاقة».
    const named = blank({ name: "رسوم بطاقة الأول بلاتينيوم", amount: 300, every: "year", ref: { type: "card", cardId: 8 } });
    assert.match(talkOf(named, [named], TODAY)!.messages[0].textAr, /عندي بطاقة الأول بلاتينيوم ورسومها/);
    assert.doesNotMatch(talkOf(named, [named], TODAY)!.messages[0].textAr, /بطاقة بطاقة/);
  });

  it("the gym: the cheapest published one under what he pays is the lever; the rent: the official pages are", () => {
    const gym = blank({ name: "النادي", amount: 600, ref: { type: "bill", bill: "gym" } });
    const g = talkOf(gym, [gym], TODAY)!;
    assert.equal(g.levers.length, 1);
    assert.ok(g.levers[0].source);
    // What he quotes to his gym is a regular published price, never a seasonal offer's (it may have ended).
    const quoted = ALTS.filter((a) => a.bill === "gym").flatMap((a) => a.plans.map((p) => money(p.price)));
    const offers = ALTS.filter((a) => a.bill === "gym").flatMap((a) => a.plans.flatMap((p) => (p.offer ? [money(p.offer.price)] : [])));
    assert.ok(quoted.some((q) => g.levers[0].textAr.includes(q)), g.levers[0].textAr);
    assert.ok(!offers.some((q) => g.levers[0].textAr.includes(q) || g.messages[0].textAr.includes(q)), g.messages[0].textAr);
    // A gym that already costs less than every published one gets no figure at all.
    const cheap = blank({ name: "النادي", amount: 100, ref: { type: "bill", bill: "gym" } });
    assert.deepEqual(talkOf(cheap, [cheap], TODAY)!.levers, []);
    const rent = blank({ name: "الإيجار", amount: 20000, every: "half", ref: { type: "bill", bill: "rent" } });
    const r = talkOf(rent, [rent], TODAY)!;
    assert.ok(r.levers.length >= 2 && r.levers.every((l) => !!l.source));
    assert.equal(r.messages.length, 3);
  });

  it("every talk has three messages in order, each a full sentence he can send as it is", () => {
    const all = [mobile("stc-3plus"), typed("STC", 230), typed("إنترنت البيت", 290), blank({ name: "رسوم بطاقة", amount: 400, every: "year", ref: { type: "card", cardId: 7 } }), blank({ name: "النادي", amount: 350, ref: { type: "bill", bill: "gym" } }), blank({ name: "الإيجار", amount: 20000, every: "half", ref: { type: "bill", bill: "rent" } })];
    for (const c of all) {
      const t = talkOf(c, all, TODAY)!;
      assert.deepEqual(t.messages.map((m) => m.id), ["open", "push", "close"], c.name);
      for (const m of t.messages) {
        assert.ok(m.textAr.length >= 30 && m.textAr.length <= 420, `${c.name} ${m.id}: ${m.textAr.length}`);
        assert.doesNotMatch(m.textAr, /undefined|null|NaN|\$\{/, `${c.name} ${m.id}`);
        assert.doesNotMatch(m.textAr, /ريال\+/, "the message is his own: our name is not in it");
      }
      assert.ok(t.whereAr.length > 10 && t.whoAr.length > 1);
    }
  });
});

describe("what came of it", () => {
  it("a lower amount is kept, and what it keeps a year is added to what he saved", () => {
    const c = mobile("stc-3plus");
    const after = agreed(c, 180);
    assert.equal(after.amount, 180);
    assert.equal(after.switched, (225 - 180) * 12);
    assert.equal(agreed({ ...c, switched: 100 }, 200).switched, 100 + 25 * 12);
  });
  it("an amount that is not lower changes nothing", () => {
    const c = mobile("stc-3plus");
    assert.equal(agreed(c, 225), c);
    assert.equal(agreed(c, 300), c);
    assert.equal(agreed(c, 0), c);
  });
  it("a yearly fee brought down counts once a year", () => {
    const c = blank({ name: "رسوم بطاقة", amount: 400, every: "year", ref: { type: "card", cardId: 7 } });
    assert.equal(agreed(c, 150).switched, 250);
  });
});
