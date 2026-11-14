"""
Arab National Bank (anb) card offers: SOURCE and ROWS, which build.py writes into
artifacts/api-server/src/data/official-offers.ts.

Source: https://anb.com.sa/ar/web/anb/cc-offers, read on 14 Nov 2026 in a real browser.
The page holds 24 offers in a grid, each with its terms in a window on the same page (no page of its own), and
three banners above the grid with pages of their own. So every offer here links to the listing page.

anb-2026-11-14.listing.txt holds the 24 of the grid, one per line, written by a script in the bank's page:
  number|merchant as the bank writes it|last day read from the terms («المدة: من … إلى …»)|names a code (1/0)|
  says it does not apply with phone wallets (1/0)|the tabs of the bank's page it sits under
Its SHA-256 was computed on the bank's page and equals the file's without its last newline (6593d35f…).
The bank's tabs, in order: tabPanel2 التسوق, 3 المطاعم والمقاهي, 4 السفر والسياحة, 5 التطبيقات, 6 الصحة, 7 أخرى.

Published: 19. Every one of them says in its first sentence that it is paid with anb credit cards or mada,
except FARFETCH, which its terms limit to Visa cards.

Left out, and why:
  - 2 gift-card offers (بلو, شكرًا): ended 29 Sep 2026
  - عيادات ابن سينا: ended 3 Oct 2026
  - Booking and «حجوزات الفنادق»: no date on the page, and for named Mastercard tiers only
  - the banner «ڤوكس سينما» (50%, until 24 Dec 2026): for a table of 14 named cards with a number of tickets each;
    this site matches offers by bank and network, not by card, so it would show on cards outside the table
  - the banner «ZAPS»: a service with no date on its page
  - the banner «قسطها على راحتك»: an instalment programme, not a shop's offer, and not for every card

The words of each offer are the bank's first sentence, shortened. No discount code is copied.
Run: python3 scripts/offers/build.py
"""
import hashlib, re, pathlib

HERE = pathlib.Path(__file__).parent
DATE = "2026-11-14"
LISTING = "https://anb.com.sa/ar/web/anb/cc-offers"
LISTING_SHA = "6593d35f28da71346abd877d72e5380cd83317921031319332368d088f0e8b7d"
TAB_KIND = {"tabPanel2": "shop", "tabPanel3": "dine", "tabPanel4": "travel", "tabPanel6": "health"}

# number on the listing → (id, the offer in the bank's words shortened, a kind where the bank's tabs give none)
OFFER = {
    2: ("almatar", "خصم 10% على الفنادق و5% على الطيران", None),
    3: ("antifat-plus", "خصم 25%", None),
    4: ("ninjoo", "خصم 10% على الموقع", None),
    5: ("ocean-spa", "خصم 20%", "health"),           # under no tab; a spa
    6: ("farfetch", "خصم حتى 150 دولار بحسب قيمة الشراء", None),
    7: ("optatum", "خصم 25% على الموقع", "life"),     # under «التطبيقات» only, which is not a kind of spending
    8: ("qfit", "خصم حتى 60%", None),
    9: ("padel-hub", "خصم 15%", None),
    10: ("valeo-health", "خصم 20% على فحوصات الدم والمكملات", None),
    11: ("fareen-bakery", "خصم 15%", None),
    12: ("thats-chocolate", "خصم 10%", None),
    13: ("yy-chocolate", "خصم حتى 20%", None),
    14: ("carmey-chocolate", "خصم 10%", None),
    15: ("pieces", "خصم 10%", None),
    16: ("vara-chocolate", "خصم 10%", None),
    17: ("nad-chocolate", "خصم 15%", None),
    18: ("numu", "خصم 25% في التطبيق", None),
    19: ("lunch-in-a-box", "خصم 10% في الفرع", None),
    20: ("cloud-nine", "خصم 15%", None),
}
LEFT_OUT = {0: "ended", 1: "ended", 21: "ended", 22: "no date; named Mastercard tiers", 23: "no date; named Mastercard tiers"}
VISA_ONLY = {6}

body = (HERE / f"anb-{DATE}.listing.txt").read_text(encoding="utf8").rstrip("\n")
assert hashlib.sha256(body.encode()).hexdigest() == LISTING_SHA, "the listing is not the one read from the bank's page"

rows = []
for line in body.split("\n"):
    n, merchant, ends, code, wallet, tabs = line.split("|")
    n = int(n)
    if n in LEFT_OUT:
        assert n not in OFFER
        if LEFT_OUT[n] == "ended":
            assert ends < DATE, line
        else:
            assert ends == "", line
        continue
    slug, title, kind = OFFER[n]
    assert re.fullmatch(r"\d{4}-\d{2}-\d{2}", ends) and ends > DATE, line
    kinds = [TAB_KIND[t] for t in tabs.split("+") if t in TAB_KIND]
    cat = kind or kinds[0]
    m = re.search(r"(\d+(?:\.\d+)?)%", title)
    rows.append({
        "id": f"anb:{slug}", "bankSlug": "anb", "merchantAr": re.sub(r"^عرض\s+", "", merchant).strip(), "titleAr": title,
        "pct": float(m.group(1)) if m else None, "category": cat, "countryAr": "دولي" if n in VISA_ONLY else None, "endsAt": ends,
        "url": LISTING, "cardsAr": "بطاقات فيزا من البنك العربي الوطني" if n in VISA_ONLY else "بطاقات البنك العربي الوطني الائتمانية ومدى",
        "network": "visa" if n in VISA_ONLY else None, "codeAr": None, "needsCode": code == "1", "cardOnly": wallet == "1",
    })
assert len(rows) == 19 and len({r["id"] for r in rows}) == 19

SOURCE = {"bankSlug": "anb", "titleAr": "صفحة عروض بطاقات البنك العربي الوطني", "url": LISTING, "checkedAt": DATE, "listed": 27, "published": len(rows)}
ROWS = rows
NOTE = "البنك العربي الوطني (anb): its card offers page, where each offer's terms open on the same page. 27 listed, 19 published; see build-anb.py for what was left out and why."
print("anb offers:", len(rows), "| with a code:", sum(r["needsCode"] for r in rows), "| not with phone wallets:", sum(r["cardOnly"] for r in rows))

if __name__ == "__main__":
    print("this bank alone is not written to the site: run scripts/offers/build.py")
