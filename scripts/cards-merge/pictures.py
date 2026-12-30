# Prepares the pictures of the cards that had none: the bank's own card image from the new reading, trimmed of its
# empty border, at most 640 px on a side, as WebP. The source files are untrusted downloads: only opened as images.
import json, os, subprocess, sys
from PIL import Image
src_root, alt_root, out_dir, out_json = sys.argv[1:5]
picks = {p["slug"]: p for p in json.load(open("picks.json", encoding="utf8"))}
# Looked at one by one on the contact sheets (31 Dec 2026).
NO_PICTURE = {
    "alrajhi-swar-pro-wearable": "a photo of a person, not the product",
    "anb-almatar-infinite": "a decorative shape, not the card",
    "gib-meem-go": "a photo of a person holding a card",
    "sifi-corporate-business": "a photo of a hand and a screen",
    "stcbank-business-debit": "a banner",
    "urpay-platinum-card": "the company's logo, not a card",
    "bsf-corporate-platinum": "the bank's own thumbnail cuts the card",
    "bsf-corporate-platinum-low-limit": "the bank's own thumbnail cuts the card",
    "bsf-disc-mastercard-gold": "the bank's own thumbnail cuts the card",
    "bsf-disc-visa-classic": "the bank's own thumbnail cuts the card",
    "bsf-disc-visa-gold": "the bank's own thumbnail cuts the card",
    "bsf-payday-prepaid": "the bank's own thumbnail cuts the card",
    # Looked at again on 31 Dec 2026: the bank's advert (a phone showing the Apple Pay logo, four card designs
    # around it), not one card's face. The site carries no Apple Pay logo.
    "riyad-level-up-virtual": "the bank's advert: a phone with the Apple Pay logo and four card designs, not the card",
}
OTHER_FILE = {  # the file flagged as primary was not the card face; this candidate is
    "bsf-disc-titanium-mastercard": "bsf/bsf-disc-titanium-mastercard-2.png",
    "d360-pink-card": "d360/d360-pink-card-2.png",
}
os.makedirs(out_dir, exist_ok=True)
done, skipped = {}, {}
for slug, pick in sorted(picks.items()):
    if slug in NO_PICTURE:
        skipped[slug] = NO_PICTURE[slug]; continue
    path = os.path.join(alt_root, OTHER_FILE[slug]) if slug in OTHER_FILE else os.path.join(src_root, pick["file"].replace("images/", "", 1))
    if path.lower().endswith(".svg"):
        png = os.path.join(out_dir, "_" + slug + ".png")
        subprocess.run(["convert", "-background", "none", "-density", "300", path, png], check=True, timeout=30)
        im = Image.open(png).convert("RGBA"); os.remove(png)
    else:
        im = Image.open(path).convert("RGBA")
    box = im.getchannel("A").point(lambda v: 255 if v > 8 else 0).getbbox()
    if box and (box[2] - box[0]) * (box[3] - box[1]) < im.width * im.height * 0.97:
        im = im.crop(box)
    before = im.size
    im.thumbnail((640, 640), Image.LANCZOS)
    name = slug + ".webp"
    im.save(os.path.join(out_dir, name), "WEBP", quality=88, method=6)
    size = os.path.getsize(os.path.join(out_dir, name))
    done[slug] = {"url": f"/assets/cards/official/{name}?v={size}", "bytes": size, "w": im.width, "h": im.height, "from": os.path.basename(path), "source": pick.get("src"), "cut": before != im.size}
json.dump({"pictures": done, "skipped": skipped}, open(out_json, "w", encoding="utf8"), ensure_ascii=False, indent=1)
print("pictures written:", len(done), "| left without one:", len(skipped), "| total bytes:", sum(d["bytes"] for d in done.values()), "| biggest:", max(done.items(), key=lambda kv: kv[1]["bytes"])[0], max(d["bytes"] for d in done.values()))
