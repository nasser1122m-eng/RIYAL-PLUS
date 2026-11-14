"""
Riyad Bank's card offers into src/data/official-offers.ts.

Source: https://www.riyadbank.com/ar/personal-banking/credit-cards/offers, read on 14 Nov 2026 in a real browser.
The listing shows each offer twice (under «الجميع» and under its kind): 114 cards, 57 distinct offers.
riyad-2026-11-14.listing.txt holds the 44 that passed the first reading, one per line:
  slug|merchant|title|pct|category|endsAt|names a code (1/0)|not valid with phone wallets (1/0)
Its SHA-256 was computed on the bank's page and equals the file's without its last newline (461acf06…).

What was left out of the 57, and why:
  - 6 whose listing date was missing or already past
  - 1 whose own page shows another end date than the listing (ebreez-jewelry)
  - 6 that their own page limits to named cards (World Elite and World Mastercard, premium mada):
    this site matches offers by bank and network, not by tier, so they would show on cards they do not cover
A second reading the same day (each offer's own page, whole text) changed five things, kept below as named
corrections so the listing file stays the snapshot whose hash was checked:
  - 2 more left out: free valet parking and free airport transfer. Their pages carry a table of the cards that
    qualify and how many times a month; a Riyad Bank credit card outside the table gets nothing. 44 - 2 = 42.
  - Keemart: its terms say the discount is not applied with Apple Pay, Samsung Pay or Google Pay, and that it
    is 30 riyals off 100 on Mondays.
  - 3 kinds corrected. The kinds come from the bank's own tabs; «الحملات» is not a kind of spending.
An offer is in only when its own page («صالح حتى / ساري حتى DD/MM/YYYY») confirms the listing's date, and its page
says it is paid with Riyad Bank cards in general or names credit cards. Nothing is copied from the terms and no
discount code is copied.

Run from this folder: python3 build-riyad.py
"""
import json, re, pathlib

HERE = pathlib.Path(__file__).parent
OUT = HERE.parent.parent / "src" / "data" / "official-offers.ts"
LISTING = "https://www.riyadbank.com/ar/personal-banking/credit-cards/offers"

def title(raw: str) -> str:
    t = raw.replace("٪", "%").strip()
    t = re.sub(r"%\s*(\d+(?:\.\d+)?)", r"\1%", t)          # «%20» → «20%»
    t = re.sub(r"^(?:الخصم\s+)+", "", t)                     # the page's own label repeated in front
    if re.match(r"^\d", t):
        t = "خصم " + t
    t = re.sub(r"^(?:خصم\s+){2,}", "خصم ", t)
    return re.sub(r"\s+", " ", t).strip()

def pct(raw: str, t: str):
    # The rule every bank's offers are held to (test/advisorOffers.test.ts): the first percentage in the words.
    # «اقساط 0%» is instalments without interest, not a discount: nothing is stored for it.
    m = re.search(r"(\d+(?:\.\d+)?)%", t)
    n = float(m.group(1)) if m else None
    return n if n else None

# Left out after the second reading: the page limits them to a table of named cards.
LEFT_OUT = {"free-valet-parking", "start-your-trip-with-ease"}
# The bank lists these under «الحملات» or under no kind; the kind here is what the bank's page calls the shop.
KIND = {"almatar": "travel", "message-of-change-training-center": "life", "abdullah-alarbash-jewelry": "shop"}
# The page's terms, where they say more than the listing's card.
TITLE = {"keemart-campaign": "خصم حتى 30% كل يوم اثنين", "area25": "استرداد نقدي 10% في محفظتك لدى المتجر"}
NOT_WITH_PHONE_WALLETS = {"keemart-campaign"}

rows = []
for line in (HERE / "riyad-2026-11-14.listing.txt").read_text(encoding="utf-8").splitlines():
    slug, merchant, raw_title, raw_pct, cat, ends, code, wallet = line.split("|")
    if slug in LEFT_OUT:
        continue
    cat = KIND.get(slug, cat)
    if slug in NOT_WITH_PHONE_WALLETS:
        wallet = "1"
    assert cat in {"travel", "dine", "shop", "health", "fun", "life"}, cat
    assert re.fullmatch(r"\d{4}-\d{2}-\d{2}", ends), ends
    t = TITLE.get(slug) or title(raw_title)
    rows.append({
        "id": f"riyad:{slug}", "bankSlug": "riyad", "merchantAr": merchant.replace("ـ", "").strip(), "titleAr": t, "pct": pct(raw_pct, t),
        "category": cat, "countryAr": "السعودية", "endsAt": ends, "url": f"https://www.riyadbank.com/ar/{slug}",
        "cardsAr": "بطاقات بنك الرياض الائتمانية", "network": None, "codeAr": None, "needsCode": code == "1", "cardOnly": wallet == "1",
    })
assert len(rows) == 42 and len({r["id"] for r in rows}) == 42

src = OUT.read_text(encoding="utf-8")
# the source entry
src = re.sub(r'\n  \{ bankSlug: "riyad",[^\n]*\n', "\n", src)
entry = f'  {{ bankSlug: "riyad", titleAr: "صفحة عروض بطاقات بنك الرياض", url: "{LISTING}", checkedAt: "2026-11-14", listed: 57, published: {len(rows)} }},\n'
head, tail = src.split("] as const;", 1)
src = head + entry + "] as const;" + tail
# the offers: drop any earlier Riyad lines, then add these before the closing bracket
lines = [l for l in src.split("\n") if '"bankSlug": "riyad"' not in l]
end = max(i for i, l in enumerate(lines) if l.strip() == "];")
last = end - 1
if not lines[last].rstrip().endswith(","):
    lines[last] = lines[last].rstrip() + ","
new = ["  " + json.dumps(r, ensure_ascii=False) + "," for r in rows]
lines[end:end] = new
OUT.write_text("\n".join(lines), encoding="utf-8")
print("riyad offers written:", len(rows), "| with a code:", sum(r["needsCode"] for r in rows), "| not with phone wallets:", sum(r["cardOnly"] for r in rows))
