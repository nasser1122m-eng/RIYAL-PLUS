"""
STC Bank card offers: SOURCE and ROWS, which build.py writes into
artifacts/api-server/src/data/official-offers.ts.

Source: https://www.stcbank.com.sa/web/guest/offers, read on 14 Nov 2026 in a real browser. 50 offers on one
page, each with a page of its own under /web/guest/w/<name>. One had ended; one page could not be opened
(«محمصة عبلة», an address in Arabic letters). The other 48 were read one at a time with a pause.

THE LAST DAY. The listing prints a day, a month and a year. The offer's own page prints the day and the month
with no year, and sometimes a full period in its terms. Where the terms give a full date it was 2026 on nine
pages while the listing said 2027, so the listing's year is not trusted. The rule here:
  - the terms' full last day when the page has one;
  - otherwise the earlier of the listing's date and the next time that day and month come after 14 Nov 2026.
So most offers the listing shows until 31 Dec 2027 are held here until 31 Dec 2026.

stcbank-2026-11-14.listing.txt holds the 48, one per line, written by a script in the page:
  number|page|the listing's date|day and month on the offer's page|the terms' last full date, when there is
  one|the page script's first guess of the last day (not used)|names a code (1/0)|says it does not apply with
  phone wallets (1/0)|first percentage|flat or upto|cards under «صالح باستخدام»: C = credit cards among them,
  P = prepaid Visa only, I = the Infinite credit card only
Its SHA-256 was computed in the page and equals the file's without its last newline (2e1dbb49…).

Published: 41. Left out of the 48, and why:
  - سويتر and المطار: prepaid Visa cards only; «0% على العمليات الدولية»: a feature of the prepaid cards
  - متحف اللوفر: the Infinite credit card only
  - Galeries Lafayette, Printemps and عبدالله العثيم للترفيه: their sentence gives no discount to state

Shop names and the kind of each are written here from the bank's own sentence. No discount code is copied.
Run: python3 scripts/offers/build.py
"""
import hashlib, re, pathlib

HERE = pathlib.Path(__file__).parent
DATE = "2026-11-14"
LISTING = "https://www.stcbank.com.sa/web/guest/offers"
BASE = "https://www.stcbank.com.sa/web/guest/w/"
LISTING_SHA = "2e1dbb49efa48e7630735970dc0ad25fdf1814225670dc83dbfa031f3f0f7f9f"
MONTH = {"يناير": 1, "فبراير": 2, "مارس": 3, "أبريل": 4, "مايو": 5, "يونيو": 6, "يوليو": 7, "أغسطس": 8, "سبتمبر": 9, "أكتوبر": 10, "نوفمبر": 11, "ديسمبر": 12}

# number → (shop, kind, country when the bank's page names one)
SHOP = {
    0: ("نادي أوكسجين", "health", None), 1: ("فارفتش", "shop", "دولي"), 2: ("درايف 7", "life", None), 3: ("القاضي للرحلات", "travel", None),
    4: ("سيّار", "shop", None), 7: ("عالم الخزائن", "shop", None), 8: ("الخزائن المبتكرة", "shop", None), 9: ("الصقر للخيام", "shop", None),
    10: ("أجار", "life", None), 11: ("قراس للعطور", "shop", None), 12: ("حدائق السلطان", "shop", None), 13: ("الرماية", "shop", None),
    14: ("مكعب", "shop", None), 15: ("الصنات للحقائب", "shop", None), 16: ("لوليفو", "dine", None), 17: ("لدينة", "shop", None),
    18: ("سلالات القهوة", "dine", None), 19: ("نظارات السلمان", "shop", None), 20: ("السنيدي", "shop", None), 21: ("الشياكة", "shop", None),
    22: ("العقيلات", "shop", None), 23: ("نايس ون", "shop", None), 24: ("حصيل", "shop", None), 25: ("الحطب الذهبي", "shop", None),
    26: ("تلقاني لتأجير السيارات", "life", None), 27: ("شفل", "dine", None), 28: ("بلاك نايت", "shop", None), 29: ("منصة معلمي", "life", None),
    31: ("السلمان للعود", "shop", None), 32: ("شاي الأولين", "shop", None), 33: ("دايركت", "life", None), 35: ("أوشن سبا", "health", None),
    36: ("غرينتاهب", "fun", None), 38: ("La Vallée Village", "shop", "فرنسا"), 40: ("The Bicester Collection", "shop", "بريطانيا"),
    42: ("Legoland", "fun", "بريطانيا"), 44: ("صيدلية زهرة الروضة", "health", None), 46: ("الشايع للساعات", "shop", None),
    47: ("عيادات الكسائي", "health", None), 48: ("أروماتك", "shop", None), 49: ("يلو", "life", None),
}
LEFT_OUT = {5: "prepaid Visa only", 43: "prepaid Visa only", 34: "a feature of the prepaid cards", 41: "Infinite only",
            37: "no discount stated", 39: "no discount stated", 45: "no discount stated"}
WORDS = {1: ("خصم حتى 500 ريال", None)}
PREFIX = {"flat": "خصم", "upto": "خصم حتى"}
VISA_WORDED = {1, 38, 40, 42}  # the sentence says Visa cards; every STC Bank card on this site is a Visa
# Release A3 (19 Nov 2026, Data Analyst E2 in claude/riyal-plus-data-check-1-2026-11-18.md): the bank's page for قراس
# asks for a code when buying online and in its app; the reading of 14 Nov marked it as needing none. Corrected here by
# name, from the Data Analyst's check of that page on 18 Nov. The code itself is still not copied: the visitor gets it
# from the bank's page, like every other offer that needs one.
CODE_ON_PAGE = {"grass-offer"}


def next_time(head: str) -> str:
    day, month = head.split()
    md = f"{MONTH[month]:02d}-{int(day):02d}"
    return f"2026-{md}" if f"2026-{md}" >= DATE else f"2027-{md}"


body = (HERE / f"stcbank-{DATE}.listing.txt").read_text(encoding="utf8").rstrip("\n")
assert hashlib.sha256(body.encode()).hexdigest() == LISTING_SHA, "the listing is not the one read from the bank's page"

rows = []
for line in body.split("\n"):
    n, page, list_end, head, terms_end, _guess, code, wallet, pct, shape, cards = line.split("|")
    n = int(n)
    if n in LEFT_OUT:
        continue
    assert cards == "C" and n in SHOP, line
    ends = terms_end or min(list_end, next_time(head))
    assert re.fullmatch(r"\d{4}-\d{2}-\d{2}", ends) and DATE < ends <= list_end, line
    if n in WORDS:
        title, p = WORDS[n]
    else:
        title, p = f"{PREFIX[shape]} {pct}%", float(pct)
    shop, kind, country = SHOP[n]
    rows.append({
        "id": f"stcbank:{page}", "bankSlug": "stcbank", "merchantAr": shop, "titleAr": title, "pct": p, "category": kind, "countryAr": country,
        "endsAt": ends, "url": BASE + page, "cardsAr": "بطاقات STC Bank فيزا" if n in VISA_WORDED else "بطاقات STC Bank الائتمانية",
        "network": "visa" if n in VISA_WORDED else None, "codeAr": None, "needsCode": code == "1" or page in CODE_ON_PAGE, "cardOnly": wallet == "1",
    })
assert len(rows) == 41 and len({r["id"] for r in rows}) == 41

SOURCE = {"bankSlug": "stcbank", "titleAr": "صفحة عروض بطاقات STC Bank", "url": LISTING, "checkedAt": DATE, "listed": 50, "published": len(rows)}
ROWS = rows
NOTE = "STC Bank: its offers page and each offer's own page. 50 listed, 41 published; the listing's year is not trusted, see build-stcbank.py."
print("stcbank offers:", len(rows), "| ending in 2026:", sum(1 for r in rows if r["endsAt"] < "2027"), "| with a code:", sum(r["needsCode"] for r in rows))

if __name__ == "__main__":
    print("this bank alone is not written to the site: run scripts/offers/build.py")
