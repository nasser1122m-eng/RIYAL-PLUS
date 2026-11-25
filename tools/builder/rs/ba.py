# Before/after page for the redesign: python3 ba.py <afterDir> <out.html>
import sys, base64, io
from PIL import Image
B, A, OUT = '/home/claude/w/shots/rs-before', '/home/claude/w/shots/' + sys.argv[1], sys.argv[2]
def uri(path, w):
    im = Image.open(path).convert('RGB'); im = im.resize((w, round(im.height * w / im.width)), Image.LANCZOS)
    buf = io.BytesIO(); im.save(buf, 'JPEG', quality=76, optimize=True, progressive=True)
    return 'data:image/jpeg;base64,' + base64.b64encode(buf.getvalue()).decode(), im.size
PHONE = [('home', 'Home'), ('wallet-q2', 'Wallet: a question'), ('wallet-result', 'Wallet: the result'), ('offers', 'Offers'), ('shops', 'Stores'), ('shop', 'One store'), ('cards', 'Cards'), ('banks', 'Banks')]
DESK = [('home', 'Home'), ('wallet-result', 'Wallet: the result'), ('offers', 'Offers'), ('shops', 'Stores')]
rows = []
for key, label in PHONE:
    b, bs = uri(f'{B}/{key}-m.png', 520); a, as_ = uri(f'{A}/{key}-m.png', 520)
    rows.append(f'<section class="pair"><h2>{label}</h2><div class="two"><figure><img src="{b}" width="{bs[0]}" height="{bs[1]}" alt="{label}, phone, before" loading="lazy"><figcaption>Before</figcaption></figure><figure><img src="{a}" width="{as_[0]}" height="{as_[1]}" alt="{label}, phone, after" loading="lazy"><figcaption>After</figcaption></figure></div></section>')
drows = []
for key, label in DESK:
    b, bs = uri(f'{B}/{key}-d.png', 1100); a, as_ = uri(f'{A}/{key}-d.png', 1100)
    drows.append(f'<section class="pair"><h2>{label}</h2><div class="wide"><figure><img src="{b}" width="{bs[0]}" height="{bs[1]}" alt="{label}, computer, before" loading="lazy"><figcaption>Before</figcaption></figure><figure><img src="{a}" width="{as_[0]}" height="{as_[1]}" alt="{label}, computer, after" loading="lazy"><figcaption>After</figcaption></figure></div></section>')
html = '''<meta name="claude:viewport-fit-sides" content="cover">
<title>Riyal+ Seal Screens</title>
<style>
:root { --bg: #EEF2E9; --fg: #0A2A20; --fg2: #2F463C; --line: #C7D3C4; --plate: #07261D; --gold: #E6C66E; --cream: #F6F1DF; --card: #FAFBF6; color-scheme: light; }
@media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) { --bg: #07261D; --fg: #F6F1DF; --fg2: #D9D3BF; --line: #24503F; --card: #0D3A2C; color-scheme: dark; } }
:root[data-theme="dark"] { --bg: #07261D; --fg: #F6F1DF; --fg2: #D9D3BF; --line: #24503F; --card: #0D3A2C; color-scheme: dark; }
* { box-sizing: border-box; }
body { margin: 0; background: var(--bg); color: var(--fg); font: 16px/1.55 Georgia, "Times New Roman", serif; }
.wrap { max-width: 1160px; margin-inline: auto; padding-block: 28px 64px; padding-left: max(16px, env(safe-area-inset-left, 0px)); padding-right: max(16px, env(safe-area-inset-right, 0px)); }
header { background: var(--plate); color: var(--cream); }
header .wrap { padding-block: 28px 30px; }
h1 { margin: 0 0 8px; font-size: clamp(28px, 5vw, 44px); line-height: 1.15; font-weight: 400; letter-spacing: -.01em; text-wrap: balance; }
header p { margin: 0; max-width: 62ch; color: var(--cream); }
header p + p { margin-top: 10px; }
header b { color: var(--gold); font-weight: 400; }
h2 { margin: 0 0 10px; font-size: 20px; font-weight: 400; }
.group { margin: 36px 0 6px; padding-bottom: 8px; border-bottom: 1px solid var(--line); font: 600 13px/1.4 system-ui, sans-serif; color: var(--fg2); }
.pair { margin-top: 28px; }
.two { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; max-width: 720px; }
.wide { display: grid; grid-template-columns: minmax(0, 1fr); gap: 14px; }
@media (min-width: 1000px) { .wide { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
figure { margin: 0; }
img { display: block; width: 100%; height: auto; border: 1px solid var(--line); border-radius: 6px; background: var(--card); }
figcaption { margin-top: 6px; font: 600 13px/1.4 system-ui, sans-serif; color: var(--fg2); }
</style>
<header><div class="wrap">
<h1>The Seal, across the site</h1>
<p><b>Released to the live site on 20 November 2026.</b> Every screenshot is the real site running with real data, taken just before the release.</p>
<p><b>Home:</b> a new first screen, with the seal and a slider fed by the live engine. <b>Wallet questions:</b> moved onto the plate. <b>Offers, stores and cards:</b> every item is now a note, with its figure in a plate stub like a denomination. <b>One store:</b> its best card is a certificate on the plate. <b>Every page:</b> plate header, title band, menu and footer; new typefaces; engraved corners and buttons.</p>
</div></header>
<main class="wrap">
<p class="group">Phone, 390 wide</p>
''' + '\n'.join(rows) + '''
<p class="group">Computer, 1440 wide</p>
''' + '\n'.join(drows) + '''
</main>
'''
open(OUT, 'w', encoding='utf-8').write(html); print(OUT, round(len(html) / 1e6, 2), 'MB')
