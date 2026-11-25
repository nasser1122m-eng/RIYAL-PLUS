# The two send-back sheets from a run of ord.cjs: python3 sheets.py <shots dir>
import sys
from PIL import Image, ImageDraw, ImageFont
D = sys.argv[1]
PW, PH = 540, 1169          # one panel: a 390 x 844 screen, a little larger than life
GAP, TOP, PAD = 28, 54, 28
BG, INK = (232, 236, 226), (10, 42, 32)
font = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 22)
def sheet(out, rows):
    cols = max(len(r) for r in rows)
    W = PAD * 2 + cols * PW + (cols - 1) * GAP
    Hh = PAD + len(rows) * (TOP + PH) + (len(rows) - 1) * GAP + PAD
    im = Image.new('RGB', (W, Hh), BG); d = ImageDraw.Draw(im)
    for ri, row in enumerate(rows):
        y = PAD + ri * (TOP + PH + GAP)
        for ci, (label, f) in enumerate(row):
            x = PAD + ci * (PW + GAP)
            d.text((x, y + 12), label, fill=INK, font=font)
            shot = Image.open(f'{D}/{f}').convert('RGB').resize((PW, PH), Image.LANCZOS)
            im.paste(shot, (x, y + TOP))
            d.rectangle([x - 1, y + TOP - 1, x + PW, y + TOP + PH], outline=(160, 170, 158))
    im.save(f'{D}/{out}', optimize=True)
    print(out, im.size)
sheet('nasser-site-order.png', [
    [('1  Home', 'home.png'), ('2  First question (1 of 4)', 'question-1.png'), ('3  Hasadi, with a card', 'harvest.png'), ('4  Hasadi, with no card', 'harvest-no-card.png')],
    [('5  Step 1 of 3 = My wallet', 'step-1-wallet.png'), ('6  My wallet, lower part', 'wallet-lower.png'), ('7  Step 3 of 3: cut your bills', 'step-3.png'), ('8  Browse', 'browse.png')],
])
sheet('nasser-demo-order.png', [
    [('D1  Demo start', 'demo-start.png'), ('D2  Demo Hasadi', 'demo-harvest.png'), ('D3  Demo step 1 of 4', 'demo-step-1.png')],
    [('D4  Demo My wallet (tab)', 'demo-wallet.png'), ('D5  Demo offers', 'demo-offers.png'), ('D6  End of the walk: the guard', 'demo-guard.png')],
])
