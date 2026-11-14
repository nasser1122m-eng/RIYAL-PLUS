"""
Bank Albilad card offers: SOURCE and ROWS, which build.py writes into
artifacts/api-server/src/data/official-offers.ts.

Source: https://www.bankalbilad.com.sa/ar/personal/cards/offers/Pages/default.aspx, read on 14 Nov 2026 in a
real browser. The page lists 6 offers. The Arabic page of each of the four shop offers was read, one at a time.

albilad-2026-11-14.listing.txt holds the 6, one per line, written by a script in the page:
  number|name on the listing|page|last day on the listing|last day in the terms of the offer's own page
Its SHA-256 was computed in the page and equals the file's without its last newline (358694cc…).

Published: 1, Farfetch, which its page gives to every Albilad Visa card.
Left out, and why:
  - Sedra Tea: the listing says 30 Nov 2026, its own page says it ended on 1 Nov 2026
  - Almatar (10% hotels, 5% flights, until 31 Dec 2026) and the video games cashback (10%, 3 to 30 Nov 2026):
    for Travel Pass and Tamkeen Plus cards only. This site holds four other Albilad credit cards («البلاد …»)
    and matches offers by bank and network, so both would show on cards they do not cover. They come in when
    matching by card is built.
  - «Frist Year, on Us!»: a refund of the card's own fee, not a shop's offer
  - «Visa Offers»: no last day, and for Platinum, Signature and Infinite

No discount code is copied.
Run: python3 scripts/offers/build.py
"""
import hashlib, pathlib

HERE = pathlib.Path(__file__).parent
DATE = "2026-11-14"
LISTING = "https://www.bankalbilad.com.sa/ar/personal/cards/offers/Pages/default.aspx"
BASE = "https://www.bankalbilad.com.sa/ar/personal/cards/offers/"
LISTING_SHA = "358694cc9d4140d6be90ad31939af75445a73e6f0167ff2fa1e2fbc9cd48f132"

body = (HERE / f"albilad-{DATE}.listing.txt").read_text(encoding="utf8").rstrip("\n")
assert hashlib.sha256(body.encode()).hexdigest() == LISTING_SHA, "the listing is not the one read from the bank's page"
found = {int(l.split("|")[0]): l.split("|") for l in body.split("\n")}
assert len(found) == 6

n, name, page, list_end, page_end = found[0]
assert name == "Farfetch" and list_end == page_end == "2026-12-31" and list_end > DATE
assert found[1][3] != found[1][4], "Sedra Tea: the two pages now agree, read it again"

rows = [{
    "id": "albilad:farfetch", "bankSlug": "albilad", "merchantAr": "Farfetch", "titleAr": "وفّر حتى 500 ريال", "pct": None,
    "category": "shop", "countryAr": "دولي", "endsAt": list_end, "url": BASE + page, "cardsAr": "بطاقات البلاد فيزا", "network": "visa",
    "codeAr": None, "needsCode": True, "cardOnly": False,
}]

SOURCE = {"bankSlug": "albilad", "titleAr": "صفحة عروض بطاقات بنك البلاد", "url": LISTING, "checkedAt": DATE, "listed": 6, "published": len(rows)}
ROWS = rows
NOTE = "بنك البلاد: its card offers page and each shop offer's own page. 6 listed, 1 published; two more wait for matching by card; see build-albilad.py."
print("albilad offers:", len(rows))

if __name__ == "__main__":
    print("this bank alone is not written to the site: run scripts/offers/build.py")
