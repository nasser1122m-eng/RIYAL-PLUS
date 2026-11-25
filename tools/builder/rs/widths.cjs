// The home at in-between widths: no sideways scroll, the hand inside the screen, at every spend. node widths.cjs <outdir>
const { launch, H } = require('../fx/lib.cjs');
const fs = require('fs');
const OUT = '/home/claude/w/shots/' + (process.argv[2] || 'widths'); fs.mkdirSync(OUT, { recursive: true });
(async () => {
  const b = await launch(); let bad = 0;
  for (const w of [320, 360, 375, 390, 414, 600, 768, 899, 900, 1024, 1100, 1180, 1280, 1440, 1920]) {
    const ctx = await b.newContext({ viewport: { width: w, height: w < 700 ? 664 : 800 }, isMobile: w < 700, hasTouch: w < 700 });
    await ctx.route((u) => !u.toString().startsWith(H), (r) => r.abort());
    const p = await ctx.newPage();
    await p.goto(H + '/', { waitUntil: 'networkidle' }); await p.waitForTimeout(1800);
    const rows = [];
    for (const v of [8000, 2000, 16000, 30000]) {
      await p.evaluate((v) => { const el = document.querySelector('[data-testid=range-home-seal]'); const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(el, String(v)); el.dispatchEvent(new Event('input', { bubbles: true })); }, v);
      await p.waitForTimeout(500);
      const r = await p.evaluate(() => { const vw = innerWidth; const cards = [...document.querySelectorAll('.sf-fan-card:not([data-slot=out])')].map((c) => c.getBoundingClientRect()); const fig = document.querySelector('[data-testid=text-home-seal-back]').getBoundingClientRect(); const cta = document.querySelector('[data-testid=link-home-my-wallet]').getBoundingClientRect(); const nav = document.querySelector('.rp-mobile-nav'); const navTop = nav && getComputedStyle(nav).display !== 'none' ? nav.getBoundingClientRect().top : innerHeight; return { sw: document.documentElement.scrollWidth - vw, left: Math.round(Math.min(...cards.map((c) => c.left))), right: Math.round(vw - Math.max(...cards.map((c) => c.right))), figW: Math.round(fig.width), figL: Math.round(fig.left), figR: Math.round(vw - fig.right), ctaBottom: Math.round(cta.bottom), navTop: Math.round(navTop), n: cards.length }; });
      const ok = r.sw <= 0 && r.left >= 0 && r.right >= 0 && r.figL >= 0 && r.figR >= 0 && r.ctaBottom <= r.navTop;
      if (!ok) bad++;
      rows.push(`${v}:${ok ? 'ok' : 'BAD'} n${r.n} cards ${r.left}|${r.right} fig ${r.figL}|${r.figR} cta ${r.ctaBottom}/${r.navTop} sw ${r.sw}`);
    }
    console.log(String(w).padEnd(5), rows.join('  ·  '));
    if ([320, 900, 1024].includes(w)) await p.screenshot({ path: `${OUT}/w${w}.png` });
    await ctx.close();
  }
  await b.close(); console.log(bad ? `${bad} BAD` : 'all inside');
})();
