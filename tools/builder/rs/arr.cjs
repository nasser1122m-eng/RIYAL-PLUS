// The rearranged site (20 Nov 2026): screenshots and checks. node arr.cjs <outdir> [m|d]
const { launch, H } = require('../fx/lib.cjs');
const fs = require('fs');
const OUT = '/home/claude/w/shots/' + (process.argv[2] || 'arr-x');
const sizes = ['m', 'd'].includes(process.argv[3]) ? [process.argv[3]] : ['m', 'd'];
fs.mkdirSync(OUT, { recursive: true });
let bad = 0;
const ok = (name, pass, extra = '') => { if (!pass) bad++; console.log((pass ? 'ok   ' : 'FAIL ') + name + (extra ? '  ' + extra : '')); };
(async () => {
  const b = await launch();
  for (const size of sizes) {
    const mk = async (seed) => {
      const ctx = await b.newContext(size === 'm' ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
      await ctx.route((u) => !u.toString().startsWith(H), (r) => r.abort());
      await ctx.addInitScript((seed) => { if (sessionStorage.getItem('seeded')) return; sessionStorage.setItem('seeded', '1'); if (seed) localStorage.setItem('rp-my-wallet', JSON.stringify(seed)); }, seed);
      const p = await ctx.newPage(); p.setDefaultTimeout(20000);
      p.errs = []; p.on('pageerror', (e) => p.errs.push(String(e).slice(0, 160)));
      return { ctx, p };
    };
    const shot = async (p, name, full) => { await p.waitForTimeout(700); await p.screenshot({ path: `${OUT}/${name}-${size}.png` }); if (full) { const total = await p.evaluate(() => document.documentElement.scrollHeight); for (let y = 0; y < total; y += 500) { await p.evaluate((y) => scrollTo(0, y), y); await p.waitForTimeout(100); } await p.evaluate(() => scrollTo(0, 0)); await p.waitForTimeout(400); await p.screenshot({ path: `${OUT}/${name}-${size}-full.png`, fullPage: true }); } const sw = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); ok(`${size} ${name}: no sideways scroll, no errors`, sw <= 0 && p.errs.length === 0, p.errs.join(' ; ') + (sw > 0 ? ' sw+' + sw : '')); };

    // 1. offers, cards unknown: the ask
    let { ctx, p } = await mk(null);
    await p.goto(H + '/offers', { waitUntil: 'networkidle' }); await p.waitForTimeout(1500);
    ok(`${size} offers: asks for cards`, await p.locator('[data-testid=offers-cards-ask]').count() === 1 && await p.locator('[data-testid=list-offers]').count() === 0);
    ok(`${size} offers: both tabs shown, «على بطاقاتك» on`, await p.locator('[data-testid=button-offers-scope-mine][aria-pressed=true]').count() === 1 && await p.locator('[data-testid=button-offers-scope-all]').count() === 1);
    await shot(p, 'offers-ask');
    // pick a card in the sheet
    await p.locator('[data-testid^=button-offers-cards-ask-bank-]').first().click(); await p.waitForTimeout(900);
    await shot(p, 'offers-ask-sheet');
    const row = p.locator('[role=dialog] .k-cardrows >> css=[data-testid^=wallet-quick-card-], [role=dialog] .k-cardrows button, [role=dialog] .k-cardrows label').first();
    await row.click().catch(async () => { await p.locator('[role=dialog] .k-cardrows > *').first().click(); });
    await p.waitForTimeout(400);
    await p.click('[data-testid=button-offers-cards-ask-done]'); await p.waitForTimeout(1800);
    const saved = await p.evaluate(() => JSON.parse(localStorage.getItem('rp-my-wallet') || '{}').ids || []);
    ok(`${size} offers: picked card is kept and the list is his`, saved.length === 1 && await p.locator('[data-testid=offers-cards-ask]').count() === 0 && await p.locator('[data-testid=button-offers-scope-mine][aria-pressed=true]').count() === 1, 'ids ' + JSON.stringify(saved) + ' line: ' + ((await p.locator('[data-testid=text-offers-count], [data-testid=text-offers-none-mine]').first().textContent().catch(() => '')) || '').slice(0, 80));
    await shot(p, 'offers-after-pick');
    await ctx.close();

    // 2. offers, cards unknown, «كل البنوك»
    ({ ctx, p } = await mk(null));
    await p.goto(H + '/offers', { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
    await p.click('[data-testid=button-offers-ask-all]'); await p.waitForTimeout(1200);
    ok(`${size} offers: all banks one tap away`, await p.locator('[data-testid=list-offers] > *').count() > 3);
    await shot(p, 'offers-all');
    await p.goto(H + '/offers?bank=alrajhi', { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
    ok(`${size} offers: a bank link opens the full list`, await p.locator('[data-testid=offers-cards-ask]').count() === 0);
    await ctx.close();

    // 3. offers with a wallet
    ({ ctx, p } = await mk({ ids: [42, 95], plan: [], pref: 'best' }));
    await p.goto(H + '/offers', { waitUntil: 'networkidle' }); await p.waitForTimeout(1500);
    ok(`${size} offers with wallet: no ask`, await p.locator('[data-testid=offers-cards-ask]').count() === 0);
    await shot(p, 'offers-mine');
    await ctx.close();

    // 4. the wallet with a card of his
    ({ ctx, p } = await mk({ ids: [42], plan: [], pref: 'best' }));
    await p.goto(H + '/my-wallet', { waitUntil: 'networkidle' });
    try { await p.click((await p.locator('[data-testid=button-wallet-quick-none]').count()) ? '[data-testid=button-wallet-quick-none]' : '[data-testid=button-wallet-quick-cards-next]'); await p.waitForTimeout(400); await p.click('[data-testid=button-wallet-quick-total-8000]'); await p.waitForTimeout(400); await p.click('[data-testid=button-wallet-quick-done]'); await p.waitForTimeout(5000); } catch (e) { p.errs.push('flow ' + e.message.slice(0, 100)); }
    const order = await p.evaluate(() => { const y = (s) => { const e = document.querySelector(s); return e ? Math.round(e.getBoundingClientRect().top + scrollY) : null; }; return { state: document.querySelector('[data-testid=wallet-result]')?.getAttribute('data-state'), held: y('[data-testid=wallet-held]'), plan: y('[data-testid=wallet-plan]'), offers: y('[data-testid=wallet-offers-top]'), apply: y('[data-testid^=link-wallet-apply-]'), vh: innerHeight }; });
    ok(`${size} wallet: his cards come before the suggested ones`, order.held != null && (order.plan == null || order.held < order.plan), JSON.stringify(order));
    await shot(p, 'wallet-held', true);
    await ctx.close();

    // 5. the agent's rooms and the menus
    ({ ctx, p } = await mk(null));
    for (const [name, route, door] of [['spend', '/demo', 'spend'], ['bills', '/demo/alternatives', 'bills'], ['plan', '/demo/guard', 'plan'], ['harvest', '/demo/harvest', 'spend']]) {
      await p.goto(H + route, { waitUntil: 'networkidle' }); await p.waitForTimeout(2500);
      if (size === 'm') {
        const nav = await p.evaluate(() => { const n = document.querySelector('.rp-mobile-nav'); const s = n && getComputedStyle(n); const cur = n?.querySelector('[aria-current=page]'); const bar = document.querySelector('.k-bar'); const nb = n?.getBoundingClientRect(); const bb = bar?.getBoundingClientRect(); return { shown: !!s && s.display !== 'none', items: [...(n?.querySelectorAll('a') || [])].map((a) => a.textContent.trim()), cur: cur?.textContent.trim() ?? null, overlap: nb && bb ? bb.bottom > nb.top + 1 : false }; });
        ok(`m ${name}: bottom menu shown, right door lit, action bar above it`, nav.shown && nav.cur === { spend: 'صرفك', bills: 'اشتراكاتك', plan: null }[door] && !nav.overlap, JSON.stringify(nav));
      } else {
        const cur = await p.evaluate(() => [...document.querySelectorAll('.rp-mega-triggers [aria-current=page]')].map((a) => a.textContent.trim()));
        ok(`d ${name}: header lights the right door`, cur.length === 1 && cur[0] === { spend: 'صرفك', bills: 'اشتراكاتك', plan: 'الاشتراك' }[door], JSON.stringify(cur));
      }
      ok(`${size} ${name}: ribbon shown`, await p.locator('[data-testid=demo-ribbon]').count() === 1);
      await shot(p, 'room-' + name, name !== 'spend');
    }
    await p.goto(H + '/demo/guard', { waitUntil: 'networkidle' }); await p.waitForTimeout(2000);
    const price = (await p.locator('[data-testid=demo-guard-price]').textContent()) || '';
    ok(`${size} plan: no blank brackets on the site`, !price.includes('[') && price.includes('نعلنه'), price.slice(0, 80));
    await p.goto(H + '/demo/guard?tour=1', { waitUntil: 'networkidle' }); await p.waitForTimeout(2000);
    const price2 = (await p.locator('[data-testid=demo-guard-price]').textContent()) || '';
    ok(`${size} plan in the tour: brackets kept`, price2.includes('[السعر]'), price2.slice(0, 60));
    if (size === 'm') ok('m tour: bottom menu hidden', await p.evaluate(() => getComputedStyle(document.querySelector('.rp-mobile-nav')).display === 'none'));
    await ctx.close();

    // 6. home and header
    ({ ctx, p } = await mk(null));
    await p.goto(H + '/', { waitUntil: 'networkidle' }); await p.waitForTimeout(2500);
    if (size === 'd') { const items = await p.evaluate(() => [...document.querySelectorAll('.rp-mega-triggers .rp-mega-trigger')].map((a) => a.textContent.trim())); ok('d header items', items.length === 6, items.join(' | ')); for (const w of [1024, 1280]) { await p.setViewportSize({ width: w, height: 800 }); await p.waitForTimeout(500); const fit = await p.evaluate(() => { const h = document.querySelector('.rp-shell-header-inner'); const kids = [...document.querySelectorAll('.rp-mega-triggers .rp-mega-trigger')]; const tops = new Set(kids.map((k) => Math.round(k.getBoundingClientRect().top))); return { sw: document.documentElement.scrollWidth - innerWidth, rows: tops.size, clipped: kids.some((k) => k.scrollWidth > k.clientWidth + 1), navRight: Math.round(document.querySelector('.rp-mega-nav')?.getBoundingClientRect().left ?? 0), actionsRight: Math.round(document.querySelector('.rp-shell-actions')?.getBoundingClientRect().right ?? 0), display: getComputedStyle(document.querySelector('.rp-mega-nav')).display }; }); ok(`d header fits at ${w}`, fit.sw <= 0 && fit.rows <= 1 && (fit.display === 'none' || fit.navRight >= fit.actionsRight - 1), JSON.stringify(fit)); await p.screenshot({ path: `${OUT}/header-${w}.png`, clip: { x: 0, y: 0, width: w, height: 90 } }); } await p.setViewportSize({ width: 1440, height: 900 }); }
    await shot(p, 'home');
    if (size === 'm') { await p.click('[data-testid=button-mobile-menu]'); await p.waitForTimeout(700); await shot(p, 'menu'); }
    await ctx.close();
  }
  await b.close();
  console.log(bad ? `\n${bad} FAILED` : '\nall passed');
})();
