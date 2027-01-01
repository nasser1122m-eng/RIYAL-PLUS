#!/usr/bin/env python3
# ريال+: light copies of the cards' pictures (1 Jan 2027).
#
# The 148 cards the list had before the merge of 31 Dec 2026 kept their pictures as PNG files of 1012 x 638:
# 47.0 MB together, 310 KB each on average and up to 1.3 MB, drawn on the page 76 px high. The 57 cards added
# by the merge came as WebP of at most 640 px on a side (scripts/cards-merge/pictures.py): 1.1 MB together.
# This makes the same kind of copy of each old picture: the whole picture, nothing trimmed, at most 640 px on
# a side, WebP at the same settings, its see-through corners kept. The copy goes to public/assets/cards/light/
# under the card's own file name, and the list (src/app/data/cards.json) is pointed at it.
#
# Nothing is deleted or written over: the PNG files stay in public/assets/cards/official/ as the originals,
# and the server's own list of November (the site's second source when its file fails) still points at them.
#
#   python3 scripts/cards-pictures/lighten.py            make the copies that are missing and point the list at them
#   python3 scripts/cards-pictures/lighten.py --check    change nothing; say what would be done
#   python3 scripts/cards-pictures/lighten.py --again    make every copy again (after a picture was replaced)
import json
import os
import re
import sys

from PIL import Image

ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "artifacts", "qaren"))
LIST = os.path.join(ROOT, "src", "app", "data", "cards.json")
PUBLIC = os.path.join(ROOT, "public")
FROM = "/assets/cards/official/"
TO = "/assets/cards/light/"
SIDE = 640
QUALITY = 88


def main():
    check = "--check" in sys.argv
    again = "--again" in sys.argv
    text = open(LIST, encoding="utf8").read()
    cards = json.loads(text)["cards"]
    os.makedirs(os.path.join(PUBLIC, TO.strip("/")), exist_ok=True)
    made = kept = 0
    before = after = 0
    rows = []
    for card in cards:
        url = card.get("imageUrl") or ""
        path = url.split("?")[0]
        if path.startswith(TO):
            # Already pointed at its light copy: the copy must be there, and is made again only when asked.
            stem = os.path.splitext(os.path.basename(path))[0]
            source = os.path.join(PUBLIC, FROM.strip("/"), stem + ".png")
        elif path.startswith(FROM) and path.endswith(".png"):
            stem = os.path.splitext(os.path.basename(path))[0]
            source = os.path.join(PUBLIC, path.strip("/"))
        else:
            continue
        if not os.path.exists(source):
            sys.exit(f"{card['slug']}: the original is missing: {source}")
        target = os.path.join(PUBLIC, TO.strip("/"), stem + ".webp")
        if again or not os.path.exists(target):
            if not check:
                picture = Image.open(source).convert("RGBA")
                picture.thumbnail((SIDE, SIDE), Image.LANCZOS)
                picture.save(target, "WEBP", quality=QUALITY, method=6)
            made += 1
        else:
            kept += 1
        if os.path.exists(target):
            size = os.path.getsize(target)
            new = f"{TO}{stem}.webp?v={size}"
            before += os.path.getsize(source)
            after += size
            rows.append((card["slug"], os.path.getsize(source), size))
            if new != url:
                old = json.dumps(url, ensure_ascii=False)
                if text.count(f'"imageUrl":{old}') != 1:
                    sys.exit(f"{card['slug']}: its picture's address is not written exactly once in the list")
                text = text.replace(f'"imageUrl":{old}', f'"imageUrl":{json.dumps(new, ensure_ascii=False)}')
    if not check:
        json.loads(text)
        open(LIST, "w", encoding="utf8").write(text)
    word = "would make" if check else "made"
    print(f"{word} {made}, kept {kept} | originals {before / 1e6:.1f} MB -> light copies {after / 1e6:.2f} MB")
    if rows:
        rows.sort(key=lambda row: -row[2])
        print("heaviest light copies:", ", ".join(f"{slug} {size // 1024} KB" for slug, _, size in rows[:5]))
    if re.search(r'"imageUrl":"/assets/cards/official/[^"]*\.png', text) and not check:
        sys.exit("a card in the list still points at a PNG")


if __name__ == "__main__":
    main()
