import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { ALTS, BILL_TYPES, MOBILE_BRANDS, MOBILE_PLANS, NET_PLANS, NET_SPEEDS, OFFER_FRESH_DAYS, POWER, READ_ON, RENT_NOTICE_DAYS, SERVICES, SUB_KINDS, altRows, altsOf, billIcs, billsYearly, brandOf, cheaperPlans, daysUntil, isGymOffer, monthOfPlan, netIntroFor, netPlansFor, nextDue, offerFresh, offerLive, perOfPlan, yearOfPlan, powerAfter, serviceTips, servicesOf, MOBILE_TIPS, everyOfPlan, joinNoteOf, planLineOf, readOnOfPlan, cheaperMatches, planMatch, bigSaving, LIKE_MIN_YEARLY, NET_BRANDS, netMatches, readOnOfNet, mapsSearch, GYMS_NEARBY, STREAM_TIPS, HELP_TIPS, RECRUIT_CAPS, TYPICAL_NEED } from "./subs-catalog";

const tip = (picked: Record<string, string>, service: string) => serviceTips(picked).find((t) => t.service === service);
const near = (a: number | null | undefined, b: number) => assert.ok(a != null && Math.abs(a - b) < 0.005, `${a} ≠ ${b}`);

describe("«خفّض فواتيرك»: the catalogue is sound", () => {
  it("every company has one id, a page it was read from, and plans priced above zero", () => {
    const ids = [...MOBILE_BRANDS, ...SERVICES].map((b) => b.id);
    assert.equal(new Set(ids).size, ids.length);
    for (const s of SERVICES) {
      assert.match(s.source, /^https:\/\//, s.id);
      assert.ok(s.plans.length > 0, s.id);
      assert.equal(new Set(s.plans.map((p) => p.id)).size, s.plans.length, s.id);
      for (const p of s.plans) assert.ok(p.price > 0 && p.price < 1000, `${s.id}/${p.id}`);
      if (s.start) assert.ok(s.plans.some((p) => p.id === s.start), `${s.id} start`);
    }
  });

  it("a cheaper plan it points to exists and does cost less", () => {
    for (const s of SERVICES)
      for (const p of s.plans)
        for (const to of [p.down?.to, p.swap?.to].filter(Boolean)) {
          const other = s.plans.find((x) => x.id === to);
          assert.ok(other, `${s.id}/${p.id} → ${to}`);
          assert.ok(other.price < p.price, `${s.id}/${p.id} → ${to} is not cheaper`);
        }
  });

  it("every kind on the page has at least one company, and every company a kind on the page", () => {
    for (const k of SUB_KINDS) assert.ok(servicesOf(k.id).length > 0, k.id);
    for (const s of SERVICES) assert.ok(SUB_KINDS.some((k) => k.id === s.kind), s.id);
  });

  it("a company with no logo has a name short enough for its tile", () => {
    for (const s of SERVICES) if (!s.logo) assert.ok((s.tile ?? s.nameAr).split(" ").every((w) => w.length <= 7), `${s.id}: «${s.tile ?? s.nameAr}»`);
  });

  it("an offer's last day is a date, and a past one is not shown", () => {
    for (const s of SERVICES) if (s.offer?.until) assert.match(s.offer.until, /^\d{4}-\d{2}-\d{2}$/, s.id);
    const ps = SERVICES.find((s) => s.id === "ps-plus")!;
    assert.equal(offerLive(ps, "2026-11-30"), true);
    assert.equal(offerLive(ps, "2026-12-01"), false);
    // An offer the company gives no last day for is shown while its reading is fresh, and not after.
    const osn = SERVICES.find((s) => s.id === "osn")!;
    assert.equal(offerLive(osn, osn.readOn ?? READ_ON), true);
    assert.equal(offerLive(osn, "2030-01-01"), false);
    assert.equal(offerLive(SERVICES.find((s) => s.id === "netflix")!, "2026-11-21"), false);
  });

  it("the phone plans still answer as before", () => {
    const now = MOBILE_PLANS.find((p) => p.id === "stc-3plus")!;
    // 1 Dec 2026: the order is by what a plan costs over a year. Salam's 113.85 is for thirty days (115.43 by the
    // calendar month), so Mobily's 115 a month comes before it; by the printed price Salam stood first.
    // 23 Dec 2026: Lebara and Yaqoot joined. Yaqoot's 90 is for four weeks (97.77 by the calendar month) and is
    // still the least for 30 GB; Mobily's and Lebara's 115 a month follow, before Salam's 113.85 for thirty days.
    assert.deepEqual(cheaperPlans(now, 30).map((p) => p.id), ["yaqoot-x", "mobily-100", "lebara-100"]);
    const salam = MOBILE_PLANS.find((p) => p.id === "salam-99")!;
    const mobily = MOBILE_PLANS.find((p) => p.id === "mobily-100")!;
    assert.ok(mobily.price > salam.price, "the printed price alone would put them the other way");
    assert.ok(monthOfPlan(mobily) < monthOfPlan(salam));
    assert.equal(perOfPlan(mobily), "بالشهر");
    assert.equal(perOfPlan(salam), "كل 30 يوم");
    assert.equal(perOfPlan(cheaperPlans(now, 30)[0]!), "كل 4 أسابيع");
    // A plan sold by thirty days is never called cheaper than a plan that costs less over the year.
    for (const cur of MOBILE_PLANS) for (const alt of cheaperPlans(cur, cur.dataGb, 9)) assert.ok(yearOfPlan(alt) < yearOfPlan(cur), `${alt.id} under ${cur.id}`);
    assert.equal(brandOf("stc")?.nameAr, "stc");
    assert.equal(brandOf("ps-plus")?.nameAr, "PlayStation Plus");
  });
});

describe("«خفّض فواتيرك»: what a subscription could cost less", () => {
  it("the yearly price comes first, from the company's own two figures", () => {
    near(tip({ disney: "monthly" }, "disney")?.yearly, 49.99 * 12 - 449.9);
    near(tip({ "amazon-prime": "monthly" }, "amazon-prime")?.yearly, 52);
    near(tip({ "google-one": "basic" }, "google-one")?.yearly, 13.89);
    near(tip({ "ps-plus": "essential" }, "ps-plus")?.yearly, 163.89);
    near(tip({ "microsoft-365": "family" }, "microsoft-365")?.yearly, 111.89);
    // Thmanyah's dearer plan has both a yearly price and a plan under it: the yearly one is suggested.
    assert.match(tip({ thmanyah: "premium" }, "thmanyah")!.titleAr, /سنوي/);
    near(tip({ thmanyah: "premium" }, "thmanyah")?.yearly, 140);
  });

  it("then a cheaper plan that still carries his product, then the plan under his", () => {
    const adobe = tip({ adobe: "photoshop" }, "adobe")!;
    assert.match(adobe.titleAr, /بدّل إلى Photography/);
    near(adobe.yearly, (99.11 - 86.17) * 12);
    const yt = tip({ youtube: "individual" }, "youtube")!;
    assert.match(yt.titleAr, /انزل إلى Lite/);
    near(yt.yearly, 156);
    near(tip({ netflix: "premium" }, "netflix")?.yearly, 264);
  });

  it("a plan with nothing cheaper published gets no suggestion", () => {
    assert.equal(tip({ netflix: "basic" }, "netflix"), undefined);
    assert.equal(tip({ anghami: "individual" }, "anghami"), undefined);
    assert.equal(tip({ icloud: "2tb" }, "icloud"), undefined);
    assert.equal(tip({ "noon-one": "monthly" }, "noon-one"), undefined);
    assert.deepEqual(serviceTips({}), []);
    assert.deepEqual(serviceTips({ netflix: "no-such-plan" }), []);
  });

  it("a music app beside a YouTube Premium that includes one: that is its suggestion, counted once", () => {
    const both = serviceTips({ youtube: "individual", spotify: "standard" });
    const spotify = both.filter((t) => t.service === "spotify");
    assert.equal(spotify.length, 1);
    assert.match(spotify[0].titleAr, /YouTube Music/);
    near(spotify[0].yearly, 23.99 * 12);
    // Premium Lite carries no music app, so Spotify keeps its own yearly suggestion.
    const lite = serviceTips({ youtube: "lite", spotify: "standard" }).find((t) => t.service === "spotify")!;
    assert.match(lite.titleAr, /سنوي/);
    near(lite.yearly, 48.88);
  });

  it("two of Shahid's three still bring its bundle, with no riyal figure", () => {
    const tips = serviceTips({ shahid: "vip", osn: "standard" });
    const bundle = tips.find((t) => t.titleAr === "باقة الثلاثة من شاهد");
    assert.ok(bundle);
    assert.equal(bundle.yearly, null);
  });
});

describe("home internet over fibre: the plans a page was read for", () => {
  it("the cheapest published plan that gives a speed, one per company, and never his own company's plan for new customers", () => {
    assert.deepEqual(netPlansFor(300, 402.5).map((p) => p.id), ["stc-fibre-basic", "mobily-fibre-300"]);
    assert.deepEqual(netPlansFor(200, 287.5).map((p) => p.id), ["mobily-fibre-200"]);
    assert.deepEqual(netPlansFor(200, 287.5, "mobily").map((p) => p.id), []);
    assert.deepEqual(netPlansFor(500, 402.5), []);
    assert.deepEqual(netPlansFor(500, 460).map((p) => p.price), [402.5, 402.5]);
    for (const s of NET_SPEEDS) assert.ok(NET_PLANS.some((p) => p.mbps === s), `a price was read for ${s}`);
  });
  it("the new subscriber's price is quoted only while its page's offer runs", () => {
    assert.equal(netIntroFor(300, "2026-11-29")?.id, "mobily-fibre-300");
    assert.equal(netIntroFor(200, "2026-12-11")?.id, "mobily-fibre-300");
    assert.equal(netIntroFor(300, "2026-12-12"), null);
  });
});

describe("«فواتير البيت»: only bills with a way down, each way from an official page", () => {
  it("the five bills: the two with other sellers first, then the three with ways that carry a source", () => {
    assert.deepEqual(BILL_TYPES.map((b) => b.id), ["help", "gym", "power", "water", "rent"]);
    for (const b of BILL_TYPES) {
      // A bill opens on other sellers or on ways, never on both and never on nothing.
      if (b.alts) {
        assert.equal(b.fixes.length, 0, b.id);
        assert.ok(altsOf(b.alts).length >= 2, b.id);
        continue;
      }
      assert.ok(b.fixes.length >= 3, b.id);
      assert.equal(new Set(b.fixes.map((f) => f.id)).size, b.fixes.length, b.id);
      for (const f of b.fixes) {
        assert.match(f.source.url, /^https:\/\//, `${b.id}/${f.id}`);
        assert.ok(f.source.nameAr.length > 2 && f.titleAr.length > 3 && f.lineAr.length > 20, `${b.id}/${f.id}`);
        if (f.link) assert.match(f.link.url, /^https:\/\//, `${b.id}/${f.id} link`);
        if (f.copyAr !== undefined) assert.ok(f.copyAr.length > 30, `${b.id}/${f.id} message`);
      }
    }
  });

  it("what cannot be brought down is followed only: electricity, water and the rent; and no bill carries a message to negotiate with", () => {
    assert.deepEqual(BILL_TYPES.filter((b) => b.followOnly).map((b) => b.id), ["power", "water", "rent"]);
    for (const b of BILL_TYPES) for (const f of b.fixes) assert.equal(f.copyAr, undefined, `${b.id}/${f.id}`);
    assert.doesNotMatch(JSON.stringify(BILL_TYPES.find((b) => b.id === "rent")), /تفاوض|فاوض/);
  });

  it("a monthly bill counts twelve times, a yearly one once; a bill that is no longer on the page counts nothing", () => {
    assert.equal(billsYearly({}), 0);
    assert.equal(billsYearly({ power: 300 }), 3600);
    assert.equal(billsYearly({ rent: 30000 }), 30000);
    assert.equal(billsYearly({ power: 300, water: 50, help: 1500, rent: 30000 }), 3600 + 600 + 18000 + 30000);
    assert.equal(billsYearly({ gym: 129 }), 1548);
    assert.equal(billsYearly({ insurance: 1200, other: 77, "home-net": 287.5 } as Record<string, number>), 0);
    assert.equal(billsYearly({ nope: 500, power: -3, water: Number.NaN } as Record<string, number>), 0);
  });
});

describe("«فواتير البيت»: electricity after 1 January 2027", () => {
  it("the company's two tariffs and its fixed charge, as its pages give them", () => {
    assert.equal(POWER.from, "2027-01-01");
    assert.deepEqual([POWER.now.low, POWER.now.high, POWER.next.low, POWER.next.high], [0.18, 0.3, 0.21, 0.33]);
    assert.deepEqual(POWER.breakers.map((b) => b.sar), [70, 80, 90, 100]);
  });

  it("a bill inside the first tier: the same units at 21 halalas, plus the fixed charge, plus VAT", () => {
    const r = powerAfter(300, "lt100");
    near(r.kwh, 300 / 1.15 / 0.18);
    near(r.next, ((300 / 1.15 / 0.18) * 0.21 + 70) * 1.15);
    assert.equal(Math.round(r.next), 431);
    near(r.rise, r.next - 300);
    // A bigger breaker only moves the fixed charge.
    near(powerAfter(300, "ge300").next - r.next, 30 * 1.15);
    // An unknown breaker is read as the smallest.
    near(powerAfter(300, "nope").next, r.next);
  });

  it("a bill that crosses 6,000 units is split at the tier, before and after", () => {
    // 6,000 units cost 1,080 before VAT today; 600 more riyals are 2,000 units of the upper tier.
    const bill = (1080 + 600) * 1.15;
    const r = powerAfter(bill, "lt200");
    near(r.kwh, 8000);
    near(r.next, (6000 * 0.21 + 2000 * 0.33 + 80) * 1.15);
  });
});

describe("«فواتير البيت»: when a bill falls due, and the reminder", () => {
  it("the next due day is this month's when it is still ahead, next month's when it has passed", () => {
    assert.equal(nextDue(25, "2026-11-22"), "2026-11-25");
    assert.equal(nextDue(22, "2026-11-22"), "2026-11-22");
    assert.equal(nextDue(5, "2026-11-22"), "2026-12-05");
    assert.equal(nextDue(5, "2026-12-22"), "2027-01-05");
    assert.equal(daysUntil("2026-11-25", "2026-11-22"), 3);
    assert.equal(daysUntil("2026-11-20", "2026-11-22"), -2);
    assert.equal(daysUntil("2027-03-01", "2026-11-22"), 99);
  });

  it("a monthly bill: one repeating day with an alert three days ahead", () => {
    const power = BILL_TYPES.find((b) => b.id === "power")!;
    const ics = billIcs(power, "5", "2026-11-22")!;
    assert.match(ics, /^BEGIN:VCALENDAR\r\n/);
    assert.match(ics, /DTSTART;VALUE=DATE:20261205\r\n/);
    assert.match(ics, /RRULE:FREQ=MONTHLY;BYMONTHDAY=5\r\n/);
    assert.match(ics, /TRIGGER:-P3D\r\n/);
    assert.match(ics, /SUMMARY:فاتورة الكهرباء \(ريال\+\)\r\n/);
    assert.match(ics, /END:VCALENDAR\r\n$/);
    assert.equal(billIcs(power, "31", "2026-11-22"), null);
    assert.equal(billIcs(power, "", "2026-11-22"), null);
  });

  it("a lease: one day, ninety days before it ends", () => {
    const rent = BILL_TYPES.find((b) => b.id === "rent")!;
    assert.equal(RENT_NOTICE_DAYS, 90);
    const ics = billIcs(rent, "2027-06-30", "2026-11-22")!;
    assert.match(ics, /DTSTART;VALUE=DATE:20270401\r\n/);
    assert.doesNotMatch(ics, /RRULE/);
    assert.equal(billIcs(rent, "5", "2026-11-22"), null);
  });
});

describe("«بدائل أرخص»: the other sellers of a bill, with the prices on their own pages", () => {
  it("every seller has one id of its own, a page it was read from, a read date and priced plans", () => {
    const ids = [...MOBILE_BRANDS, ...SERVICES, ...ALTS].map((b) => b.id);
    assert.equal(new Set(ids).size, ids.length);
    const planIds = ALTS.flatMap((a) => a.plans.map((p) => p.id));
    assert.equal(new Set(planIds).size, planIds.length);
    for (const a of ALTS) {
      assert.match(a.source, /^https:\/\//, a.id);
      assert.match(a.readOn ?? "", /^\d{4}-\d{2}-\d{2}$/, a.id);
      assert.ok(a.plans.length > 0, a.id);
      assert.ok((a.tile ?? a.nameAr).split(" ").every((w) => w.length <= 7), `${a.id}: «${a.tile ?? a.nameAr}»`);
      assert.equal(brandOf(a.id)?.nameAr, a.nameAr);
      for (const p of a.plans) {
        assert.ok(p.price > 0, p.id);
        if (p.offer) assert.ok(p.offer.price > 0 && p.offer.price < p.price, `${p.id} offer`);
        // A gym is paid by the month or the year; cleaning help by the visit.
        assert.equal(p.per === "visit", a.bill === "help", p.id);
      }
    }
  });

  it("with nothing typed: every plan, the cheapest in a year first", () => {
    const rows = altRows("gym", 0, "2027-03-01");
    // 23 Dec 2026: PureGym's fixed twelve months («From 1,824», «From 2,299») joined its monthly prices.
    assert.equal(rows.length, 14);
    assert.deepEqual(rows.slice(0, 4).map((r) => r.plan.id), ["pg-core-12", "ft-express-12", "pg-plus-12", "gn-core"]);
    assert.equal(rows[0].yearly, 1824);
    assert.equal(rows[1].yearly, 1899);
    assert.equal(rows[3].yearly, 229 * 12);
    assert.ok(rows.every((r) => r.saves === null && !r.onOffer));
    for (let i = 1; i < rows.length; i++) assert.ok(rows[i].yearly >= rows[i - 1].yearly);
  });

  it("once he types what he pays: only what costs less, with what he keeps in a year", () => {
    const rows = altRows("gym", 300, "2027-03-01"); // 3,600 a year
    assert.deepEqual(rows.map((r) => r.plan.id), ["pg-core-12", "ft-express-12", "pg-plus-12", "gn-core", "pg-core", "gn-plus"]);
    assert.equal(rows[0].saves, 3600 - 1824);
    assert.equal(rows[1].saves, 3600 - 1899);
    assert.equal(rows[3].saves, 3600 - 2748);
    assert.equal(rows[5].saves, 600);
    // He already pays less than the cheapest: nothing is offered.
    assert.deepEqual(altRows("gym", 150, "2027-03-01"), []);
  });

  it("an offer price counts for fourteen days after its reading, then the regular price returns", () => {
    assert.equal(OFFER_FRESH_DAYS, 14);
    assert.equal(offerFresh("2026-11-22", "2026-11-22"), true);
    assert.equal(offerFresh("2026-11-22", "2026-12-06"), true);
    assert.equal(offerFresh("2026-11-22", "2026-12-07"), false);
    assert.equal(offerFresh("2026-11-22", "2026-11-21"), false);
    const fresh = altRows("gym", 0, "2026-11-22");
    assert.equal(fresh[0].plan.id, "ft-express-12");
    assert.equal(fresh[0].onOffer, true);
    near(fresh[0].yearly, 1234.34);
    // Fitness Time's Pro year under its offer (2,551.45) sits under GymNation's Core (2,748) while it is fresh.
    assert.ok(fresh.findIndex((r) => r.plan.id === "ft-pro-12") < fresh.findIndex((r) => r.plan.id === "gn-core"));
    const stale = altRows("gym", 0, "2026-12-07");
    assert.equal(stale[0].onOffer, false);
    const express = stale.find((r) => r.plan.id === "ft-express-12")!;
    assert.equal(express.onOffer, false);
    assert.equal(express.yearly, 1899);
  });

  it("cleaning by the visit: counted by the visits he picks a week, 52 weeks", () => {
    const two = altRows("help", 0, "2026-11-22");
    // 23 Dec 2026: Yammak's four hours are 147 (159 before).
    assert.deepEqual(two.map((r) => r.plan.id), ["ym-2h", "jl-4h", "ym-4h"]);
    assert.equal(two[1].yearly, 140 * 2 * 52);
    assert.equal(altRows("help", 0, "2026-11-22", 1)[1].yearly, 140 * 52);
    // 3,000 a month for a live-in worker against two visits a week.
    const rows = altRows("help", 3000, "2026-11-22", 2);
    assert.equal(rows.find((r) => r.plan.id === "jl-4h")?.saves, 36000 - 14560);
    assert.equal(rows.find((r) => r.plan.id === "ym-4h")?.saves, 36000 - 147 * 2 * 52);
    // Three visits a week at 147 are 22,932 a year: dearer than 1,500 a month, so it is not offered.
    assert.equal(altRows("help", 1500, "2026-11-22", 3).some((r) => r.plan.id === "ym-4h"), false);
    for (const tip of HELP_TIPS) {
      assert.ok(tip.sources.length > 0, tip.titleAr);
      for (const src of tip.sources) assert.match(src.url, /^https:\/\/(justlife\.com|www\.hrsd\.gov\.sa|www\.spa\.gov\.sa)\//, tip.titleAr);
    }
    // The official caps: each from an official page, none worded as a monthly price, all of them in the tip.
    assert.equal(RECRUIT_CAPS.length, 10);
    for (const row of RECRUIT_CAPS) {
      assert.match(row.source, /^https:\/\/www\.(hrsd|spa)\.gov\.sa\//, row.countryAr);
      assert.ok(row.cap >= 5000 && row.cap <= 15000, row.countryAr);
      assert.ok(HELP_TIPS[2].bodyAr.includes(`${row.countryAr} ${row.cap.toLocaleString("en-US")}`), row.countryAr);
    }
    assert.match(HELP_TIPS[2].bodyAr, /مرة وحدة، غير الراتب/);
  });

  it("a gym's bank offer is known by the shop's name and the kind it is filed under", () => {
    for (const m of ["بيور جيم", "نادي نكست الرياضي", "ريجيد فتنس", "نادي أوكسجين", "F45 Training Kingdom Tower"]) assert.equal(isGymOffer({ merchantAr: m, category: "health" }), true, m);
    for (const m of ["بادل هب", "أوشن سبا", "Squat Wolf", "عيادات نوا", "ستايلي"]) assert.equal(isGymOffer({ merchantAr: m, category: "health" }), false, m);
    assert.equal(isGymOffer({ merchantAr: "نادي الفروسية", category: "fun" }), false);
    assert.equal(isGymOffer({ merchantAr: "بيور جيم", category: "shop" }), false);
  });
});

describe("the phone plans as read on 23 Dec 2026", () => {
  it("every plan has its company, a page it was read from, a day, and a price above zero", () => {
    assert.equal(new Set(MOBILE_PLANS.map((p) => p.id)).size, MOBILE_PLANS.length);
    for (const p of MOBILE_PLANS) {
      const brand = MOBILE_BRANDS.find((b) => b.id === p.brand);
      assert.ok(brand, p.id);
      assert.match(p.source ?? brand!.source, /^https:\/\//, p.id);
      assert.match(readOnOfPlan(p), /^2026-\d{2}-\d{2}$/, p.id);
      assert.ok(p.price > 0 && (p.dataGb == null || p.dataGb > 0), p.id);
      assert.ok(planLineOf(p).length > 8, p.id);
    }
  });

  it("a plan is weighed by the year of how it is sold: by the month, by thirty days, or by four weeks", () => {
    const of = (id: string) => MOBILE_PLANS.find((p) => p.id === id)!;
    assert.equal(yearOfPlan(of("lebara-80")), 92 * 12);
    assert.ok(Math.abs(yearOfPlan(of("salam-179")) - (205.85 * 365) / 30) < 0.001);
    assert.ok(Math.abs(yearOfPlan(of("yaqoot-x")) - (90 * 365) / 28) < 0.001);
    // Salam prints its unlimited plan by the month, unlike its others.
    assert.equal(yearOfPlan(of("salam-unl")), 412.85 * 12);
    assert.equal(perOfPlan(of("salam-unl")), "بالشهر");
    assert.equal(everyOfPlan(of("yaqoot-x")), "four");
    assert.equal(everyOfPlan(of("salam-99")), "month");
  });

  it("what a move asks besides the price is said: a setup fee, a deposit, or paying before use", () => {
    const of = (id: string) => MOBILE_PLANS.find((p) => p.id === id)!;
    assert.match(joinNoteOf(of("mobily-100")), /57\.5/);
    assert.match(joinNoteOf(of("lebara-80")), /تأمين/);
    assert.match(joinNoteOf(of("yaqoot-x")), /مسبقة الدفع/);
    assert.equal(joinNoteOf(of("zain-120")), "");
    // A plan's own day wins over its company's: Mobily 200 and 400 were fetched live on 23 Dec, the others were not.
    assert.equal(readOnOfPlan(of("mobily-400")), "2026-12-23");
    assert.equal(readOnOfPlan(of("mobily-100")), READ_ON);
    assert.equal(readOnOfPlan(of("stc-3plus")), "2026-11-29");
  });

  it("each way to save carries its sources and the day they were read", () => {
    assert.ok(MOBILE_TIPS.length >= 4);
    for (const tip of MOBILE_TIPS) {
      assert.ok(tip.sources.length > 0, tip.titleAr);
      for (const s of tip.sources) assert.match(s.url, /^https:\/\//, tip.titleAr);
      assert.match(tip.readOn, /^2026-\d{2}-\d{2}$/, tip.titleAr);
    }
  });
});

describe("a cheaper plan is weighed against his own: the same, nearly the same, or close with a big difference (23 Dec 2026)", () => {
  const of = (id: string) => MOBILE_PLANS.find((p) => p.id === id)!;
  const ids = (id: string) => cheaperMatches(of(id)).map((m) => `${m.plan.id}:${m.tier}`);

  it("the same: his internet or more, minutes that cover his, nothing of his missing", () => {
    assert.deepEqual(planMatch(of("virgin-300"), of("lebara-290")), { tier: "same", differsAr: [] });
    assert.deepEqual(planMatch(of("stc-flex"), of("virgin-300")), { tier: "same", differsAr: [] });
    // Minutes inside his own network are a figure: 400 to any network cover 300 inside it.
    assert.equal(planMatch(of("stc-basic"), of("zain-80"))!.tier, "same");
  });

  it("nearly the same: within a tenth, or less an extra his plan lists, and the page says which", () => {
    const m = planMatch(of("salam-199"), of("salam-179"))!;
    assert.equal(m.tier, "near");
    assert.ok(m.differsAr.includes("الإنترنت 79 جيجا بدل 80"));
    assert.ok(m.differsAr.some((d) => d.startsWith("باقتك فيها 100 مكالمة دولية")));
    // Until this day one gigabyte under his hid the plan altogether.
    assert.ok(ids("salam-199").includes("salam-179:near"));
    assert.equal(planMatch(of("zain-250"), of("mobily-200"))!.tier, "near", "a counted allowance abroad is an extra, said beside the plan");
  });

  it("close: within a quarter, or limited minutes for unlimited ones, or 150 GB for unlimited internet", () => {
    assert.equal(planMatch(of("virgin-250"), of("virgin-200"))!.tier, "close");
    assert.deepEqual(planMatch(of("virgin-250"), of("virgin-200"))!.differsAr, ["الإنترنت 90 جيجا بدل 120"]);
    assert.equal(planMatch(of("stc-2lite"), of("lebara-80"))!.tier, "close");
    assert.match(planMatch(of("stc-2lite"), of("lebara-80"))!.differsAr[0]!, /^الدقائق 500 دقيقة بدل بلا حدود داخل الشبكة/);
    assert.deepEqual(planMatch(of("stc-4extra"), of("lebara-290"))!.differsAr, ["الإنترنت 150 جيجا بدل بلا حدود"]);
    // A plan bought for unlimited internet abroad is never nearly a plan without it.
    assert.equal(planMatch(of("zain-black"), of("stc-4extra"))!.tier, "close");
    assert.equal(planMatch(of("zain-black"), of("zain-650"))!.tier, "near");
  });

  it("too far is not offered at all", () => {
    assert.equal(planMatch(of("stc-3plus"), of("zain-180")), null, "65 GB for 100");
    assert.equal(planMatch(of("stc-2lite"), of("yaqoot-x")), null, "300 minutes for unlimited ones inside his network");
    assert.equal(planMatch(of("stc-4extra"), of("stc-3plus")), null, "100 GB for unlimited");
    assert.equal(planMatch(of("zain-120"), of("lebara-80")), null, "half his minutes");
  });

  it("the floors: any saving at his own company, ten riyals a month at another, and a big difference for a close one", () => {
    assert.equal(bigSaving(1740), 348, "a fifth of what he pays");
    assert.equal(bigSaving(1000), 300, "never under 300");
    assert.equal(bigSaving(12000), 600, "fifty riyals a month is big whatever he pays");
    assert.ok(ids("virgin-300").includes("lebara-290:same"), "138 a year for the same plan is offered");
    assert.ok(!ids("virgin-365").some((x) => x.startsWith("stc-4extra")), "105 a year at another company is not");
    assert.ok(!ids("zain-180").some((x) => x.startsWith("lebara-130")), "366 a year for a plan that is only close is not a big difference on 2,160");
    for (const his of MOBILE_PLANS)
      for (const m of cheaperMatches(his, undefined, 9)) {
        assert.ok(m.yearly >= (m.tier === "close" ? bigSaving(yearOfPlan(his)) : m.plan.brand === his.brand ? 12 : LIKE_MIN_YEARLY), `${his.id} → ${m.plan.id}`);
        assert.ok(m.tier === "same" ? m.differsAr.length === 0 : m.differsAr.length > 0, `${his.id} → ${m.plan.id}: what differs is said`);
        assert.ok(Math.abs(m.yearly - (yearOfPlan(his) - yearOfPlan(m.plan))) < 0.006);
      }
  });

  it("the order: the nearest first; and the last place goes to the biggest saving left", () => {
    const m = cheaperMatches(of("mobily-400"));
    assert.equal(m.length, 3);
    assert.deepEqual(m.slice(0, 2).map((x) => x.tier), ["near", "near"]);
    assert.equal(m[0]!.plan.id, "zain-420", "his plan lists use abroad: the one that lists it too comes first");
    assert.equal(m[2]!.plan.id, "lebara-290");
    assert.equal(m[2]!.tier, "close");
    assert.equal(new Set(m.map((x) => x.plan.brand)).size, 3, "one per company");
  });

  it("what he said he needs is weighed in place of what his plan holds", () => {
    assert.equal(planMatch(of("stc-3plus"), of("zain-180"), 60)!.differsAr.some((d) => d.startsWith("الإنترنت")), false);
    assert.equal(planMatch(of("stc-3plus"), of("mobily-100"), 60), null);
  });

  it("how many of the plans a visitor can pick are answered: 21 of 45 on the prices of 23 Dec 2026", () => {
    const answered = MOBILE_PLANS.filter((p) => cheaperMatches(p).length > 0);
    assert.equal(MOBILE_PLANS.length, 45);
    // 25 Dec 2026: 21 until the «less» level (a smaller plan that covers the average use, for a big price difference).
    assert.equal(answered.length, 29);
  });
});

describe("home internet as read on 23 Dec 2026: four companies, and a plan weighed against his own", () => {
  const of = (id: string) => NET_PLANS.find((p) => p.id === id)!;
  const ids = (id: string) => netMatches(of(id)).map((m) => `${m.plan.id}:${m.tier}`);

  it("every plan has its company, its kind of line, a page and a day", () => {
    assert.equal(NET_PLANS.length, 20);
    assert.equal(new Set(NET_PLANS.map((p) => p.id)).size, NET_PLANS.length);
    for (const p of NET_PLANS) {
      assert.ok(NET_BRANDS[p.brand], p.id);
      assert.ok(p.tech === "fibre" || p.tech === "5g", p.id);
      assert.match(p.source, /^https:\/\//, p.id);
      assert.match(readOnOfNet(p), /^2026-\d{2}-\d{2}$/, p.id);
      assert.ok(p.price > 0 && p.mbps > 0, p.id);
      if (p.upfront) assert.ok(Math.abs(p.price - p.upfront.total / p.upfront.months) < 0.01, `${p.id}: the monthly figure is its total spread over its months`);
    }
    // What could not be read again keeps the day it was read.
    assert.equal(readOnOfNet(of("stc-fibre-basic")), "2026-11-29");
    assert.equal(readOnOfNet(of("go-fibre-100")), "2026-12-06");
  });

  it("the same speed over the same kind of line for less is «the same»", () => {
    assert.deepEqual(ids("stc-fibre-basic").slice(0, 1), ["go-fibre-300:same"]);
    assert.equal(netMatches(of("stc-fibre-basic"))[0]!.yearly, (287.5 - 239) * 12);
    assert.ok(ids("mobily-fibre-500").includes("go-fibre-500:same"));
  });

  it("a lower speed is only «close», said as it is, and offered for a big difference alone", () => {
    const m = netMatches(of("stc-fibre-stream")).find((x) => x.plan.id === "stc-fibre-basic")!;
    assert.equal(m.tier, "close");
    assert.deepEqual(m.differsAr, ["السرعة 300 ميجا بدل 500، لو تكفي بيتك"]);
    assert.equal(m.yearly, (402.5 - 287.5) * 12);
    assert.ok(!ids("mobily-fibre-200").some((x) => x.startsWith("go-fibre-100")), "492 a year for half his speed is not a big difference on 2,760");
    assert.ok(!netMatches(of("mobily-fibre-1000")).some((x) => x.plan.mbps < 500), "never under half his speed");
  });

  it("a year paid ahead is never «the same», and a plan for new customers is not offered at his own company", () => {
    const m = netMatches(of("mobily-fibre-200")).find((x) => x.plan.id === "go-fibre-300-year")!;
    assert.equal(m.tier, "near");
    assert.match(m.differsAr[0]!, /^تندفع مقدّم 2,628\.90 ر\.س عن 12 شهر/);
    assert.ok(!ids("mobily-fibre-300").some((x) => x.startsWith("mobily-fibre-200")));
    assert.ok(ids("stc-fibre-basic").some((x) => x.startsWith("mobily-fibre-200")), "another company's customer is a new one");
  });

  it("5G is never offered in place of fibre; fibre in place of 5G says what it needs; a lost extra is said", () => {
    for (const his of NET_PLANS.filter((p) => p.tech === "fibre")) assert.ok(netMatches(his, undefined, 9).every((m) => m.plan.tech === "fibre"), his.id);
    const toFibre = netMatches(of("zain-5g-basic")).find((m) => m.plan.id === "go-fibre-100")!;
    assert.equal(toFibre.tier, "near");
    assert.deepEqual(toFibre.differsAr, ["ألياف بدل 5G، وتحتاج تغطية ألياف في عنوانك"]);
    const fttr = netMatches(of("mobily-fttr-400")).find((m) => m.plan.id === "mobily-fibre-400")!;
    assert.equal(fttr.tier, "close", "the same speed without fibre to each room is not his plan");
    assert.deepEqual(fttr.differsAr, ["باقتك معها ألياف لكل غرفة"]);
  });

  it("the floors and the order are the phone's: one per company, the nearest first", () => {
    for (const his of NET_PLANS)
      for (const m of netMatches(his, undefined, 9)) {
        assert.ok(m.yearly >= (m.tier === "close" ? bigSaving(his.price * 12) : m.plan.brand === his.brand ? 12 : LIKE_MIN_YEARLY), `${his.id} → ${m.plan.id}`);
        assert.ok(m.tier === "same" ? m.differsAr.length === 0 : m.differsAr.length > 0, `${his.id} → ${m.plan.id}`);
      }
    const list = netMatches(of("stc-fibre-stream"));
    assert.equal(new Set(list.map((m) => m.plan.brand)).size, list.length);
    assert.equal(list[0]!.tier, "same");
    assert.equal(NET_PLANS.filter((p) => netMatches(p).length > 0).length, 18, "18 of the 20 plans are answered on these prices");
  });
});

describe("a gym is found on Google Maps, and the other ways to pay less for streaming carry their sources", () => {
  it("each gym chain has a search that Maps centres on where he is", () => {
    for (const a of altsOf("gym")) {
      assert.ok(a.mapsQuery, a.id);
      assert.match(mapsSearch(a.mapsQuery!), /^https:\/\/www\.google\.com\/maps\/search\/\?api=1&query=[^ ]+$/);
    }
    assert.equal(mapsSearch("PureGym"), "https://www.google.com/maps/search/?api=1&query=PureGym");
    assert.match(GYMS_NEARBY, /query=%D9%86%D8%A7%D8%AF%D9%8A/);
  });
  it("each streaming tip names its kind, its page and its day; no store of shared accounts is among the sources", () => {
    assert.ok(STREAM_TIPS.some((t) => t.kinds.includes("video")) && STREAM_TIPS.some((t) => t.kinds.includes("music")));
    for (const t of STREAM_TIPS) {
      assert.ok(t.sources.length > 0, t.titleAr);
      for (const src of t.sources) assert.match(src.url, /^https:\/\/(shop\.sa\.zain\.com|shahid\.mbc\.net|www\.anghami\.com)\//, t.titleAr);
      assert.match(t.readOn, /^2026-\d{2}-\d{2}$/);
    }
  });
});

it("a phone plan is weighed on what he pays, not only on its published price", () => {
  const his = MOBILE_PLANS.find((p) => p.id === "stc-3plus")!;
  // At its published 225 no plan stands for his 100 GB (every cheaper one holds under three quarters of it). Until
  // 25 Dec 2026 that left him with nothing; now the smaller plans that cover the average use are offered as «less»,
  // each for 540 a year or more (a fifth of what he pays), each saying how much less internet it holds and on what
  // the offer rests.
  const less = cheaperMatches(his);
  assert.ok(less.length > 0 && less.every((m) => m.tier === "less" && m.yearly >= 540 && (m.plan.dataGb as number) >= TYPICAL_NEED && (m.plan.dataGb as number) < 100));
  assert.ok(less.every((m) => /^الإنترنت \d+ جيجا بدل 100$/.test(m.differsAr[0]!) && m.differsAr.at(-1)!.includes("متوسط الاستخدام حسب هيئة الاتصالات")));
  // He said what his line uses: the «less» level is not for him (his own figure decides).
  assert.ok(cheaperMatches(his, 100).every((m) => m.tier !== "less"));
  const paying = cheaperMatches(his, undefined, 3, 260 * 12);
  assert.ok(paying.some((m) => m.plan.price === 230 && m.yearly === 360));
  for (const m of paying) assert.ok(m.plan.price < 260);
});
