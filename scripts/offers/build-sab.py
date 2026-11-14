#!/usr/bin/env python3
"""
Official offers of SAB (البنك السعودي الأول), 14 Nov 2026 — from the bank's own pages to the site's data file.

Inputs, all read from the bank's public offers pages in a real browser on 14 Nov 2026:
  sab-<date>.listing.txt            one line per offer on the «جميع العروض» page:
                                    path|merchant|offer text|end date|country|category when it differs from the path|cards
                                    (blank country = السعودية or not given; blank cards = credit cards and mada)
                                    SHA-256 of the file body equals the one computed on the page.
  sab-<date>.flags.txt              one digit per line of the listing, from each offer's own terms page:
                                    1 = its end date equals the listing's, 2 = it names a discount code,
                                    4 = it says the offer does not apply when paying with a phone wallet.
  sab-<date>.undefined-country.txt  offers the listing gives no country for.

Rule: an offer is published only when its own terms page confirms the listing's end date. Six offers whose
two pages give two future dates are kept with the earlier one. Everything else is left out.
Output: artifacts/api-server/src/data/official-offers.ts
"""
import hashlib, json, re, sys
from pathlib import Path

HERE = Path(__file__).parent
DATE = "2026-11-14"
BASE = "https://www.sab.com/ar/personal/compare-credit-cards/credit-card-special-offers/"
LISTING_SHA = "a6ce654bad79839c099c4d20ce707657acd649114145589e6ec727995c16b308"
FLAGS_SHA_PREFIX = "8cc32df363fd72cc"

body = (HERE / f"sab-{DATE}.listing.txt").read_text(encoding="utf8").rstrip("\n")
assert hashlib.sha256(body.encode()).hexdigest() == LISTING_SHA, "the listing is not the one read from the bank's page"
lines = body.split("\n")
flags = "".join((HERE / f"sab-{DATE}.flags.txt").read_text().split())
assert len(flags) == len(lines) and hashlib.sha256(flags.encode()).hexdigest().startswith(FLAGS_SHA_PREFIX), "flags do not match the listing"
undefined = set((HERE / f"sab-{DATE}.undefined-country.txt").read_text().split())

# Two official pages, two future end dates: the earlier one is published.
EARLIER = {
    "dining-groceries/bourbon-tc": "2027-09-01",
    "entertainment/brooke-house-college-tc": "2026-12-01",
    "shopping/aura-living-tc": "2027-06-01",
    "travel/almatar-19feb25": "2026-12-30",
    "travel/biltmore-hotel-tbilisi-tc": "2027-06-30",
    "travel/golden-tulip-hotel-tc": "2027-06-01",
}
COUNTRY = {"": "السعودية", "AE": "الإمارات", "BH": "البحرين", "EG": "مصر", "UK": "بريطانيا", "TH": "تايلاند", "QA": "قطر", "INT": "دولي"}
PREFIX = {"dining-groceries": "dine", "shopping": "shop", "travel": "travel", "lifestyle": "life", "spa-health-wellness": "health", "entertainment": "fun"}
PLACE = r"\s*[-–]\s*(السعودية|البحرين|لندن|مصر|الإمارات العربية المتحدة|الامارات العربية المتحدة|الامارات|المغرب|الرياض)\s*$"
SUFFIX_COUNTRY = {"السعودية": "السعودية", "الرياض": "السعودية", "البحرين": "البحرين", "لندن": "بريطانيا", "مصر": "مصر", "الإمارات العربية المتحدة": "الإمارات", "الامارات العربية المتحدة": "الإمارات", "الامارات": "الإمارات", "المغرب": "المغرب"}
MASTERCARD = re.compile(r"ماستر\s?كارد")
# The few offers the bank words differently: merchant and offer, kept to what its page says.
WORDING = {
    "dining-groceries/tim-hortons-tc": ("تيم هورتنز", "اطلب أي مشروب واحصل على الثاني مجاناً"),
    "entertainment/lingokids-tc": ("LingoKids Plus", "شهر مجاني وخصم 20% على العضوية الشهرية"),
    "shopping/bicester-village-shopping-collection-tc": ("مجموعة قرية بيستر للتسوق", "عروض مميزة"),
    "shopping/myus-tc": ("MyUS", "عروض مميزة"),
    "spa-health-wellness/fiit-tc": ("Fiit", "عروض مميزة"),
    "travel/hotelux-tc": ("HoteLux", "عروض مميزة"),
    "travel/ole-sereni-hotels-tc": ("Ole-Sereni Hotels", "عرض خاص على الفنادق"),
    "travel/booking-tc2": ("Booking.com", "استرداد نقدي 7%"),
    "travel/complimentary-airport-transfers-with-careem-tc": ("كريم", "خدمة نقل مجانية من وإلى المطار"),
    "travel/heathrow-express-tc": ("Heathrow Express", "خصم 12%"),
    "travel/almatar-19feb25": ("المطار", "10% كاش باك على حجوزات الفنادق و5% على حجوزات الطيران"),
    "travel/airalo": ("Airalo", "خصم 20%"),
}
# Codes the listing itself prints (the others are on each offer's page and are not copied here).
CODES = {"travel/almatar-19feb25": "SAB10 للفنادق و SAB5 للطيران"}


def tidy_title(t: str) -> str:
    t = re.sub(r"\s*عند استخدام بطاقات الأول ماستركارد الائتمانية\s*$", "", t)
    t = re.sub(r"%\s*(\d+)", r"\1%", t)          # «خصم %20»
    t = re.sub(r"(\d+)\s+%", r"\1%", t)           # «خصم 15 %»
    t = re.sub(r"خصم(\d)", r"خصم \1", t)          # «خصم15%»
    t = re.sub(r"^استمتع ب", "", t)
    t = re.sub(r"^(خصم(?: إضافي| حتى)? \d+%)\s+لدى\s+.*$", r"\1", t)
    return t.strip()


offers, left_out = {}, {"date_not_confirmed": 0, "no_offer_text": 0}
for line, flag in zip(lines, flags):
    path, merchant, title, end, country, cat, cards = line.split("|")
    f = int(flag)
    if not (f & 1) and path not in EARLIER:
        left_out["date_not_confirmed"] += 1
        continue
    end = EARLIER.get(path, end)
    raw_title = title
    if path in WORDING:
        merchant, title = WORDING[path]
    else:
        title = tidy_title(title)
    if not title:
        left_out["no_offer_text"] += 1
        continue
    place = re.search(PLACE, merchant)
    merchant = re.sub(PLACE, "", merchant).strip()
    if path in undefined and not country:
        country_ar = SUFFIX_COUNTRY.get(place.group(1)) if place else None
    else:
        country_ar = COUNTRY.get(country, country)
    pct = re.search(r"(\d+(?:\.\d+)?)%", title)
    mastercard = cards == "M" or bool(MASTERCARD.search(raw_title)) or bool(MASTERCARD.search(cards))
    cards_ar = "بطاقات الأول ماستركارد الائتمانية" if mastercard else "بطاقات الأول الائتمانية" if cards == "C" else "بطاقات الأول الائتمانية ومدى" if cards == "" else cards
    offer = {
        "id": f"sab:{path}",
        "bankSlug": "sab",
        "merchantAr": merchant,
        "titleAr": title,
        "pct": float(pct.group(1)) if pct else None,
        "category": cat or PREFIX[path.split("/")[0]],
        "countryAr": country_ar,
        "endsAt": end,
        "url": f"{BASE}{path}/",
        "cardsAr": cards_ar,
        "network": "mastercard" if mastercard else None,
        "codeAr": CODES.get(path),
        "needsCode": bool(f & 2) and path not in CODES,
        "cardOnly": bool(f & 4),
    }
    # The same merchant under two headings of the bank's page: keep the entry that names a country, then the specific heading.
    key = path.split("/")[-1]
    rank = (country_ar is None, path.startswith("lifestyle/"))
    if key not in offers or rank < offers[key][0]:
        offers[key] = (rank, offer)

out = sorted((o for _, o in offers.values()), key=lambda o: (o["category"], o["merchantAr"].lower()))
assert all(o["endsAt"] > DATE for o in out)
assert len({o["id"] for o in out}) == len(out)

target = HERE.parent.parent / "artifacts/api-server/src/data/official-offers.ts"
head = f'''/**
 * Offers on cards, as the banks publish them. GENERATED by scripts/offers/build-sab.py — do not edit by hand.
 *
 * Today one bank: البنك السعودي الأول (SAB), read from its «جميع العروض» page and from each offer's own terms
 * page on {DATE}. An offer is here only when its terms page confirms the end date on the listing
 * ({len(lines)} on the listing, {len(out)} published; {left_out["date_not_confirmed"]} left out because the two pages disagree or the
 * terms page gives no date). Nothing is taken from the terms themselves: the visitor opens the bank's page for them.
 */
export interface OfficialOffer {{
  id: string;
  bankSlug: string;
  merchantAr: string;
  /** The offer as the bank words it, shortened: «خصم 15%», «استرداد نقدي 7%». */
  titleAr: string;
  pct: number | null;
  category: "travel" | "dine" | "shop" | "health" | "fun" | "life";
  /** Where the merchant is, as the bank says; null when its page does not say. */
  countryAr: string | null;
  /** Last day, YYYY-MM-DD. */
  endsAt: string;
  /** The offer's own page at the bank: terms, how to use it, and the discount code when there is one. */
  url: string;
  /** The cards the bank names for the offer. */
  cardsAr: string;
  network: "mastercard" | "visa" | null;
  /** A code printed on the bank's listing itself. */
  codeAr: string | null;
  /** The terms page names a discount code (not copied here). */
  needsCode: boolean;
  /** The terms page says the offer does not apply when paying with a phone wallet. */
  cardOnly: boolean;
}}

export const OFFICIAL_OFFER_SOURCES = [
  {{ bankSlug: "sab", titleAr: "صفحة عروض بطاقات البنك السعودي الأول", url: "{BASE}all-offers/", checkedAt: "{DATE}", listed: {len(lines)}, published: {len(out)} }},
] as const;

export const OFFICIAL_OFFERS: OfficialOffer[] = '''
rows = ",\n".join("  " + json.dumps(o, ensure_ascii=False) for o in out)
target.write_text(head + "[\n" + rows + ",\n];\n", encoding="utf8")
from collections import Counter
print("listed", len(lines), "published", len(out), "left out", left_out, "duplicates merged", len(lines) - left_out["date_not_confirmed"] - left_out["no_offer_text"] - len(out))
print(Counter(o["category"] for o in out), Counter(o["countryAr"] for o in out).most_common(12))
print("mastercard", sum(1 for o in out if o["network"]), "needsCode", sum(o["needsCode"] for o in out), "cardOnly", sum(o["cardOnly"] for o in out), "no pct", [o["merchantAr"] + ": " + o["titleAr"] for o in out if o["pct"] is None])
print("odd titles", sorted({o["titleAr"] for o in out if not re.fullmatch(r"خصم( حتى| إضافي)? \d+%", o["titleAr"])}))
