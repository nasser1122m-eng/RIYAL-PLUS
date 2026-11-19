/**
 * The picture on a bank offer's tile (18 Nov 2026, Nasser: «تأكد إن كل الصور في المتاجر والمحلات كلها موجودة… هذه
 * نقطة جدا مهمة»). Always a file on our own site, never the bank's address:
 *
 * 1. our copy of the picture the bank's offers page gives the offer (data/offer-images.ts);
 * 2. else our copy of the picture on the offer's own page at the bank;
 * 3. else the picture of another offer for the same shop, written the same way (the banks list some shops twice);
 * 4. else, when the shop is one of our stores, that store's logo (public/assets/brands);
 * 5. else null, and the tile shows the shop's first letter.
 */
import { OFFICIAL_OFFERS, type OfficialOffer } from "../data/official-offers";
import { OFFER_IMAGES, OFFER_IMAGES_BY_OFFER } from "../data/offer-images";
import { STORES } from "../data/stores";

const norm = (s: string): string => s.trim().toLowerCase().replace(/\s+/g, " ");

/**
 * Our copies that are ad banners with their own figure printed on them (Innovation Scout's brief B3.5, 19 Nov 2026).
 * Of the 758 pictures, these 11 are, all from Al Rajhi's offers page; the rest are logos (4 are photos with no
 * figure). A banner's «20%» beside the tile's own green «20%» is the crowding, so the tile skips it: another offer's
 * logo for the same shop, the store's logo, or the shop's letter, until a logo is copied.
 */
export const BANNER_PICTURES: ReadonlySet<string> = new Set([
  "fb3b3d86f706f65d.jpg", // AliExpress
  "7cfb153d554f16ea.jpg", // صن رول
  "1c094959417753dc.jpg", // زيوكس
  "0f76908dc15a65cd.jpg", // سكيل كورت اكاديمي
  "5df7be706f685a57.jpg", // كراون بلازا الرياض
  "f3edb99b1ebd681a.jpg", // المطار
  "841dfe9ac10ce425.jpg", // منتجع رويال لازور
  "3b9469f9aa9c75a4.jpg", // ان بار
  "6f5f6fc15cd5c224.jpg", // ديتاليواوتو
  "454c880e120877cb.jpg", // هيم سبا
  "f7dccfa3a36fd949.jpg", // حكيم عيون
]);

const ownCopy = (o: Pick<OfficialOffer, "id" | "imageUrl">): string | null => {
  const file = (o.imageUrl ? OFFER_IMAGES[o.imageUrl] : undefined) ?? OFFER_IMAGES_BY_OFFER[o.id];
  return file && !BANNER_PICTURES.has(file) ? `/assets/offers/${file}` : null;
};

let byShop: Map<string, string> | null = null;
/** Shop name → a picture, from every offer that has one (built once). */
function shopPictures(): Map<string, string> {
  if (byShop) return byShop;
  byShop = new Map();
  for (const o of OFFICIAL_OFFERS) {
    const own = ownCopy(o);
    if (own && !byShop.has(norm(o.merchantAr))) byShop.set(norm(o.merchantAr), own);
  }
  for (const s of STORES) {
    if (!s.logo) continue;
    for (const name of [s.nameAr, s.nameEn, ...s.offerNames]) {
      if (name && !byShop.has(norm(name))) byShop.set(norm(name), `/assets/brands/${s.logo}`);
    }
  }
  return byShop;
}

export function offerPicture(o: Pick<OfficialOffer, "id" | "imageUrl" | "merchantAr">): string | null {
  return ownCopy(o) ?? shopPictures().get(norm(o.merchantAr)) ?? null;
}

/** The offer as the site serves it: its picture is our own copy, or null. */
export const withOwnPicture = <T extends OfficialOffer>(o: T): T => ({ ...o, imageUrl: offerPicture(o) });
