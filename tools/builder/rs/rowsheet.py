# One row of pictures side by side: python3 rowsheet.py <out.png> <cell width> <file> [<file> ...]
import sys
from PIL import Image
out, cw = sys.argv[1], int(sys.argv[2]); files = sys.argv[3:]
ims = [Image.open(f).convert('RGB') for f in files]
ims = [im.resize((cw, round(im.height * cw / im.width)), Image.LANCZOS) for im in ims]
gap = 16; H = max(i.height for i in ims); W = len(ims) * cw + (len(ims) + 1) * gap
sheet = Image.new('RGB', (W, H + 2 * gap), (205, 210, 207))
for k, im in enumerate(ims): sheet.paste(im, (gap + k * (cw + gap), gap))
sheet.save(out, optimize=True); print(out, sheet.size)
