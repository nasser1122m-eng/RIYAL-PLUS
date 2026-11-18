/**
 * «عروض على بطاقاتك» (src/lib/advisor/offers.ts, src/data/official-offers.ts). Pure: no database, no model.
 *
 * What must hold: every offer comes from a bank's own page and links back to it; none is shown after its last
 * day; an offer is shown only for the cards the bank names (its bank, credit cards, the network when it
 * names one); and a bank we have not read is named as such instead of being left blank.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { OFFICIAL_OFFERS, OFFICIAL_OFFER_SOURCES } from "../src/data/official-offers";
import { offersForWallet, riyadhDay, type OfferCard } from "../src/lib/advisor/offers";

const sabVisa: OfferCard = { id: 1, bankSlug: "sab", bankNameAr: "البنك السعودي الأول", network: "visa", credit: true };
const sabMastercard: OfferCard = { id: 2, bankSlug: "sab", bankNameAr: "البنك السعودي الأول", network: "mastercard", credit: true };
const rajhi: OfferCard = { id: 3, bankSlug: "alrajhi", bankNameAr: "مصرف الراجحي", network: "visa", credit: true };
const rajhiMastercard: OfferCard = { id: 15, bankSlug: "alrajhi", bankNameAr: "مصرف الراجحي", network: "mastercard", credit: true };
const unread: OfferCard = { id: 16, bankSlug: "saib", bankNameAr: "البنك السعودي للاستثمار", network: "visa", credit: true };
const sabPrepaid: OfferCard = { id: 4, bankSlug: "sab", bankNameAr: "البنك السعودي الأول", network: "visa", credit: false };
const riyadVisa: OfferCard = { id: 5, bankSlug: "riyad", bankNameAr: "بنك الرياض", network: "visa", credit: true };
const anbVisa: OfferCard = { id: 6, bankSlug: "anb", bankNameAr: "البنك العربي الوطني", network: "visa", credit: true };
const anbMastercard: OfferCard = { id: 7, bankSlug: "anb", bankNameAr: "البنك العربي الوطني", network: "mastercard", credit: true };
const alinmaVisa: OfferCard = { id: 8, bankSlug: "alinma", bankNameAr: "مصرف الإنماء", network: "visa", credit: true };
const bsfVisa: OfferCard = { id: 9, bankSlug: "bsf", bankNameAr: "البنك السعودي الفرنسي", network: "visa", credit: true };
const bsfMastercard: OfferCard = { id: 10, bankSlug: "bsf", bankNameAr: "البنك السعودي الفرنسي", network: "mastercard", credit: true };
const jaziraVisa: OfferCard = { id: 11, bankSlug: "aljazira", bankNameAr: "بنك الجزيرة", network: "visa", credit: true };
const snbVisa: OfferCard = { id: 12, bankSlug: "snb", bankNameAr: "البنك الأهلي السعودي", network: "visa", credit: true };
const snbMastercard: OfferCard = { id: 13, bankSlug: "snb", bankNameAr: "البنك الأهلي السعودي", network: "mastercard", credit: true };
const biladVisa: OfferCard = { id: 14, bankSlug: "albilad", bankNameAr: "بنك البلاد", network: "visa", credit: true };
const stcCredit: OfferCard = { id: 17, bankSlug: "stcbank", bankNameAr: "بنك إس تي سي", network: "visa", credit: true };
const stcDebit: OfferCard = { id: 18, bankSlug: "stcbank", bankNameAr: "بنك إس تي سي", network: "visa", credit: false };
const amexCard: OfferCard = { id: 19, bankSlug: "amex", bankNameAr: "أمريكان إكسبريس السعودية", network: "amex", credit: true };
const READ = new Date("2026-11-14T10:00:00Z");

describe("the offers file: what was read from the banks", () => {
  it("every offer has a merchant, an offer, a last day, and a link to the bank's own page", () => {
    assert.ok(OFFICIAL_OFFERS.length > 250);
    for (const o of OFFICIAL_OFFERS) {
      assert.ok(o.merchantAr.trim().length >= 2, o.id);
      assert.ok(o.titleAr.trim().length >= 4, o.id);
      assert.match(o.endsAt, /^\d{4}-\d{2}-\d{2}$/, o.id);
      const source = OFFICIAL_OFFER_SOURCES.find((s) => s.bankSlug === o.bankSlug);
      assert.ok(source, `${o.id}: its bank has a source`);
      assert.ok(o.url.startsWith(new URL(source.url).origin + "/"), `${o.id}: links to the bank's own site`);
      assert.ok(o.endsAt > source.checkedAt, `${o.id}: was still running the day it was read`);
      assert.ok(o.pct == null || (o.pct > 0 && o.pct <= 100), o.id);
      assert.doesNotMatch(`${o.merchantAr} ${o.titleAr}`, /راتب|§/, o.id);
    }
    assert.equal(new Set(OFFICIAL_OFFERS.map((o) => o.id)).size, OFFICIAL_OFFERS.length);
  });

  it("the count each source states is the count in the file", () => {
    for (const s of OFFICIAL_OFFER_SOURCES) assert.equal(OFFICIAL_OFFERS.filter((o) => o.bankSlug === s.bankSlug).length, s.published);
  });

  it("a percentage in the offer's words is the percentage stored", () => {
    for (const o of OFFICIAL_OFFERS) {
      // «اقساط 0%» is instalments without interest, not a discount: nothing is stored for it.
      const first = o.titleAr.match(/(\d+(?:\.\d+)?)%/);
      const n = first ? Number(first[1]) : null;
      assert.equal(o.pct, n != null && n > 0 ? n : null, o.id);
    }
  });
});

describe("a second bank: Riyad Bank, read 14 Nov 2026", () => {
  it("its offers are shown for its credit cards, and only for them", () => {
    const mine = offersForWallet([riyadVisa], READ);
    assert.equal(mine.offers.length, 42);
    assert.ok(mine.offers.every((o) => o.bankSlug === "riyad" && o.url.startsWith("https://www.riyadbank.com/ar/")));
    // Free valet parking and free airport transfer are for a table of named cards, not for every credit card.
    assert.ok(!mine.offers.some((o) => /valet|start-your-trip/.test(o.id)));
    assert.deepEqual(mine.uncoveredBanksAr, [], "a bank that was read is not listed as unread");
    assert.ok(!offersForWallet([sabVisa], READ).offers.some((o) => o.bankSlug === "riyad"));
  });

  it("no discount code is copied, and the words carry no leftover label of the bank's page", () => {
    for (const o of OFFICIAL_OFFERS.filter((x) => x.bankSlug === "riyad")) {
      assert.equal(o.codeAr, null, o.id);
      assert.ok(!o.titleAr.startsWith("الخصم"), `${o.id}: ${o.titleAr}`);
      assert.ok(!/%\d/.test(o.titleAr), `${o.id}: ${o.titleAr}`);
    }
  });
});

describe("a third bank: Arab National Bank, read 14 Nov 2026", () => {
  it("its offers are shown for its credit cards, and the one it limits to Visa only on a Visa card", () => {
    const visa = offersForWallet([anbVisa], READ).offers;
    const mastercard = offersForWallet([anbMastercard], READ).offers;
    assert.equal(visa.length, 19);
    assert.equal(mastercard.length, 18);
    assert.deepEqual(visa.filter((o) => o.network === "visa").map((o) => o.merchantAr), ["FARFETCH"]);
    assert.ok(visa.every((o) => o.bankSlug === "anb" && o.url.startsWith("https://anb.com.sa/")));
  });

  it("what its page shows as ended, or for named cards only, is not there", () => {
    const names = OFFICIAL_OFFERS.filter((o) => o.bankSlug === "anb").map((o) => o.merchantAr).join(" ");
    assert.doesNotMatch(names, /ابن سينا|Booking|ڤوكس|بلو|شكر/);
  });
});

describe("a fourth bank: Alinma, read in part on 14 Nov 2026", () => {
  it("only the offers whose own page was read are there, each linking to that page", () => {
    const mine = offersForWallet([alinmaVisa], READ).offers;
    assert.equal(mine.length, 41);
    assert.ok(mine.every((o) => o.url.startsWith("https://www.alinma.com/ar/Media-Campaigns/Stores/")));
    assert.equal(new Set(mine.map((o) => o.url)).size, 41);
  });

  it("the bank's own products, points vouchers and offers for Signature and Infinite only are not there", () => {
    const ids = OFFICIAL_OFFERS.filter((o) => o.bankSlug === "alinma").map((o) => o.id).join(" ");
    assert.doesNotMatch(ids, /saco|transfer|salary|voucher|claro|ago|coya|beefbar|urth|crazy/);
  });
});

describe("a fifth bank: Banque Saudi Fransi, read 14 Nov 2026", () => {
  it("an offer under one network's logo is shown on that network's cards only", () => {
    const visa = offersForWallet([bsfVisa], READ).offers;
    const mastercard = offersForWallet([bsfMastercard], READ).offers;
    assert.equal(visa.length, 83 - 8);
    assert.equal(mastercard.length, 83 - 1);
    assert.deepEqual(visa.filter((o) => o.network === "visa").map((o) => o.merchantAr), ["Farfetch"]);
    assert.equal(mastercard.filter((o) => o.network === "mastercard").length, 8);
    assert.ok(visa.every((o) => o.url.startsWith("https://bsf.sa/arabic/personal/cards/offers/")));
  });

  it("the two offers its pages limit to card tiers are not there", () => {
    assert.ok(!OFFICIAL_OFFERS.some((o) => o.bankSlug === "bsf" && /vox|eleven/.test(o.id)));
  });
});

describe("a sixth bank: Bank AlJazira, read 14 Nov 2026", () => {
  it("only the two offers still running on the bank's page are there", () => {
    const mine = offersForWallet([jaziraVisa], READ);
    assert.deepEqual(mine.offers.map((o) => o.merchantAr).sort(), ["الحميضي", "منتجات لاوني"]);
    assert.deepEqual(mine.uncoveredBanksAr, []);
  });
});

describe("a seventh bank: Saudi National Bank, read 14 Nov 2026", () => {
  it("an offer the bank words «من ماستركارد» is shown on Mastercard cards only", () => {
    const visa = offersForWallet([snbVisa], READ).offers;
    const mastercard = offersForWallet([snbMastercard], READ).offers;
    assert.equal(mastercard.length, 102);
    assert.equal(visa.length, 42);
    assert.ok(visa.every((o) => o.network == null));
    assert.ok(mastercard.every((o) => o.url.startsWith("https://www.alahli.com/ar/")));
  });

  it("an offer abroad carries the country the bank gives, and none is for Elite or Wessam customers only", () => {
    const snb = OFFICIAL_OFFERS.filter((o) => o.bankSlug === "snb");
    assert.equal(snb.find((o) => o.id === "snb:offers/sls-barcelona")?.countryAr, "إسبانيا");
    assert.ok(snb.filter((o) => o.countryAr === "بريطانيا").length >= 10);
    assert.ok(!snb.some((o) => /wessam|elite|amazon-prime/.test(o.id)));
  });
});

describe("an eighth bank: Bank Albilad, read 14 Nov 2026", () => {
  it("only the offer its page gives to every Visa card is there", () => {
    const mine = offersForWallet([biladVisa], READ);
    assert.deepEqual(mine.offers.map((o) => o.id), ["albilad:farfetch"]);
    assert.deepEqual(mine.uncoveredBanksAr, []);
  });
});

describe("a ninth bank: Al Rajhi, read 14 Nov 2026", () => {
  it("its shop offers are there, the museum's on Visa cards only, and no loyalty-points or named-tier offer", () => {
    const visa = offersForWallet([rajhi], READ).offers;
    const mastercard = offersForWallet([rajhiMastercard], READ).offers;
    assert.equal(visa.length, 44);
    assert.equal(mastercard.length, 43);
    assert.ok(visa.every((o) => o.url.startsWith("https://www.alrajhibank.com.sa/Personal/Offers/CardsOffers/")));
    assert.ok(!visa.some((o) => /Hungerstation|VOX|Muvi|GigSky|Louvre|Eiffel|Drybar|Mokafaa/i.test(o.id)));
  });
});

describe("a tenth bank: STC Bank, read 14 Nov 2026", () => {
  it("its credit cards see the offers; an offer for prepaid cards only is not there", () => {
    const mine = offersForWallet([stcCredit], READ).offers;
    assert.equal(mine.length, 41);
    assert.equal(offersForWallet([stcDebit], READ).offers.length, 0);
    assert.ok(!mine.some((o) => /sweater|almatar|louvre|international-purchases/.test(o.id)));
  });

  it("no offer is held longer than the offer's own page supports", () => {
    // The listing prints 2027 where the pages' terms say 2026: only an offer whose terms give the later year keeps it.
    const late = OFFICIAL_OFFERS.filter((o) => o.bankSlug === "stcbank" && o.endsAt > "2026-12-31").map((o) => o.id);
    assert.deepEqual(late.sort(), ["stcbank:moalimy-offer", "stcbank:oxygen-offer"]);
  });
});

describe("an eleventh issuer: American Express Saudi Arabia, read 14 Nov 2026", () => {
  it("its cards see its offers, each linking to the issuer's own list", () => {
    const mine = offersForWallet([amexCard], READ);
    assert.equal(mine.offers.length, 99);
    assert.ok(mine.offers.every((o) => o.network == null && o.url.startsWith("https://www.americanexpress.com.sa/")));
    assert.deepEqual(mine.uncoveredBanksAr, []);
    assert.ok(!mine.offers.some((o) => /غرينتاهب|Membership/.test(o.merchantAr)));
  });
});

describe("the offers a wallet sees", () => {
  it("a bank's offer is shown for that bank's credit cards only", () => {
    const { offers, sources, uncoveredBanksAr } = offersForWallet([sabVisa, unread], READ);
    assert.ok(offers.length > 200);
    assert.ok(offers.every((o) => o.bankSlug === "sab" && o.cardIds.length === 1 && o.cardIds[0] === sabVisa.id));
    assert.deepEqual(sources.map((s) => [s.bankSlug, s.count]), [["sab", offers.length]]);
    assert.deepEqual(uncoveredBanksAr, ["البنك السعودي للاستثمار"]);
    assert.equal(offersForWallet([sabPrepaid], READ).offers.length, 0, "a prepaid card is not a credit card");
  });

  it("an offer the bank writes for one network is shown only for a card on that network", () => {
    const visa = offersForWallet([sabVisa], READ).offers;
    const mastercard = offersForWallet([sabMastercard], READ).offers;
    assert.ok(visa.every((o) => o.network == null));
    const only = mastercard.filter((o) => o.network === "mastercard").map((o) => o.merchantAr);
    assert.ok(only.includes("Booking.com") && only.includes("Trip.com"), only.join(", "));
    assert.equal(mastercard.length, visa.length + only.length);
    const both = offersForWallet([sabVisa, sabMastercard], READ).offers;
    assert.deepEqual(both.find((o) => o.merchantAr === "Booking.com")!.cardIds, [sabMastercard.id]);
    assert.deepEqual(both.find((o) => o.network == null)!.cardIds, [sabVisa.id, sabMastercard.id]);
  });

  it("a bank we have not read is named, and nothing is invented for it", () => {
    // The bank here must be one whose offers page has not been read: move it on when that bank is read.
    assert.ok(!OFFICIAL_OFFER_SOURCES.some((x) => x.bankSlug === unread.bankSlug));
    const r = offersForWallet([unread], READ);
    assert.equal(r.offers.length, 0);
    assert.equal(r.sources.length, 0);
    assert.deepEqual(r.uncoveredBanksAr, ["البنك السعودي للاستثمار"]);
  });

  it("an offer is gone the day after its last day, so an old snapshot never shows an expired offer", () => {
    const first = OFFICIAL_OFFERS.filter((o) => o.bankSlug === "sab").sort((a, b) => a.endsAt.localeCompare(b.endsAt))[0];
    const lastDay = new Date(`${first.endsAt}T09:00:00Z`);
    const dayAfter = new Date(lastDay.getTime() + 24 * 3600_000);
    assert.ok(offersForWallet([sabMastercard], lastDay).offers.some((o) => o.id === first.id));
    assert.ok(!offersForWallet([sabMastercard], dayAfter).offers.some((o) => o.id === first.id));
    assert.equal(offersForWallet([sabMastercard], new Date("2030-01-01T00:00:00Z")).offers.length, 0);
  });

  it("the day is Riyadh's day, not London's", () => {
    assert.equal(riyadhDay(new Date("2026-12-31T21:30:00Z")), "2027-01-01");
    assert.equal(riyadhDay(new Date("2026-12-31T20:30:00Z")), "2026-12-31");
  });

  it("inside each kind the biggest stated discount comes first", () => {
    const { offers } = offersForWallet([sabMastercard], READ);
    for (let i = 1; i < offers.length; i++) {
      if (offers[i].category !== offers[i - 1].category) continue;
      assert.ok((offers[i - 1].pct ?? -1) >= (offers[i].pct ?? -1), `${offers[i - 1].id} before ${offers[i].id}`);
    }
  });
});

describe("the public offers page", () => {
  it("lists every offer that has not ended, soonest last day first, with each bank's own name", async () => {
    const { liveOffers } = await import("../src/lib/advisor/offers");
    const { OFFICIAL_OFFERS } = await import("../src/data/official-offers");
    const now = new Date("2026-11-15T09:00:00Z");
    const page = liveOffers(new Map([["sab", "الأول"]]), now);
    const live = OFFICIAL_OFFERS.filter((o) => o.endsAt >= "2026-11-15");
    assert.equal(page.offers.length, live.length);
    assert.ok(page.offers.every((o, i, all) => i === 0 || all[i - 1].endsAt <= o.endsAt));
    assert.equal(page.sources.reduce((t, s) => t + s.count, 0), page.offers.length);
    assert.equal(page.sources.find((s) => s.bankSlug === "sab")?.bankNameAr, "الأول");
    const later = liveOffers(new Map(), new Date("2027-01-02T09:00:00Z"));
    assert.ok(later.offers.every((o) => o.endsAt >= "2027-01-02") && later.offers.length < page.offers.length);
  });
});

describe("the home offers box's count (copy release, 19 Nov 2026)", () => {
  it("counts the live offers and the banks they come from, like the offers page", async () => {
    const { liveOffers, liveOffersSummary } = await import("../src/lib/advisor/offers");
    const now = new Date("2026-11-18T09:00:00Z");
    const page = liveOffers(new Map(), now);
    const summary = liveOffersSummary(now);
    assert.equal(summary.offers, page.offers.length);
    assert.equal(summary.banks, new Set(page.offers.map((o) => o.bankSlug)).size);
    assert.ok(summary.banks >= 1 && summary.banks <= OFFICIAL_OFFER_SOURCES.length);
    // Offers past their last day drop out of both.
    assert.ok(liveOffersSummary(new Date("2027-01-02T09:00:00Z")).offers < summary.offers);
  });
});
