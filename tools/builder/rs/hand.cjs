// The home's hand of cards at several spends, phone and computer: node hand.cjs <outdir>
const { launch, H } = require('../fx/lib.cjs');
const fs = require('fs');
const OUT = '/home/claude/w/shots/' + (process.argv[2] || 'hand'); fs.mkdirSync(OUT, { recursive: true });
(async () => {
  const b = await launch();
  for (const [size, opts] of [['m', { viewport: { width: 390, height: 664 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }], ['d', { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1.5 }]]) {
    const ctx = await b.newContext(opts);
    await ctx.route((u) => !u.toString().startsWith(H), (r) => r.abort());
    const p = await ctx.newPage();
    await p.goto(H + '/', { waitUntil: 'networkidle' }); await p.waitForTimeout(2200);
    for (const v of [8000, 2000, 16000, 24000]) {
      await p.evaluate((v) => { const el = document.querySelector('[data-testid=range-home-seal]'); const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(el, String(v)); el.dispatchEvent(new Event('input', { bubbles: true })); }, v);
      await p.waitForTimeout(900);
      await p.screenshot({ path: `${OUT}/${size}-${v}.png` });
      const st = await p.evaluate(() => ({ n: document.querySelector('.sf-fan')?.dataset.n, slots: [...document.querySelectorAll('.sf-fan-card')].map((c) => c.dataset.card + ':' + c.dataset.slot).join(' '), fig: document.querySelector('[data-testid=text-home-seal-back]')?.innerText.replace(/\s+/g, ' ') }));
      console.log(size, v, JSON.stringify(st));
    }
    await ctx.close();
  }
  await b.close();
})();
