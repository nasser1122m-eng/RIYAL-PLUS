// The one wallet (20 Nov 2026): screenshots and checks. node wal.cjs <outdir> [m|d]
const { launch, H } = require('../fx/lib.cjs');
const fs = require('fs');
const OUT = '/home/claude/w/shots/' + (process.argv[2] || 'wal-x');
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
    const shot = async (p, name) => { await p.waitForTimeout(600); await p.screenshot({ path: `${OUT}/${name}-${size}.png` }); const total = await p.evaluate(() => document.documentElement.scrollHeight); for (let y = 0; y < total; y += 500) { await p.evaluate((y) => scrollTo(0, y), y); await p.waitForTimeout(90); } await p.evaluate(() => scrollTo(0, 0)); await p.waitForTimeout(400); await p.screenshot({ path: `${OUT}/${name}-${size}-full.png`, fullPage: true }); const m = await p.evaluate(() => ({ sw: document.documentElement.scrollWidth - innerWidth, small: [...document.querySelectorAll('.ws *, .wb *, .wp-tabs *')].filter((e) => e.children.length === 0 && e.textContent.trim() && parseFloat(getComputedStyle(e).fontSize) < 13).map((e) => e.className + ':' + getComputedStyle(e).fontSize).slice(0, 4) })); ok(`${size} ${name}: no sideways scroll, no errors, text 13px or more`, m.sw <= 0 && p.errs.length === 0 && m.small.length === 0, p.errs.join(' ; ') + (m.sw > 0 ? ' sw+' + m.sw : '') + m.small.join(',')); };
    const answer = async (p) => { await p.goto(H + '/my-wallet', { waitUntil: 'networkidle' }); await p.click((await p.locator('[data-testid=button-wallet-quick-none]').count()) ? '[data-testid=button-wallet-quick-none]' : '[data-testid=button-wallet-quick-cards-next]'); await p.waitForTimeout(400); await p.click('[data-testid=button-wallet-quick-total-8000]'); await p.waitForTimeout(400); await p.click('[data-testid=button-wallet-quick-done]'); await p.waitForTimeout(4500); };

    // 1. with a card of his
    let { ctx, p } = await mk({ ids: [42], plan: [], pref: 'best' });
    await answer(p);
    ok(`${size} cards: the three-part bar and the two doors`, await p.locator('[data-testid=wallet-parts] a').count() === 3 && await p.locator('[data-testid=wallet-doors] a').count() === 2);
    const gapOnCards = await p.evaluate(() => (document.querySelector('[data-testid=link-wallet-door-spend] b') || {}).textContent || null);
    await shot(p, 'cards');
    await p.click('[data-testid=link-wallet-part-spend]'); await p.waitForTimeout(2500);
    const sp = await p.evaluate(() => ({ url: location.pathname, state: document.querySelector('[data-testid=wallet-spending]')?.getAttribute('data-state'), head: document.querySelector('[data-testid=spend-headline] b')?.textContent, rows: document.querySelectorAll('[data-testid=spend-rows] > li').length, arcs: document.querySelectorAll('[data-testid=spend-ring] g circle').length, lostSum: [...document.querySelectorAll('.ws-row:not(.is-fine) .ws-row-stub b')].reduce((t, e) => t + Number(e.textContent.replace(/,/g, '')), 0), ledger: document.querySelector('[data-testid=spend-ledger]')?.textContent.replace(/\s+/g, ' ').slice(0, 200), fix: document.querySelectorAll('[data-testid=spend-fix] li').length, apply: document.querySelectorAll('[data-testid^=link-spend-apply-]').length, cur: [...document.querySelectorAll('.rp-mobile-nav [aria-current=page], .rp-mega-triggers [aria-current=page]')].map((a) => a.textContent.trim()) }));
    ok(`${size} spend: opens at its own address with the engine's gap`, sp.url === '/my-wallet/spending' && sp.state === 'gap' && sp.rows >= 5 && sp.arcs === sp.rows && gapOnCards != null && gapOnCards.startsWith(sp.head), JSON.stringify(sp) + ' door:' + gapOnCards);
    ok(`${size} spend: the menu lights «صرفي» only`, sp.cur.length >= 1 && sp.cur.every((c) => c === 'صرفي'), JSON.stringify(sp.cur));
    await shot(p, 'spend');
    await p.locator('[data-testid=spend-rows] > li button').first().click(); await p.waitForTimeout(500);
    await p.screenshot({ path: `${OUT}/spend-open-${size}.png` });
    ok(`${size} spend: a row opens to the two cards`, await p.locator('.ws-row-open .ws-pair').count() >= 1);
    await ctx.close();

    // 2. with no card
    ({ ctx, p } = await mk(null));
    await answer(p);
    await p.goto(H + '/my-wallet/spending', { waitUntil: 'networkidle' }); await p.waitForTimeout(3500);
    ok(`${size} spend with no card: says what the spend could return`, (await p.locator('[data-testid=wallet-spending]').getAttribute('data-state')) === 'none' && await p.locator('[data-testid=spend-rows] > li').count() >= 5);
    await shot(p, 'spend-none');
    await ctx.close();

    // 3. subscriptions, never answered the wallet's questions
    ({ ctx, p } = await mk(null));
    await p.goto(H + '/my-wallet/subscriptions', { waitUntil: 'networkidle' }); await p.waitForTimeout(2500);
    const sb = await p.evaluate(() => ({ ask: !!document.querySelector('[data-testid=wallet-ask]'), yearly: document.querySelector('[data-testid=subs-yearly] b')?.textContent, save: document.querySelector('[data-testid=subs-save] b')?.textContent, deals: [...document.querySelectorAll('[data-testid=subs-mobile-deals] > li')].map((l) => l.querySelector('.wb-deal-title').textContent.trim() + ' ' + l.querySelector('.wb-deal-price b').textContent + ' save ' + l.querySelector('.wb-deal-stub b').textContent), logos: [...document.querySelectorAll('.wp-logo img')].filter((i) => i.complete && i.naturalWidth > 0).length, imgs: document.querySelectorAll('.wp-logo img').length, focus: document.documentElement.classList.contains('rp-focus') }));
    ok(`${size} subs: opens without the wallet's questions, with an example and real deals`, !sb.ask && !sb.focus && sb.yearly === '2,700' && sb.deals.length === 3 && sb.logos === sb.imgs, JSON.stringify(sb));
    await shot(p, 'subs');
    await p.click('[data-testid=button-subs-brand-zain]'); await p.click('[data-testid=button-subs-plan-zain-250]'); await p.click('[data-testid=button-subs-need-30]');
    for (const s of ['netflix', 'disney', 'shahid']) await p.click(`[data-testid=button-subs-stream-${s}]`);
    await p.click('[data-testid=button-subs-stream-netflix-premium]'); await p.click('[data-testid=button-subs-stream-shahid-all]'); await p.waitForTimeout(500);
    const sb2 = await p.evaluate(() => ({ yearly: document.querySelector('[data-testid=subs-yearly] b')?.textContent, save: document.querySelector('[data-testid=subs-save] b')?.textContent, tips: [...document.querySelectorAll('[data-testid=subs-stream-tips] > li')].map((l) => l.querySelector('.wb-deal-title').textContent.trim() + ' | ' + l.querySelector('.wb-deal-stub').textContent.trim()), example: document.querySelector('[data-testid=subs-hero]').textContent.includes('مثال') }));
    // 250 + 71 + 49.99 + 89.99 = 460.98 a month -> 5,532 a year. Saves: Zain 250 -> Salam Solo 99 (113.85): 136.15*12 = 1,633.80; Netflix 22*12 = 264; Disney 599.88-449.90 = 149.98; Shahid 35*12 = 420 -> 2,467.78.
    ok(`${size} subs: his own picks add up`, sb2.yearly === '5,532' && sb2.save === '2,468' && sb2.tips.length === 4 && !sb2.example, JSON.stringify(sb2));
    await shot(p, 'subs-picked');
    await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
    ok(`${size} subs: his picks are kept in this browser`, (await p.locator('[data-testid=subs-yearly] b').textContent()) === '5,532');
    await ctx.close();

    // 4. home and menus
    ({ ctx, p } = await mk(null));
    await p.goto(H + '/', { waitUntil: 'networkidle' }); await p.waitForTimeout(2500);
    const nav = await p.evaluate(() => [...document.querySelectorAll(innerWidth < 768 ? '.rp-mobile-nav a' : '.rp-mega-triggers .rp-mega-trigger')].map((a) => a.textContent.trim() + '>' + (a.getAttribute('href') || '')));
    ok(`${size} menus lead to the wallet's parts`, nav.some((n) => n === 'صرفي>/my-wallet/spending') && nav.some((n) => n === 'اشتراكاتي>/my-wallet/subscriptions'), nav.join(' | '));
    await p.locator('[data-testid=home-agent]').scrollIntoViewIfNeeded(); await p.waitForTimeout(500); await p.screenshot({ path: `${OUT}/home-card-${size}.png` });
    await ctx.close();
  }
  await b.close();
  console.log(bad ? `\n${bad} FAILED` : '\nall passed');
})();
