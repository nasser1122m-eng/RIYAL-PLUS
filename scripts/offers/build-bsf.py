"""
Banque Saudi Fransi (BSF) card offers: SOURCE and ROWS, which build.py writes into
artifacts/api-server/src/data/official-offers.ts.

Source: https://bsf.sa/arabic/personal/cards/offers/all-offers, read on 14 Nov 2026 in a real browser.
The listing loads eight offers at a time; all 95 were loaded with the page's own «حمل المزيد». Each offer shows
its sentence, its last day, the shop, and the logos of the networks it applies to. Ten had ended by 14 Nov.
The other 85 pages were read one at a time with a pause between them; each one's «العرض ساري حتى …» equals the
date on the listing (85 of 85).

bsf-2026-11-14.listing.txt holds those 85, one per line, written by a script in the page:
  number|path|shop as the bank writes it|last day|names a code (1/0)|says it does not apply with phone wallets
  (1/0)|network logos (all = Visa, mada and Mastercard)|first percentage in the sentence|flat or upto|
  cards: C = the sentence names credit cards, A = «بطاقات البنك السعودي الفرنسي» (its page says credit, mada
  and prepaid)
Its SHA-256 was computed in the page and equals the file's without its last newline (c231b573…).

Published: 83. Left out of the 85: «ايليفن ويشز» and «VOX Cinema», whose pages name card tiers (Signature,
Infinite, World…); this site matches offers by bank and network, not by card tier.
Not read: the bank's «العروض قصيرة المدة» page, and «عروض برنامج قسّطها» (an instalment programme).

An offer with only the Mastercard logo is shown on Mastercard cards only; the same for Visa.
The words of each offer are built from the bank's sentence. No discount code is copied.
Run: python3 scripts/offers/build.py
"""
import hashlib, re, pathlib

HERE = pathlib.Path(__file__).parent
DATE = "2026-11-14"
BASE = "https://bsf.sa/arabic/personal/cards/offers/"
LISTING_SHA = "c231b5739177c5129cfb52067b9314ea0a0a108eeefd08bba85295164e457b0e"
LISTED = 95

KIND = {"travel": "travel", "live-well": "health", "shopping": "shop", "restaurants": "dine", "entertainment": "fun"}
LEFT_OUT = {26: "named card tiers", 86: "named card tiers"}
# number → (words, percentage) where the sentence is not «خصم N%»: Paul writes «%15»; two travel sites give two rates.
WORDS = {
    13: ("خصم 15%", 15.0),
    15: ("خصم 10% على الفنادق و5% على الطيران", 10.0),
    16: ("خصم 8% على الفنادق و5% على الطيران", 8.0),
    93: ("وفّر حتى 500 ريال", None),
}
PREFIX = {"flat": "خصم", "upto": "خصم حتى"}
NETWORK = {"mastercard": "mastercard", "visa": "visa", "all": None, "visa+mastercard": None}
CARDS = {"mastercard": "بطاقات BSF ماستركارد الائتمانية", "visa": "بطاقات BSF فيزا الائتمانية", None: "بطاقات BSF الائتمانية"}

body = (HERE / f"bsf-{DATE}.listing.txt").read_text(encoding="utf8").rstrip("\n")
assert hashlib.sha256(body.encode()).hexdigest() == LISTING_SHA, "the listing is not the one read from the bank's page"

rows = []
for line in body.split("\n"):
    n, path, name, ends, code, wallet, logos, pct, shape, cards = line.split("|")
    n = int(n)
    if n in LEFT_OUT:
        continue
    assert re.fullmatch(r"\d{4}-\d{2}-\d{2}", ends) and ends > DATE, line
    assert cards in {"C", "A"}, line
    if n in WORDS:
        title, p = WORDS[n]
    else:
        title, p = f"{PREFIX[shape]} {pct}%", float(pct)
    network = NETWORK[logos]
    rows.append({
        "id": f"bsf:{path.split('/')[-1].lstrip('-')}", "bankSlug": "bsf", "merchantAr": re.sub(r"\s+Offer$", "", name).strip(), "titleAr": title, "pct": p,
        "category": KIND[path.split("/")[0]], "countryAr": None, "endsAt": ends, "url": BASE + path, "cardsAr": CARDS[network], "network": network,
        "codeAr": None, "needsCode": code == "1", "cardOnly": wallet == "1",
    })
assert len(rows) == 83 and len({r["id"] for r in rows}) == 83

SOURCE = {"bankSlug": "bsf", "titleAr": "صفحة عروض بطاقات البنك السعودي الفرنسي", "url": BASE + "all-offers", "checkedAt": DATE, "listed": LISTED, "published": len(rows)}
ROWS = rows
NOTE = "البنك السعودي الفرنسي (BSF): its «كل العروض» page and each offer's own page. 95 on the listing, 10 ended, 83 published; see build-bsf.py."
print("bsf offers:", len(rows), "| with a code:", sum(r["needsCode"] for r in rows), "| not with phone wallets:", sum(r["cardOnly"] for r in rows), "| one network:", sum(1 for r in rows if r["network"]))

if __name__ == "__main__":
    print("this bank alone is not written to the site: run scripts/offers/build.py")
