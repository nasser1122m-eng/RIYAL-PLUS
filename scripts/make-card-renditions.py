#!/usr/bin/env python3
"""Smaller copies of the official card pictures, for places that draw a card large on the first screen.

The originals (artifacts/qaren/public/assets/cards/official/*.png|jpg, about 1012 px wide and 290 KB each) stay as
they are and stay the source. This writes a WebP copy 860 px wide beside them, in w860/, named after the whole
file (card.png gives w860/card.png.webp), since two pictures can share a name and differ in their ending. A page
asks for the copy first and falls back to the original when there is none, so a picture added later works without
running this; run it again to give the new picture its copy.

    python3 scripts/make-card-renditions.py
"""
import os
from PIL import Image

SRC = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "artifacts", "qaren", "public", "assets", "cards", "official")
OUT = os.path.join(SRC, "w860")
WIDTH, QUALITY = 860, 82

def main() -> None:
    os.makedirs(OUT, exist_ok=True)
    made = kept = 0
    before = after = 0
    for name in sorted(os.listdir(SRC)):
        stem, ext = os.path.splitext(name)
        if ext.lower() not in (".png", ".jpg", ".jpeg"):
            continue
        src = os.path.join(SRC, name)
        dst = os.path.join(OUT, name + ".webp")
        before += os.path.getsize(src)
        if os.path.exists(dst) and os.path.getmtime(dst) >= os.path.getmtime(src):
            kept += 1
            after += os.path.getsize(dst)
            continue
        im = Image.open(src)
        im = im.convert("RGBA" if im.mode in ("RGBA", "LA", "P") else "RGB")
        if im.width > WIDTH:
            im = im.resize((WIDTH, round(im.height * WIDTH / im.width)), Image.LANCZOS)
        im.save(dst, "WEBP", quality=QUALITY, method=6)
        made += 1
        after += os.path.getsize(dst)
    print(f"{made} made, {kept} kept; originals {before // 1024} KB, copies {after // 1024} KB")

if __name__ == "__main__":
    main()
