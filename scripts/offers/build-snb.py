"""
Saudi National Bank (SNB, الأهلي) card offers: SOURCE and ROWS, which build.py writes into
artifacts/api-server/src/data/official-offers.ts.

Source: https://www.alahli.com/ar/pages/personal-banking/credit-cards/credit-card-promotions and its pages by
kind (dining, travel, shopping, health, leisure-and-entertainment, services) and «دليلك» (restaurants, for SNB
credit cards), read on 14 Nov 2026 in a real browser. The site itself hides offers that have ended.
112 distinct offers were listed. 8 are for Elite and Wessam customers and were not read. The other 104 pages
were read one at a time with a pause; each one's own page gives the same last day as the listing (104 of 104).

snb-2026-11-14.listing.txt holds those 104, one per line, written by a script in the page:
  number|path|shop as the bank writes it|last day|names a code (1/0)|says it does not apply with phone wallets
  (1/0)|mc when the sentence says «من ماستركارد», else all|first percentage in the sentence|flat, upto or extra|
  the bank's tags|the kind pages it sits on (D dining, T travel, S shopping, H health, F leisure, L services,
  K «دليلك»)
Its SHA-256 was computed in the page and equals the file's without its last newline (2d70c75b…).

Published: 102. Left out of the 104: «Amazon Prime» (Mastercard World and World Elite only) and one «دليلك»
restaurant whose listing gives no offer sentence.

Each SNB offer page also lists the cards that qualify, by name. That list is not used yet: this site matches
offers by bank and network. It is the data to use when matching by card is built.

A country is stored when the bank's tag gives one («دليلك»: محلي, الإمارات, المملكة المتحدة, فرنسا) or the
bank's own name for the offer names the place (Dubai, Istanbul, Barcelona, Egypt, Heathrow). An offer tagged
«دولي» with no place is stored as «خارج السعودية».
The words of each offer are built from the bank's sentence. No discount code is copied.
Run: python3 scripts/offers/build.py
"""
import hashlib, re, pathlib

HERE = pathlib.Path(__file__).parent
DATE = "2026-11-14"
LISTING = "https://www.alahli.com/ar/pages/personal-banking/credit-cards/credit-card-promotions"
BASE = "https://www.alahli.com/ar/"
LISTING_SHA = "2d70c75b71fbe3480aaa7548effc3f3e6a1be5897bb9d39d42e1883fbb0beb11"
LISTED = 112

PAGE_KIND = {"D": "dine", "T": "travel", "S": "shop", "H": "health", "F": "fun", "L": "life", "K": "dine"}
TAG_KIND = {"مطاعم": "dine", "Education": "life"}
LEFT_OUT = {22: "Mastercard World and World Elite only", 81: "no offer sentence on the listing"}
# number → (words, percentage) where the sentence is not a plain percentage.
WORDS = {
    1: ("خصم 52% على رسوم التسجيل", 52.0),
    23: ("4 مأكولات أو مشروبات مجانية", None),
    40: ("خصم 15 ريال كل شهر", None),
    49: ("ترقية مجانية على القهوة", None),
    51: ("خصم 15% على أجنحة مختارة", 15.0),
    52: ("خصم حتى 1,000 ريال", None),
    96: ("حلى مجاني", None), 97: ("حلى مجاني", None), 98: ("حلى مجاني", None),
}
NAME = {51: "فنادق ومنتجعات Shangri-La"}
PREFIX = {"flat": "خصم", "upto": "خصم حتى", "extra": "خصم إضافي"}
TAG_COUNTRY = {"محلي": "السعودية", "الامارات العربية المتحدة": "الإمارات", "المملكة المتحدة": "بريطانيا", "فرنسا": "فرنسا"}
# The bank's own name for the offer names the place.
PLACE = {6: "تركيا", 7: "مصر", 9: "إسبانيا", 15: "الإمارات", 19: "الإمارات", 23: "الإمارات", 24: "بريطانيا", 44: "تركيا"}

body = (HERE / f"snb-{DATE}.listing.txt").read_text(encoding="utf8").rstrip("\n")
assert hashlib.sha256(body.encode()).hexdigest() == LISTING_SHA, "the listing is not the one read from the bank's page"

rows = []
for line in body.split("\n"):
    n, path, name, ends, code, wallet, net, pct, shape, tags, pages = line.split("|")
    n = int(n)
    if n in LEFT_OUT:
        continue
    assert re.fullmatch(r"\d{4}-\d{2}-\d{2}", ends) and ends > DATE, line
    if n in WORDS:
        title, p = WORDS[n]
    else:
        assert pct and shape in PREFIX, line
        title, p = f"{PREFIX[shape]} {pct}%", float(pct)
    tag_list = tags.split("+") if tags else []
    kind = PAGE_KIND[pages[0]] if pages else next(TAG_KIND[t] for t in tag_list if t in TAG_KIND)
    country = PLACE.get(n) or next((TAG_COUNTRY[t] for t in tag_list if t in TAG_COUNTRY), None)
    if country is None and "دولي" in tag_list:
        country = "خارج السعودية"
    network = "mastercard" if net == "mc" else None
    rows.append({
        "id": f"snb:{path}", "bankSlug": "snb", "merchantAr": NAME.get(n, name), "titleAr": title, "pct": p,
        "category": kind, "countryAr": country, "endsAt": ends, "url": BASE + path,
        "cardsAr": "بطاقات SNB من ماستركارد" if network else "بطاقات SNB", "network": network,
        "codeAr": None, "needsCode": code == "1", "cardOnly": wallet == "1",
    })
assert len(rows) == 102 and len({r["id"] for r in rows}) == 102

SOURCE = {"bankSlug": "snb", "titleAr": "صفحة عروض بطاقات البنك الأهلي السعودي", "url": LISTING, "checkedAt": DATE, "listed": LISTED, "published": len(rows)}
ROWS = rows
NOTE = "البنك الأهلي السعودي (SNB): its card offers pages and each offer's own page. 112 listed, 8 for Elite and Wessam customers, 102 published; see build-snb.py."
print("snb offers:", len(rows), "| with a code:", sum(r["needsCode"] for r in rows), "| not with phone wallets:", sum(r["cardOnly"] for r in rows), "| Mastercard only:", sum(1 for r in rows if r["network"]), "| abroad:", sum(1 for r in rows if r["countryAr"] not in (None, "السعودية")))

if __name__ == "__main__":
    print("this bank alone is not written to the site: run scripts/offers/build.py")
