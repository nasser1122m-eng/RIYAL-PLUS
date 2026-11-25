// The home's hero at three sizes, with the fold measurements. node home.cjs <outdir> [route]
const { launch, H } = require('../fx/lib.cjs');
const fs = require('fs');
const OUT = '/home/claude/w/shots/' + (process.argv[2] || 'rs-x'); fs.mkdirSync(OUT, { recursive: true });
const route = process.argv[3] || '/';
(async () => {
  const b = await launch();
  for (const [name, o] of [['s', { viewport: { width: 390, height: 664 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }], ['m', { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }], ['d', { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 }]]) {
    const ctx = await b.newContext(o); await ctx.route((u) => !u.toString().startsWith(H), (r) => r.abort());
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(String(e).slice(0, 200))); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 160)); });
    await p.goto(H + route, { waitUntil: 'networkidle' }); await p.waitForTimeout(2500);
    const m = await p.evaluate(() => { const q = (s) => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return [Math.round(r.top), Math.round(r.bottom), Math.round(r.width)]; }; const nav = document.querySelector('.rp-mobile-nav'); return { sw: document.documentElement.scrollWidth, vw: innerWidth, vh: innerHeight, header: q('.rp-shell-header'), hook: q('.sl-hook'), seal: q('.seal'), fig: document.querySelector('.sl-figure')?.innerText.replace(/\n/g, ' '), figW: q('.sl-figure b'), ask: q('.sl-ask'), title: q('.sl-title'), cta: q('.sl-cta'), nav: nav && getComputedStyle(nav).display !== 'none' ? q('.rp-mobile-nav') : null }; });
    console.log(name, JSON.stringify(m), errs.length ? 'ERR ' + errs.join(' | ') : '');
    await p.screenshot({ path: `${OUT}/home-${name}.png` });
    await ctx.close();
  }
  await b.close();
})();
