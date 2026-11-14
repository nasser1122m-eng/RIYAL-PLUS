"""
American Express Saudi Arabia card offers: SOURCE and ROWS, which build.py writes into
artifacts/api-server/src/data/official-offers.ts.

Source: https://www.americanexpress.com.sa/ar/content/new-amex-offers-list, read on 14 Nov 2026 in a real
browser: its six pages, then its five lists by kind (التسوق, الخدمات, الترفيه, المطاعم, الفنادق), which hold nine
offers the six pages do not show. 101 offers. Each offer's terms open in a window on the listing itself (no page
of its own), so every offer here links to the listing. Each offer's terms give the same last day as its card on
the listing (101 of 101).

amex-2026-11-14.listing.txt holds the 101, one per line, written by a script in the page:
  the site's number for the offer|shop as the site writes it|last day|names a code (1/0)|says it does not apply
  with phone wallets (1/0)|first percentage|flat or upto|the site's kind (empty for two hotels that sit under
  no kind)|1 when it is published
Its SHA-256 was computed in the page and equals the file's without its last newline (4cf097a3…).

Published: 99. Their terms say the offer is for cards issued by American Express Saudi Arabia, most of them
«جميع حاملي بطاقات أمريكان إكسبريس السعودية». 87 are a discount taken at the shop itself.
Left out: «غرينتاهب» (its terms list the cards it is for by name) and «5X Membership Rewards» (points, for
Platinum and Centurion).

The words of each offer are built from the site's own label. No discount code is copied.
Run: python3 scripts/offers/build.py
"""
import hashlib, re, pathlib

HERE = pathlib.Path(__file__).parent
DATE = "2026-11-14"
LISTING = "https://www.americanexpress.com.sa/ar/content/new-amex-offers-list"
LISTING_SHA = "4cf097a3195792a4c86bce1a646cd6bc20635429d795e4bde75a35ffc5aa4924"

# number → (words, percentage) where the label is not the whole offer.
WORDS = {
    1716: ("خصم 12% على مشتريات فوق 10,000 ريال", 12.0),
    1909: ("خصم 30 ريال عند إنفاق 100 ريال كل خميس", None),
    2045: ("خصم 30 ريال عند إنفاق 100 ريال كل جمعة", None),
    1999: ("خصم 10% على حفلات الزفاف", 10.0),
    2001: ("خصم 10% على المناسبات الاجتماعية", 10.0),
}
NAME = {1716: "ياتاغان", 1999: "دبل تري من هيلتون المركز المالي", 2001: "دبل تري من هيلتون المركز المالي", 2035: "أزهى الرياض"}
# The site files these under «الخدمات» or under no kind; their own sentence is about a stay, a meal or groceries.
KIND = {1686: "travel", 1694: "travel", 1933: "travel", 2027: "travel", 2033: "travel", 1909: "dine", 2045: "shop"}
PREFIX = {"flat": "خصم", "upto": "خصم حتى"}

body = (HERE / f"amex-{DATE}.listing.txt").read_text(encoding="utf8").rstrip("\n")
assert hashlib.sha256(body.encode()).hexdigest() == LISTING_SHA, "the listing is not the one read from the site's page"

rows = []
for line in body.split("\n"):
    n, name, ends, code, wallet, pct, shape, kind, keep = line.split("|")
    n = int(n)
    if keep != "1":
        continue
    assert re.fullmatch(r"\d{4}-\d{2}-\d{2}", ends) and ends > DATE, line
    if n in WORDS:
        title, p = WORDS[n]
    else:
        assert pct and shape in PREFIX, line
        title, p = f"{PREFIX[shape]} {pct}%", float(pct)
    kind = KIND.get(n) or kind
    assert kind in {"travel", "dine", "shop", "health", "fun", "life"}, line
    shop = NAME.get(n) or re.sub(r"\s+", " ", name.replace("ـ", "")).strip().rstrip(".")
    rows.append({
        "id": f"amex:{n}", "bankSlug": "amex", "merchantAr": shop, "titleAr": title, "pct": p, "category": kind, "countryAr": None,
        "endsAt": ends, "url": LISTING, "cardsAr": "بطاقات أمريكان إكسبريس السعودية", "network": None,
        "codeAr": None, "needsCode": code == "1", "cardOnly": wallet == "1",
    })
assert len(rows) == 99 and len({r["id"] for r in rows}) == 99

SOURCE = {"bankSlug": "amex", "titleAr": "صفحة عروض أمريكان إكسبريس السعودية", "url": LISTING, "checkedAt": DATE, "listed": 101, "published": len(rows)}
ROWS = rows
NOTE = "أمريكان إكسبريس السعودية: its offers list, where each offer's terms open on the same page. 101 listed, 99 published; see build-amex.py."
print("amex offers:", len(rows), "| with a code:", sum(r["needsCode"] for r in rows), "| not with phone wallets:", sum(r["cardOnly"] for r in rows))

if __name__ == "__main__":
    print("this bank alone is not written to the site: run scripts/offers/build.py")
