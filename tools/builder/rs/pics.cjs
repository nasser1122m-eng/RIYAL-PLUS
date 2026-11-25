const { launch, H } = require('../fx/lib.cjs');
const fs = require('fs');
const OUT = '/home/claude/w/shots/' + (process.argv[2] || 'pics-x'); fs.mkdirSync(OUT, { recursive: true });
(async () => {
  const b = await launch();
  for (const size of ['m', 'd']) {
    const ctx = await b.newContext(size === 'm' ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(String(e).slice(0, 160)));
    for (const [name, route] of [['bills', '/demo/alternatives'], ['offers', '/demo/offers']]) {
      await p.goto(H + route, { waitUntil: 'networkidle' }); await p.waitForTimeout(3500);
      const total = await p.evaluate(() => document.documentElement.scrollHeight); for (let y = 0; y < total; y += 500) { await p.evaluate((y) => scrollTo(0, y), y); await p.waitForTimeout(150); } await p.evaluate(() => scrollTo(0, 0)); await p.waitForTimeout(600);
      await p.screenshot({ path: `${OUT}/${name}-${size}.png` }); await p.screenshot({ path: `${OUT}/${name}-${size}-full.png`, fullPage: true });
      const m = await p.evaluate(() => ({ sw: document.documentElement.scrollWidth - innerWidth, arts: document.querySelectorAll('.demo-art svg').length, marks: document.querySelectorAll('.demo-mark svg').length, fict: [...document.querySelectorAll('.k-label')].filter((l) => l.textContent.trim() === 'شركة خيالية').length, pics: document.querySelectorAll('.k-pic').length, imgs: [...document.querySelectorAll('.k-pic img')].filter((i) => i.complete && i.naturalWidth > 0).length, real: /STC|stc|موبايلي|زين|نتفلكس|شاهد|Netflix/.test(document.querySelector('.demo-page').textContent) }));
      console.log(size, name, JSON.stringify(m), errs.join(' ; '));
    }
    await ctx.close();
  }
  await b.close();
})();
