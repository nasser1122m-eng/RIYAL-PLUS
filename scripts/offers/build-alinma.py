"""
Alinma Bank card offers: SOURCE and ROWS, which build.py writes into
artifacts/api-server/src/data/official-offers.ts.

Source: https://www.alinma.com/Media-Campaigns/Stores («تستاهل أكثر»), read on 14 Nov 2026 in a real browser.
The page lists 76 offers, each with a page of its own under /ar/Media-Campaigns/Stores/<kind>/<name>.

ONLY 52 OF THE 76 PAGES WERE READ. The pages were asked for too fast (26 at a time) and the bank's site then
refused every request from that browser («Request Rejected»), a plain visit included. Reading stopped there and
was not retried. The 24 unread offers (numbers 52 to 75 on the listing) are not published. Read them later, one
page at a time with a pause, and only with the owner's word: it is his computer's address the bank refused.

alinma-2026-11-14.listing.txt holds the 52 that were read, one per line, written by a script in the page:
  number|name on the listing|last day read from the offer's own page|names a code (1/0)|
  says it does not apply with phone wallets (1/0)|the bank's kind|path|first percentage in the offer's sentence|
  flat, upto («يصل/حتى») or extra («إضافي»)|cards: C = the page names credit cards, A = «بأي من بطاقات الإنماء»,
  m = the sentence names mada too, ? = no card named
Its SHA-256 was computed in the page and equals the file's without its last newline (9e5187c1…).

Published: 41. Left out of the 52, and why:
  - 3 that are the bank's own products, not a shop's offer on a card: instalments at SACO, a gift for an
    international transfer, and a financing campaign
  - 3 vouchers bought with «أكثر» points (ايرالو, كلارو, سويتر)
  - 5 restaurants (اجو, كويا, بيف بار, ايرث كافيه, كريزي بيتزا): their pages say Signature and Infinite credit
    cards only; this site matches offers by bank and network, not by card tier

The words of each offer are built from the bank's sentence: «خصم 15%», «خصم حتى 25%», «خصم إضافي 10%».
No discount code is copied.
Run: python3 scripts/offers/build.py
"""
import hashlib, re, pathlib

HERE = pathlib.Path(__file__).parent
DATE = "2026-11-14"
LISTING = "https://www.alinma.com/Media-Campaigns/Stores"
BASE = "https://www.alinma.com/ar/Media-Campaigns/Stores/"
LISTING_SHA = "9e5187c1951f0bf1555951452545cf5ad368ad94bda0cccf9972f031651ca0b6"
LISTED = 76

KIND = {
    "سفر وسياحة": "travel", "مواقع تجارة إلكترونية": "shop", "صحة وطب": "health", "ساعات ومجوهرات وعطور": "shop",
    "أزياء ومستحضرات تجميل": "shop", "أثاث ومفروشات": "shop", "مطاعم وحلويات": "dine", "خدمات ومستلزمات السيارات": "life",
    "ترفيه": "fun", "رياضة ولياقة": "health", "عروض المتاجر العالمية": "shop",
}
LEFT_OUT = {
    0: "the bank's own product", 32: "the bank's own product", 40: "the bank's own product",
    10: "bought with points", 34: "bought with points", 36: "bought with points",
    35: "Signature and Infinite only", 37: "Signature and Infinite only", 39: "Signature and Infinite only",
    46: "Signature and Infinite only", 49: "Signature and Infinite only",
}
# Where the bank's sentence says what the discount is on.
TITLE = {9: "خصم 10% على تذاكر المباريات", 33: "خصم حتى 85% على رسوم الخدمة"}
CARDS = {"C": "بطاقات الإنماء الائتمانية", "Cm": "بطاقات الإنماء الائتمانية ومسبقة الدفع ومدى", "A": "كل بطاقات الإنماء"}
PREFIX = {"flat": "خصم", "upto": "خصم حتى", "extra": "خصم إضافي"}

body = (HERE / f"alinma-{DATE}.listing.txt").read_text(encoding="utf8").rstrip("\n")
assert hashlib.sha256(body.encode()).hexdigest() == LISTING_SHA, "the listing is not the one read from the bank's page"

rows = []
for line in body.split("\n"):
    n, name, ends, code, wallet, kind, path, pct, shape, cards = line.split("|")
    n = int(n)
    if n in LEFT_OUT:
        continue
    assert re.fullmatch(r"\d{4}-\d{2}-\d{2}", ends) and ends > DATE, line
    assert cards in CARDS and shape in PREFIX and pct, line
    title = TITLE.get(n) or f"{PREFIX[shape]} {pct}%"
    assert f"{pct}%" in title, line
    rows.append({
        "id": f"alinma:{path.split('/')[-1].lower()}", "bankSlug": "alinma", "merchantAr": name, "titleAr": title, "pct": float(pct),
        "category": KIND[kind], "countryAr": None, "endsAt": ends, "url": BASE + path, "cardsAr": CARDS[cards], "network": None,
        "codeAr": None, "needsCode": code == "1", "cardOnly": wallet == "1",
    })
assert len(rows) == 41 and len({r["id"] for r in rows}) == 41

SOURCE = {"bankSlug": "alinma", "titleAr": "صفحة عروض بطاقات مصرف الإنماء", "url": LISTING, "checkedAt": DATE, "listed": LISTED, "published": len(rows)}
ROWS = rows
NOTE = "مصرف الإنماء: its «تستاهل أكثر» page and each offer's own page. 76 on the listing, 52 pages read before the bank's site refused more, 41 published; see build-alinma.py."
print("alinma offers:", len(rows), "| with a code:", sum(r["needsCode"] for r in rows), "| not with phone wallets:", sum(r["cardOnly"] for r in rows))

if __name__ == "__main__":
    print("this bank alone is not written to the site: run scripts/offers/build.py")
