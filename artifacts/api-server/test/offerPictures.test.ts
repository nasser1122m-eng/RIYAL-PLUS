import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { OFFICIAL_OFFERS } from "../src/data/official-offers";
import { liveOffers, offersForWallet } from "../src/lib/advisor/offers";
import { BANNER_PICTURES, offerPicture } from "../src/lib/offer-pictures";

const PUBLIC = fileURLToPath(new URL("../../qaren/public", import.meta.url));

test("every offer picture is a file on our own site, never a bank's address", () => {
  for (const o of OFFICIAL_OFFERS) {
    const p = offerPicture(o);
    if (p == null) continue;
    assert.match(p, /^\/assets\/(offers|brands)\/[\w.-]+$/, `${o.id}: ${p}`);
    assert.ok(existsSync(`${PUBLIC}${p}`), `${o.id}: ${p} is missing`);
  }
});

test("the offers the site serves carry our picture or none", () => {
  const now = new Date("2026-11-18T12:00:00Z");
  const all = liveOffers(new Map(), now).offers;
  assert.ok(all.length > 0);
  for (const o of all) assert.ok(o.imageUrl == null || o.imageUrl.startsWith("/assets/"), `${o.id}: ${o.imageUrl}`);
  // On 18 Nov 2026, all but 6 of the live offers had a picture (4 with only anb's general banner, 2 at Bank AlJazira).
  // Since 19 Nov, up to 11 more show their shop's letter: our copy was an ad banner with its own figure.
  const withPicture = all.filter((o) => o.imageUrl).length;
  assert.ok(withPicture >= all.length - 6 - BANNER_PICTURES.size, `${withPicture} of ${all.length}`);
  const card = { id: 1, bankSlug: "alinma", bankNameAr: "مصرف الإنماء", network: null, credit: true };
  for (const o of offersForWallet([card], now).offers) assert.ok(o.imageUrl == null || o.imageUrl.startsWith("/assets/"));
});

test("a shop the bank lists twice gets the picture from its other offer, and our stores their logo", () => {
  const withOne = OFFICIAL_OFFERS.find((o) => o.imageUrl && offerPicture(o)?.startsWith("/assets/offers/"));
  assert.ok(withOne);
  assert.equal(offerPicture({ id: "x:none", imageUrl: null, merchantAr: withOne.merchantAr }), offerPicture(withOne));
  assert.equal(offerPicture({ id: "x:none", imageUrl: null, merchantAr: "أُناس" }), "/assets/brands/ounass.png");
  assert.equal(offerPicture({ id: "x:none", imageUrl: "https://bank.example/new.png", merchantAr: "متجر جديد" }), null);
});

test("an ad banner with its own figure is never a tile's picture (brief B3.5, 19 Nov 2026)", () => {
  assert.equal(BANNER_PICTURES.size, 11);
  for (const o of OFFICIAL_OFFERS) {
    const p = offerPicture(o);
    if (p) assert.ok(!BANNER_PICTURES.has(p.split("/").pop()!), `${o.id}: ${p}`);
  }
  // Al Rajhi's «المطار» banner gives way to the other bank's «المطار» logo.
  const almatar = OFFICIAL_OFFERS.find((o) => o.id === "alrajhi:Travel-and-Entertainment/almatar");
  assert.ok(almatar);
  const pic = offerPicture(almatar);
  assert.ok(pic == null || !BANNER_PICTURES.has(pic.split("/").pop()!));
});
