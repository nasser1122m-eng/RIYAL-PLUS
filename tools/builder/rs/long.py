# Split a full-page screenshot into side-by-side columns: python3 long.py <in.png> <out.png> <cols> [colHeightPx-out]
import sys
from PIL import Image
im = Image.open(sys.argv[1]).convert('RGB'); cols = int(sys.argv[3]); H = int(sys.argv[4]) if len(sys.argv) > 4 else 1100
ch = -(-im.height // cols); scale = H / ch; w = round(im.width * scale)
sheet = Image.new('RGB', (cols * w + 10 * (cols - 1), H), (120, 120, 120))
for i in range(cols):
    part = im.crop((0, i * ch, im.width, min(im.height, (i + 1) * ch))); part = part.resize((w, round(part.height * scale)), Image.LANCZOS); sheet.paste(part, (i * (w + 10), 0))
sheet.save(sys.argv[2]); print(sys.argv[2], sheet.size, 'scale', round(scale, 2))
