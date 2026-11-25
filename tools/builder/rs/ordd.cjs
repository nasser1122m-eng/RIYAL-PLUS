// Site order on a wide screen: the top bar's three tabs, and the main pages. node ordd.cjs <outdir>
const { launch, H } = require('../fx/lib.cjs');
const fs = require('fs');
const OUT = '/home/claude/w/shots/' + (process.argv[2] || 'ordd-x'); fs.mkdirSync(OUT, { recursive: true });
let bad = 0; const ok = (n, p, e = '') => { if (!p) bad++; console.log((p ? 'ok   ' : 'FAIL ') + n + (e ? '  ' + e : '')); };
(async () => {
  const b = await launch();
  for (const width of [1440, 1024]) {
    const ctx = await b.newContext({ viewport: { width, height: 900 }, deviceScaleFactor: 1 });
    await ctx.route((u) => !u.toString().startsWith(H), (r) => r.abort());
    await ctx.addInitScript(() => { if (sessionStorage.getItem('s')) return; sessionStorage.setItem('s', '1'); localStorage.setItem('rp-my-wallet', JSON.stringify({ ids: [42], plan: [], pref: 'best' })); });
    const p = await ctx.newPage(); p.setDefaultTimeout(20000); const errs = []; p.on('pageerror', (e) => errs.push(String(e).slice(0, 140)));
    await p.goto(H + '/harvest', { waitUntil: 'networkidle' }); await p.waitForTimeout(700);
    for (let i = 0; i < 6; i++) { const next = p.locator('[data-testid=button-wallet-quick-compare-all], [data-testid=button-wallet-quick-cards-next], [data-testid=button-wallet-quick-total-8000], [data-testid=button-wallet-quick-done]'); if (!(await next.count())) break; if (i === 0) await p.screenshot({ path: `${OUT}/question-${width}.png` }); await next.first().click(); await p.waitForTimeout(500); if (await p.locator('[data-testid=harvest]').count()) break; }
    await p.waitForTimeout(4000);
    for (const [name, url] of [['harvest', null], ['wallet', '/my-wallet'], ['browse', '/browse'], ['subs', '/my-wallet/subscriptions'], ['offers', '/offers'], ['demo-harvest', '/demo/harvest'], ['about', '/about']]) {
      if (url) { await p.goto(H + url, { waitUntil: 'networkidle' }); await p.waitForTimeout(name.startsWith('demo') ? 4500 : 2500); }
      await p.screenshot({ path: `${OUT}/${name}-${width}.png` });
      const m = await p.evaluate(() => ({ tabs: [...document.querySelectorAll('.rp-mega-triggers .rp-mega-trigger')].filter((a) => a.getBoundingClientRect().width > 0).map((a) => a.textContent.trim() + (a.getAttribute('aria-current') ? '*' : '')).join('|'), bottom: getComputedStyle(document.querySelector('.rp-mobile-nav')).display !== 'none', sw: document.documentElement.scrollWidth - innerWidth, burger: !!document.querySelector('[data-testid=button-mobile-menu]'), search: !!document.querySelector('[data-testid=button-search]') }));
      ok(`${width} ${name}: three tabs on top (or the bottom bar), no menu, no search icon, no sideways scroll`, (m.tabs.replace(/\*/g, '') === 'حصادي|محفظتي|تصفّح' || m.bottom) && !m.burger && !m.search && m.sw <= 0 && errs.length === 0, `${m.tabs} bottom:${m.bottom} ${errs.join(';')}`);
    }
    await ctx.close();
    const c2 = await b.newContext({ viewport: { width, height: 900 }, deviceScaleFactor: 1 }); await c2.route((u) => !u.toString().startsWith(H), (r) => r.abort());
    const p2 = await c2.newPage(); await p2.goto(H + '/', { waitUntil: 'networkidle' }); await p2.waitForTimeout(2500); await p2.screenshot({ path: `${OUT}/home-${width}.png` });
    const total = await p2.evaluate(() => document.documentElement.scrollHeight); for (let y = 0; y < total; y += 600) { await p2.evaluate((y) => scrollTo(0, y), y); await p2.waitForTimeout(70); } await p2.evaluate(() => scrollTo(0, 0)); await p2.waitForTimeout(300); await p2.screenshot({ path: `${OUT}/home-${width}-full.png`, fullPage: true });
    await c2.close();
  }
  await b.close(); console.log(bad ? `\n${bad} FAILED` : '\nall passed');
})();
