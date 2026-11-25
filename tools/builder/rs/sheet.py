# Contact sheet: python3 sheet.py <dir> <out.png> <height> name1 name2 ...
import sys
from PIL import Image
d, out, H = sys.argv[1], sys.argv[2], int(sys.argv[3])
ims = []
for n in sys.argv[4:]:
    im = Image.open(f'{d}/{n}.png').convert('RGB'); w = round(im.width * H / im.height); ims.append(im.resize((w, H), Image.LANCZOS))
W = sum(i.width for i in ims) + 12 * (len(ims) - 1)
sheet = Image.new('RGB', (W, H), (120, 120, 120)); x = 0
for i in ims: sheet.paste(i, (x, 0)); x += i.width + 12
sheet.save(out)
print(out, sheet.size)
