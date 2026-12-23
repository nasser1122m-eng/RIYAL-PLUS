import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { alternativesOf, blank, type Commitment } from "./commitments";
import { ALTS, MOBILE_PLANS, NET_PLANS, money, wholeRiyals, yearOfPlan } from "./subs-catalog";
import { agreed, backed, canSaveOf, cheapestAtHis, cheapestElsewhere, moved, operatorOf, talkKind, talkOf } from "./negotiate";

const TODAY = "2026-11-29";
const plan = (id: string) => MOBILE_PLANS.find((p) => p.id === id)!;
const mobile = (id: string, amount = plan(id).price): Commitment => blank({ name: `x ${plan(id).name}`, amount, ref: { type: "mobile", plan: id } });
const typed = (name: string, amount: number, over: Partial<Commitment> = {}): Commitment => ({ ...blank({ name, amount }), ...over });

describe("where a talk is offered", () => {
  it("what can be brought down: a phone plan, home internet, the gym and a card's fee; nothing else", () => {
    assert.equal(talkKind(mobile("stc-3plus")), "mobile");
    assert.equal(talkKind(blank({ name: "رسوم بطاقة", amount: 400, every: "year", ref: { type: "card", cardId: 7 } })), "card");
    assert.equal(talkKind(blank({ name: "النادي", amount: 350, ref: { type: "bill", bill: "gym" } })), "gym");
    assert.equal(talkKind(typed("إنترنت البيت", 290)), "internet");
    // One public price for everyone: nothing to negotiate.
    assert.equal(talkKind(blank({ name: "Netflix Premium", amount: 71, ref: { type: "service", service: "netflix", plan: "premium" } })), null);
    assert.equal(talkKind(typed("اشتراك النادي الأدبي", 50)), null);
  });

  it("what cannot be brought down is never offered a talk: electricity, water and the rent (the owner, 29 Nov 2026)", () => {
    const rent = blank({ name: "الإيجار", amount: 20000, every: "half", ref: { type: "bill", bill: "rent" } });
    const power = blank({ name: "الكهرباء", amount: 400, ref: { type: "bill", bill: "power" } });
    const water = blank({ name: "الماء", amount: 90, ref: { type: "bill", bill: "water" } });
    for (const c of [rent, power, water]) {
      assert.equal(talkKind(c), null, c.name);
      assert.equal(talkOf(c, [c], TODAY), null, c.name);
    }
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
    assert.equal(t.ask, null);
    assert.equal(t.waiting, false);
  });

  it("his own plan published for less than he pays comes first, and is the amount asked for", () => {
    // 23 Dec 2026: Zain's page no longer shows this plan at a discount. The case stands whenever he pays more than
    // the page shows for his own plan (an older price, say).
    const zain = plan("zain-180");
    const paid = zain.price + 10;
    const c = mobile("zain-180", paid);
    const t = talkOf(c, [c], TODAY)!;
    assert.equal(t.target, zain.price);
    assert.match(t.levers[0].textAr, /^باقتك نفسها/);
    assert.equal(t.yearly, (paid - zain.price) * 12);
    assert.match(t.messages[0].textAr, /الباقة نفسها منشورة عندكم/);
  });

  it("with nothing cheaper published, he asks without a figure, and no figure is invented", () => {
    const cheapest = [...MOBILE_PLANS].sort((a, b) => a.price - b.price)[0];
    const c = mobile(cheapest.id);
    const t = talkOf(c, [c], TODAY)!;
    assert.equal(t.target, null);
    assert.equal(t.yearly, null);
    assert.deepEqual(t.levers, []);
    assert.equal(t.sure, null);
    assert.equal(backed(t), false, "nothing to lean on: his to open from the menu, not listed among what he can save on");
    // The only numbers in the message are his own: what he pays, and his plan's name.
    const bare = t.messages[0].textAr.replace(cheapest.price.toLocaleString("en-US", { minimumFractionDigits: 2 }), "").replace(String(cheapest.price), "").replace(cheapest.name, "");
    assert.doesNotMatch(bare, /\d/, bare);
    assert.match(t.messages[0].textAr, /ريال بالشهر/);
  });

  it("a line his statement found, with no plan: the need is asked, and the lever comes once he says it", () => {
    const c = typed("STC", 230);
    const before = talkOf(c, [c], TODAY)!;
    assert.equal(before.ask, "gb");
    assert.equal(before.waiting, true);
    assert.equal(before.target, null);
    assert.deepEqual(before.levers, []);
    assert.equal(backed(before), true, "a question still to answer keeps its place");
    const after = talkOf({ ...c, needGb: 30 }, [c], TODAY)!;
    const other = cheapestElsewhere(30, 230, "stc")!;
    assert.equal(after.waiting, false);
    assert.equal(after.ask, "gb", "the question stays, so he can change his answer");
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

  it("the gym: the cheapest published one under what he pays is the lever, and what he can move to", () => {
    const gym = blank({ name: "النادي", amount: 600, ref: { type: "bill", bill: "gym" } });
    const g = talkOf(gym, [gym], TODAY)!;
    assert.equal(g.levers.length, 1);
    assert.ok(g.levers[0].source);
    // What he quotes to his gym is a regular published price, never a seasonal offer's (it may have ended).
    const quoted = ALTS.filter((a) => a.bill === "gym").flatMap((a) => a.plans.map((p) => money(p.price)));
    const offers = ALTS.filter((a) => a.bill === "gym").flatMap((a) => a.plans.flatMap((p) => (p.offer ? [money(p.offer.price)] : [])));
    assert.ok(quoted.some((q) => g.levers[0].textAr.includes(q)), g.levers[0].textAr);
    assert.ok(!offers.some((q) => g.levers[0].textAr.includes(q) || g.messages[0].textAr.includes(q)), g.messages[0].textAr);
    // Moving to it is what is sure: what he pays a year, less its regular price for a year.
    const mv = g.levers[0].move!;
    assert.ok(mv && mv.yearly > 0 && mv.amount > 0 && (mv.every === "month" || mv.every === "year"));
    assert.equal(g.sure, mv.yearly);
    assert.equal(mv.yearly, 600 * 12 - (mv.every === "month" ? mv.amount * 12 : mv.amount));
    assert.match(g.moveNoteAr ?? "", /الرياض/);
    // A gym that already costs less than every published one gets no figure at all, and is not listed.
    const cheap = blank({ name: "النادي", amount: 100, ref: { type: "bill", bill: "gym" } });
    const none = talkOf(cheap, [cheap], TODAY)!;
    assert.deepEqual(none.levers, []);
    assert.equal(none.sure, null);
    assert.equal(backed(none), false);
    assert.equal(none.messages.length, 3, "the talk is still his to open");
  });

  it("every talk has three messages in order, each a full sentence he can send as it is", () => {
    const all = [mobile("stc-3plus"), typed("STC", 230), typed("STC", 230, { needGb: 30 }), typed("إنترنت البيت", 290), typed("إنترنت البيت", 402.5, { needMbps: 300 }), typed("إنترنت stc", 402.5, { needMbps: 300 }), blank({ name: "رسوم بطاقة", amount: 400, every: "year", ref: { type: "card", cardId: 7 } }), blank({ name: "النادي", amount: 350, ref: { type: "bill", bill: "gym" } })];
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

describe("a plan priced by thirty days is weighed by what a year of it costs", () => {
  it("the cheapest for a need is by the year, not by the figure on the page", () => {
    const salam = plan("salam-99");
    const m100 = plan("mobily-100");
    assert.ok(salam.price < m100.price, "Salam's page shows the lower figure");
    assert.ok(yearOfPlan(salam) > yearOfPlan(m100), "and a year of it costs more: 365 days of a thirty-day price");
    // 23 Dec 2026: Yaqoot's 90 riyals are for four weeks, thirteen payments a year (97.77 by the calendar month):
    // still the least for 30 GB, and weighed by its year like the others.
    const yaqoot = plan("yaqoot-x");
    assert.ok(Math.abs(yearOfPlan(yaqoot) - (90 * 365) / 28) < 0.001);
    assert.equal(cheapestElsewhere(30, 262, "stc")!.id, "yaqoot-x");
    // A riyal under his bill on its page is no saving in a year: Salam's figure is not offered as one.
    assert.notEqual(cheapestElsewhere(30, m100.price, "mobily")?.id, "salam-99");
    assert.equal(cheapestAtHis("salam", 30, salam.price + 1, null), null);
  });

  it("what a move to it keeps is his year less 365 days of it", () => {
    const yaqoot = plan("yaqoot-x"); // 30 GB, sold by four weeks: the plan that covers 30 for the least
    const c = typed("STC", 145, { needGb: 30 });
    const t = talkOf(c, [c], TODAY)!;
    const lever = t.levers.find((l) => l.move?.ref?.type === "mobile" && l.move.ref.plan === yaqoot.id)!;
    assert.ok(Math.abs(lever.move!.yearly - (145 * 12 - yearOfPlan(yaqoot))) < 0.01, String(lever.move!.yearly));
    assert.ok(t.sure != null && t.sure < (145 - yaqoot.price) * 12, "never the page's figure times twelve");
  });
});

describe("what is sure: the published price he can move to when they refuse", () => {
  it("another company's plan: the move is its plan, and what it keeps a year is the sure figure", () => {
    const c = mobile("virgin-200"); // 230 a month, 90 GB
    const t = talkOf(c, [c], TODAY)!;
    const other = cheapestElsewhere(90, 230, "virgin")!;
    const lever = t.levers.find((l) => l.move)!;
    assert.deepEqual(lever.move!.ref, { type: "mobile", plan: other.id });
    assert.equal(lever.move!.amount, other.price);
    assert.equal(lever.move!.every, "month");
    assert.equal(t.sure, (230 - other.price) * 12);
    assert.equal(backed(t), true);
    // The line about moving a number is CST's own rule, with its page and the day it was read.
    assert.match(t.moveNoteAr ?? "", /رقمك يبقى معك/);
    assert.match(t.moveSource?.url ?? "", /^https:\/\/www\.cst\.gov\.sa\//);
    assert.match(t.moveSource?.readOn ?? "", /^\d{4}-\d{2}-\d{2}$/);
  });

  it("his own plan published for less is a price to ask for, not one to move to", () => {
    const zain = plan("zain-180");
    const c = mobile("zain-180", zain.price + 10);
    const t = talkOf(c, [c], TODAY)!;
    assert.equal(t.levers[0].move, undefined);
    assert.equal(t.target, zain.price);
  });

  it("a cheaper plan of his own company that covers his need comes before another company's", () => {
    const c = typed("STC", 230, { needGb: 30 });
    const t = talkOf(c, [c], TODAY)!;
    const same = cheapestAtHis("stc", 30, 230, null)!;
    const other = cheapestElsewhere(30, 230, "stc")!;
    assert.ok(same.brand === "stc" && same.price < 230 && (same.dataGb == null || same.dataGb >= 30));
    assert.match(t.levers[0].textAr, /^عند stc نفسها/);
    assert.deepEqual(t.levers[0].move!.ref, { type: "mobile", plan: same.id });
    assert.deepEqual(t.levers[1].move!.ref, { type: "mobile", plan: other.id });
    // What a move keeps is by the year of each plan as it is sold (the other is by four weeks since 23 Dec 2026).
    assert.equal(t.sure, Math.round(Math.max(230 * 12 - yearOfPlan(same), 230 * 12 - yearOfPlan(other)) * 100) / 100);
    assert.equal(t.target, Math.min(same.price, other.price));
    assert.match(t.messages[0].textAr, new RegExp(`عندكم باقة ${same.name}`));
    assert.match(t.messages[0].textAr, /أو تحولوني لباقة/);
  });

  it("moving turns the commitment into the published plan, and adds what it keeps to what he saved", () => {
    const c = typed("STC", 230, { needGb: 30, switched: 50 });
    const t = talkOf(c, [c], TODAY)!;
    const mv = t.levers[1].move!;
    const after = moved(c, mv);
    assert.equal(after.amount, mv.amount);
    assert.equal(after.every, "month");
    assert.deepEqual(after.ref, mv.ref);
    assert.equal(after.name, mv.name);
    assert.equal(after.switched, Math.round((50 + mv.yearly) * 100) / 100);
    assert.equal(after.id, c.id);
    // Once he is on the published plan, it is no longer a line whose need we ask.
    assert.equal(talkOf(after, [after], TODAY)!.ask, null);
  });

  it("a card's fee has no published price to move to: the talk keeps its place, with no sure figure", () => {
    const c = blank({ name: "رسوم بطاقة", amount: 400, every: "year", ref: { type: "card", cardId: 7 } });
    const t = talkOf(c, [c], TODAY)!;
    assert.equal(t.sure, null);
    assert.equal(backed(t), true);
  });
});

describe("home internet: the speed that is enough for him, then the published prices", () => {
  const net = (amount: number, over: Partial<Commitment> = {}, name = "إنترنت البيت") => typed(name, amount, over);

  it("asks the speed first, and finds nothing until he says it", () => {
    const c = net(402.5);
    const t = talkOf(c, [c], TODAY)!;
    assert.equal(t.kind, "internet");
    assert.equal(t.ask, "mbps");
    assert.equal(t.waiting, true);
    assert.deepEqual(t.levers, []);
    assert.equal(t.sure, null);
    assert.equal(backed(t), true);
  });

  it("a lower speed that is enough: the published plans under what he pays, and what moving keeps him", () => {
    const c = net(402.5, { needMbps: 300 });
    const t = talkOf(c, [c], TODAY)!;
    const movable = t.levers.filter((l) => l.move);
    assert.equal(movable.length, 2, "one plan from each company");
    for (const l of movable) {
      assert.match(l.source ?? "", /^https:\/\/(www\.)?(stc|mobily)\.com\.sa\//);
      assert.equal(l.move!.amount, 287.5);
      assert.equal(l.move!.yearly, (402.5 - 287.5) * 12);
      assert.equal(l.move!.ref, undefined);
    }
    assert.equal(t.target, 287.5);
    assert.equal(t.sure, 1380);
    assert.equal(t.waiting, false);
    assert.match(t.moveNoteAr ?? "", /تغطية الألياف/);
    assert.match(t.messages[0].textAr, /287\.50 ريال/);
    // The price a new subscriber is given is a fact to quote, with the day its offer ends; it is not a move.
    const intro = t.levers.find((l) => /المشترك الجديد/.test(l.textAr) && !l.move)!;
    assert.ok(intro, "the new subscriber's price is among the levers");
    assert.match(intro.textAr, /172\.50 ريال بالشهر أول 3 أشهر على 300 ميجا، بدل 287\.50/);
    assert.match(intro.textAr, /11 ديسمبر 2026/);
  });

  it("at the speed he pays the regular price for, nothing published is cheaper: only the new subscriber's price is left to quote", () => {
    const c = net(402.5, { needMbps: 500 });
    const t = talkOf(c, [c], TODAY)!;
    assert.equal(t.levers.filter((l) => l.move).length, 0);
    assert.equal(t.target, null);
    assert.equal(t.sure, null);
    assert.equal(t.levers.length, 1);
    assert.match(t.levers[0].textAr, /241\.50 ريال بالشهر أول 3 أشهر على 500 ميجا/);
    assert.equal(backed(t), true);
    assert.match(t.messages[0].textAr, /عرض مثله لعميل قديم/);
    // Once the page's offer has ended it is no longer quoted, and the row has nothing to stand on.
    const later = talkOf(c, [c], "2026-12-12")!;
    assert.deepEqual(later.levers, []);
    assert.equal(backed(later), false);
    assert.doesNotMatch(later.messages[0].textAr.replace("402.50", ""), /\d/, "no figure of ours in the message");
  });

  it("with his own company named: its cheaper plan is one he asks to be moved to, and a plan for new customers only is not offered to him", () => {
    const atStc = net(402.5, { needMbps: 300 }, "إنترنت stc");
    const s = talkOf(atStc, [atStc], TODAY)!;
    assert.equal(s.whoAr, "stc");
    assert.match(s.messages[0].textAr, /عندكم باقة بيتي فايبر بيسك \(300 ميجا\) بـ287\.50 ريال بالشهر/);
    assert.match(s.messages[0].textAr, /أو تحولوني لها/);
    const atMobily = net(287.5, { needMbps: 200 }, "إنترنت موبايلي");
    const m = talkOf(atMobily, [atMobily], TODAY)!;
    assert.equal(m.levers.filter((l) => l.move).length, 0, "Mobily's 200 is for new customers only: its own customer cannot move to it");
    const elsewhere = net(287.5, { needMbps: 200 });
    const e = talkOf(elsewhere, [elsewhere], TODAY)!;
    assert.equal(e.levers.filter((l) => l.move).length, 1);
    assert.match(e.levers[0].textAr, /للمشترك الجديد/);
    assert.equal(e.sure, (287.5 - 230) * 12);
  });

  it("moving keeps it a home internet line, by its name", () => {
    const c = net(402.5, { needMbps: 300 });
    for (const l of talkOf(c, [c], TODAY)!.levers.filter((x) => x.move)) {
      const after = moved(c, l.move!);
      assert.equal(talkKind(after), "internet", after.name);
      assert.equal(after.amount, 287.5);
    }
  });

  it("every fibre price is one a page was read for, and an introductory price is lower than the regular one", () => {
    for (const p of NET_PLANS) {
      assert.match(p.source, /^https:\/\//, p.id);
      assert.ok(p.price > 0 && p.mbps > 0, p.id);
      if (p.intro) assert.ok(p.intro.price < p.price && p.intro.months > 0 && /^\d{4}-\d{2}-\d{2}$/.test(p.intro.until), p.id);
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


describe("the saving across his commitments: the figure «التزاماتي» opens on, and «بطاقاتي» adds to his cards'", () => {
  it("each commitment he still pays adds its cheaper alternative's saving, or the price a talk stands on", () => {
    // A line whose need is known: the published plan that covers it (a talk's sure price).
    const line = typed("STC", 262, { needGb: 55 });
    const sure = talkOf(line, [line], TODAY)!.sure!;
    // The most a move keeps: his own company's plan for 55 GB, or another company's (Lebara's since 23 Dec 2026).
    const elsewhere = cheapestElsewhere(55, 262, "stc")!;
    assert.equal(sure, Math.round(Math.max(262 * 12 - yearOfPlan(plan("stc-2extra")), 262 * 12 - yearOfPlan(elsewhere)) * 100) / 100);
    // A known plan with cheaper published ones: the first alternative the page lists.
    const known = mobile("stc-2lite");
    const best = alternativesOf(known, [known], TODAY).find((a) => a.yearly != null && a.yearly >= 1)!;
    assert.ok(best.yearly! >= 1);
    assert.equal(canSaveOf([line], TODAY), wholeRiyals(sure));
    assert.equal(canSaveOf([known], TODAY), wholeRiyals(best.yearly!));
    // The figure on top is the sum of what each row prints.
    assert.equal(canSaveOf([line, known], TODAY), wholeRiyals(sure) + wholeRiyals(best.yearly!));
  });

  it("whole riyals, and never rounded up: a bill with halalas in it", () => {
    assert.equal(wholeRiyals(869.64), 869);
    assert.equal(wholeRiyals(869), 869);
    assert.equal(wholeRiyals(0.99), 0);
    // A whole sum that a computer keeps a hair under itself does not lose a riyal.
    assert.equal(4.35 * 100, 434.99999999999994);
    assert.equal(wholeRiyals(4.35 * 100), 435);
    assert.equal(wholeRiyals(359.99999999999994), 360);
    // 187.47 a month is 2,249.64 a year: the saving ends in .64, and it is cut, not rounded.
    const line = typed("STC", 187.47, { needGb: 55 });
    const sure = talkOf(line, [line], TODAY)!.sure!;
    assert.equal(Math.round((sure % 1) * 100), 64);
    assert.equal(canSaveOf([line], TODAY), Math.floor(sure));
    assert.equal(canSaveOf([line], TODAY), Math.round(sure) - 1);
    // Two such lines: each is cut on its own, as its row prints it.
    const other = typed("Zain", 301.47, { needGb: 10 });
    const sure2 = talkOf(other, [other], TODAY)!.sure!;
    assert.equal(canSaveOf([line, other], TODAY), Math.floor(sure) + Math.floor(sure2));
  });

  it("nothing is added for a line still to ask about, a commitment he stopped, or one nothing is offered for", () => {
    const line = typed("STC", 262, { needGb: 55 });
    const base = canSaveOf([line], TODAY);
    const ask = typed("Mobily", 201.25); // its need is not known: the page asks, and counts nothing yet
    assert.equal(talkOf(ask, [ask], TODAY)!.waiting, true);
    const stopped: Commitment = { ...typed("Zain", 301, { needGb: 10 }), status: "cancelled" };
    const paused: Commitment = { ...typed("Zain", 301, { needGb: 10 }), status: "paused" };
    const rent = blank({ name: "الإيجار", amount: 20000, every: "half", ref: { type: "bill", bill: "rent" } });
    const power = blank({ name: "الكهرباء", amount: 437, ref: { type: "bill", bill: "power" } });
    assert.equal(canSaveOf([line, ask, stopped, paused, rent, power], TODAY), base);
    assert.equal(canSaveOf([], TODAY), 0);
    assert.equal(canSaveOf([rent, power], TODAY), 0);
    assert.ok(Number.isInteger(canSaveOf([typed("STC", 145.33, { needGb: 35 })], TODAY)));
  });
});

