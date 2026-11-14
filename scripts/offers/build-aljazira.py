"""
Bank AlJazira card offers: SOURCE and ROWS, which build.py writes into
artifacts/api-server/src/data/official-offers.ts.

Source: https://www.aljazirabank.com.sa/ar-sa/personal/offers, read on 14 Nov 2026 in a real browser.
«عروض الشركاء» holds 69 offers under seven tabs, each with its terms in a window on the same page (no page of
its own), so every offer here links to the listing page. The section says the offers are for AlJazira credit
cards or mada.

aljazira-2026-11-14.listing.txt holds the 69, one per line, written by a script in the page:
  number|shop|the last day the bank shows («حتى …»)|names a code (1/0)|says it does not apply with phone
  wallets (1/0)|tab (tab-1 تسوق, 2 المطاعم, 3 صحة و جمال, 4 السفر و السياحة, 5 خدمات عامة, 6 ترفيه)|
  C when the terms name credit cards
Its SHA-256 was computed in the page and equals the file's without its last newline (9bb0219c…).

Published: 2. The bank's page still shows 67 offers whose own last day has passed (some by more than a year);
they are not published. Only «الحميضي» (until 1 May 2028) and «منتجات لاوني» (until 30 Apr 2027) are running.
Not taken: «عروض برامج ويلث وبريميوم» (for customers of those programmes, not for a card), and the Visa and
Mastercard sections, which link to the networks' own sites.

No discount code is copied.
Run: python3 scripts/offers/build.py
"""
import hashlib, re, pathlib

HERE = pathlib.Path(__file__).parent
DATE = "2026-11-14"
LISTING = "https://www.aljazirabank.com.sa/ar-sa/personal/offers"
LISTING_SHA = "9bb0219cd908f28dd00d1ea4c4df27e9b7980917be6921d681ea06df45a8d5ad"
KIND = {"tab-1": "shop", "tab-2": "dine", "tab-3": "health", "tab-4": "travel", "tab-5": "life", "tab-6": "fun", "tab-7": "life"}
# number → (id, the offer in the bank's words shortened)
OFFER = {
    0: ("alhumaidi", "خصم 50% في المتجر الإلكتروني"),
    7: ("lawni", "خصم 30% في الموقع"),
}

body = (HERE / f"aljazira-{DATE}.listing.txt").read_text(encoding="utf8").rstrip("\n")
assert hashlib.sha256(body.encode()).hexdigest() == LISTING_SHA, "the listing is not the one read from the bank's page"

rows, ended = [], 0
for line in body.split("\n"):
    n, name, ends, code, wallet, tab, cards = line.split("|")
    n = int(n)
    assert re.fullmatch(r"\d{4}-\d{2}-\d{2}", ends), line
    if ends <= DATE:
        ended += 1
        assert n not in OFFER
        continue
    slug, title = OFFER[n]
    assert cards == "C", line
    m = re.search(r"(\d+(?:\.\d+)?)%", title)
    rows.append({
        "id": f"aljazira:{slug}", "bankSlug": "aljazira", "merchantAr": name, "titleAr": title, "pct": float(m.group(1)) if m else None,
        "category": KIND[tab], "countryAr": None, "endsAt": ends, "url": LISTING, "cardsAr": "بطاقات الجزيرة الائتمانية ومدى", "network": None,
        "codeAr": None, "needsCode": code == "1", "cardOnly": wallet == "1",
    })
assert len(rows) == 2 and ended == 67

SOURCE = {"bankSlug": "aljazira", "titleAr": "صفحة عروض بطاقات بنك الجزيرة", "url": LISTING, "checkedAt": DATE, "listed": 69, "published": len(rows)}
ROWS = rows
NOTE = "بنك الجزيرة: its offers page, where each offer's terms open on the same page. 69 listed, 67 of them past the last day the bank itself shows, 2 published; see build-aljazira.py."
print("aljazira offers:", len(rows), "| ended on the bank's own page:", ended)

if __name__ == "__main__":
    print("this bank alone is not written to the site: run scripts/offers/build.py")
