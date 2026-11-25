# The two pictures sent to Nasser for «بدائل أرخص»: python3 altsheet.py <shots dir> <out dir>
import sys
from PIL import Image, ImageDraw, ImageFont
D, OUT = sys.argv[1], sys.argv[2]
PW, PH = 540, 1169
GAP, TOP, PAD = 28, 54, 28
BG, INK = (232, 236, 226), (10, 42, 32)
font = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 30)
def sheet(out, row):
    W = PAD * 2 + len(row) * PW + (len(row) - 1) * GAP
    H = PAD + TOP + PH + PAD
    im = Image.new('RGB', (W, H), BG); d = ImageDraw.Draw(im)
    for ci, (label, f) in enumerate(row):
        x = PAD + ci * (PW + GAP)
        d.text((x, PAD + 6), label, fill=INK, font=font)
        shot = Image.open(f'{D}/{f}').convert('RGB').resize((PW, PH), Image.LANCZOS)
        im.paste(shot, (x, PAD + TOP))
        d.rectangle([x - 1, PAD + TOP - 1, x + PW, PAD + TOP + PH], outline=(160, 170, 158))
    im.save(f'{OUT}/{out}', optimize=True); print(out, im.size)
sheet('riyal-plus-cheaper-options-phone.png', [('1', '2-help.png'), ('2', '3-help-rows.png'), ('3', '4-gym.png'), ('4', '5-gym-rows.png'), ('5', '6-gym-cards.png')])
a = Image.open(f'{D}/wide-gym.png').convert('RGB'); b = Image.open(f'{D}/wide-gym-2.png').convert('RGB')
W = max(a.width, b.width); im = Image.new('RGB', (W, a.height + b.height + 24), BG); im.paste(a, (0, 0)); im.paste(b, (0, a.height + 24))
im = im.resize((W * 2 // 3, im.height * 2 // 3), Image.LANCZOS); im.save(f'{OUT}/riyal-plus-cheaper-options-computer.png', optimize=True); print('computer', im.size)
