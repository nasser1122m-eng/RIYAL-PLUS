"""
Al Rajhi Bank card offers: SOURCE and ROWS, which build.py writes into
artifacts/api-server/src/data/official-offers.ts.

Source: https://www.alrajhibank.com.sa/Personal/Offers/CardsOffers, read on 14 Nov 2026 in a real browser.
The page has twelve tiles; pressing one lists its offers, some over several pages. 137 offers were listed under
ten of them («تحويل» and «عروض التمويل» are not card offers and were not opened). The site hides ended offers.
  - «مكافأة» (67): points earned in the bank's loyalty programme, several by phone number, not offers on a card
  - «أخرى» (14): prize draws, instalments, campaigns for «حاملو البطاقات المؤهلون»; four shop offers among them
The 60 shop offers' own pages were read one at a time with a pause; each one's «صالح حتى» equals the listing
(60 of 60).

alrajhi-2026-11-14.listing.txt holds those 60, one per line, written by a script in the page:
  number|path|shop as the bank writes it|last day|names a code (1/0)|says it does not apply with phone wallets
  (1/0)|first percentage in the sentence|flat or upto|1 when it is published
Its SHA-256 was computed in the page and equals the file's without its last newline (d2790e2f…).

Published: 44. 37 of them say «يطبق العرض على جميع بطاقات مصرف الراجحي»; the other 7 name credit and prepaid
cards, or every Visa card (متحف المستقبل), or every card in other words.
Left out of the 60, and why:
  - هنقرستيشن: the Cashback Plus Signature card only
  - دراي بار, كيراستاس, ذا سبا: Platinum, Signature and Infinite only
  - GigSky, the Eiffel tour, the Louvre: Infinite only; فوكس سينما and موفي سينما: Infinite and Signature
  - دارينت: by customer segment; برينتمبس: an entry experience for «المؤهلة» cards, not a discount
  - four that go with applying for a mortgage, an insurance policy or a new card
  - «RED BULL MOBILE عرض»: its page names no card

The words of each offer are built from the bank's sentence. No discount code is copied.
Run: python3 scripts/offers/build.py
"""
import hashlib, re, pathlib

HERE = pathlib.Path(__file__).parent
DATE = "2026-11-14"
LISTING = "https://www.alrajhibank.com.sa/Personal/Offers/CardsOffers"
BASE = LISTING + "/"
LISTING_SHA = "d2790e2fc390a81a1c40d91d1f67a655579dc2aba58a88b3731c15303d83d33b"
LISTED = 137

KIND = {
    "Back-To-School": "life", "Summer-offers": "travel", "Food-and-Beverage": "dine", "Health-and-Wellness": "health",
    "Fashion-and-Cosmetics": "shop", "Furniture-and-Home-Appliances": "shop", "Travel-and-Entertainment": "travel", "Car-Services": "life",
}
# Under «السفر والترفيه» the bank mixes hotels with parks and games; and what sits under «أخرى».
KIND_OF = {85: "fun", 100: "fun", 106: "fun", 107: "fun", 108: "fun", 109: "fun", 110: "fun", 111: "fun", 112: "fun", 113: "fun", 115: "fun",
           126: "shop", 132: "life", 133: "life", 136: "shop"}
# number → (words, percentage) where the sentence is not a plain percentage.
WORDS = {
    100: ("خصم 10% على التذاكر", 10.0),
    101: ("خصم حتى 15% على الفنادق و8% على الطيران", 15.0),
    112: ("الألعاب الجماعية بـ59 ريال كل أربعاء", None),
    136: ("خصم 100 ريال عند شراء 400 ريال", None),
}
NAME = {80: "Artistry", 85: "أكواريبيا و Six Flags مدينة القدية", 89: "Grab Transport", 93: "انتركونتيننتال الأحساء",
        101: "MakeMyTrip", 104: "OneVasco", 107: "My Town", 136: "AliExpress"}
PREFIX = {"flat": "خصم", "upto": "خصم حتى"}
# The cards the page names, where it does not say «جميع بطاقات مصرف الراجحي».
CREDIT_AND_PREPAID = {89, 92, 104, 136}
VISA_ONLY = {100}
COUNTRY = {89: "تايلاند", 100: "الإمارات"}  # Grab: «في تايلند»; the museum's page sells on museumofthefuture.ae

body = (HERE / f"alrajhi-{DATE}.listing.txt").read_text(encoding="utf8").rstrip("\n")
assert hashlib.sha256(body.encode()).hexdigest() == LISTING_SHA, "the listing is not the one read from the bank's page"

rows = []
for line in body.split("\n"):
    n, path, name, ends, code, wallet, pct, shape, keep = line.split("|")
    n = int(n)
    if keep != "1":
        continue
    assert re.fullmatch(r"\d{4}-\d{2}-\d{2}", ends) and ends > DATE, line
    if n in WORDS:
        title, p = WORDS[n]
    else:
        assert pct and shape in PREFIX, line
        title, p = f"{PREFIX[shape]} {pct}%", float(pct)
    network = "visa" if n in VISA_ONLY else None
    cards = "بطاقات الراجحي فيزا" if n in VISA_ONLY else "بطاقات الراجحي الائتمانية ومسبقة الدفع" if n in CREDIT_AND_PREPAID else "كل بطاقات مصرف الراجحي"
    rows.append({
        "id": f"alrajhi:{path}", "bankSlug": "alrajhi", "merchantAr": NAME.get(n, name), "titleAr": title, "pct": p,
        "category": KIND_OF.get(n) or KIND[path.split("/")[0]], "countryAr": COUNTRY.get(n), "endsAt": ends, "url": BASE + path,
        "cardsAr": cards, "network": network, "codeAr": None, "needsCode": code == "1", "cardOnly": wallet == "1",
    })
assert len(rows) == 44 and len({r["id"] for r in rows}) == 44

SOURCE = {"bankSlug": "alrajhi", "titleAr": "صفحة عروض بطاقات مصرف الراجحي", "url": LISTING, "checkedAt": DATE, "listed": LISTED, "published": len(rows)}
ROWS = rows
NOTE = "مصرف الراجحي: its offers page and each shop offer's own page. 137 listed, 67 of them loyalty points, 44 published; see build-alrajhi.py."
print("alrajhi offers:", len(rows), "| with a code:", sum(r["needsCode"] for r in rows), "| not with phone wallets:", sum(r["cardOnly"] for r in rows))

if __name__ == "__main__":
    print("this bank alone is not written to the site: run scripts/offers/build.py")
