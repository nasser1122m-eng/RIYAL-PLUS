import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { BILL_TYPES, MOBILE_BRANDS, MOBILE_PLANS, SERVICES, SUB_KINDS, billsYearly, brandOf, cheaperPlans, offerLive, serviceTips, servicesOf } from "./subs-catalog";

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
    assert.equal(offerLive(SERVICES.find((s) => s.id === "osn")!, "2030-01-01"), true);
    assert.equal(offerLive(SERVICES.find((s) => s.id === "netflix")!, "2026-11-21"), false);
  });

  it("the phone plans still answer as before", () => {
    const now = MOBILE_PLANS.find((p) => p.id === "stc-3plus")!;
    assert.deepEqual(cheaperPlans(now, 30).map((p) => p.id), ["salam-99", "mobily-100", "zain-120"]);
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

describe("«خفّض فواتيرك»: the bills he types", () => {
  it("a monthly bill counts twelve times, a yearly one once", () => {
    assert.equal(billsYearly({}), 0);
    assert.equal(billsYearly({ power: 300 }), 3600);
    assert.equal(billsYearly({ rent: 30000 }), 30000);
    assert.equal(billsYearly({ power: 300, water: 50, insurance: 1200, rent: 30000 }), 3600 + 600 + 1200 + 30000);
  });

  it("anything that is not a known bill or a positive amount is left out", () => {
    assert.equal(billsYearly({ nope: 500, power: -3, water: Number.NaN } as Record<string, number>), 0);
    assert.equal(new Set(BILL_TYPES.map((b) => b.id)).size, BILL_TYPES.length);
  });
});
