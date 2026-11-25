// Site order (20 Nov 2026): «Every existing URL must still open something.» Every public address the router knew
// before the reorder, opened one by one at 390 px as a first-time visitor. A pass = it lands on a real page:
// not the not-found page, no «قريباً» / «مقفل الحين», the three tabs shown, no page error.
// node old.cjs
const { launch, H } = require('../fx/lib.cjs');
const TABS = 'حصادي|محفظتي|تصفّح';
const OLD = [
  // the path
  '/', '/my-wallet', '/my-wallet/cards', '/my-wallet/spending', '/my-wallet/subscriptions',
  // the library
  '/cards', '/cards/compare', '/banks', '/offers', '/offers?scope=mine', '/shops', '/shops/noon', '/learn', '/search', '/search?q=%D8%A7%D9%84%D8%B1%D8%A7%D8%AC%D8%AD%D9%8A',
  // the fixed pages
  '/how-we-compare', '/about', '/contact', '/privacy', '/terms', '/rayyan',
  // pages moved earlier (15–18 Nov) to the page that does their job
  '/compare', '/calculators', '/travel', '/best-card', '/wallet', '/current-card', '/where-to-pay', '/loans', '/investments',
  // hidden until real (20 Nov): each opens «تصفّح»
  '/rewards', '/points', '/points/market', '/insurance', '/insurance/compare', '/business', '/companies', '/market-index', '/offers/cashback',
  '/sign-in', '/sign-up', '/account', '/account/cards', '/account/points', '/favorites',
  // the demo
  '/demo', '/demo/question', '/demo/reading', '/demo/harvest', '/demo/share', '/demo/cards', '/demo/fees', '/demo/offers', '/demo/alternatives', '/demo/purchases', '/demo/guard',
];
(async () => {
  const b = await launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await ctx.route((u) => !u.toString().startsWith(H), (r) => r.abort());
  const p = await ctx.newPage(); p.setDefaultTimeout(20000);
  let errs = []; p.on('pageerror', (e) => errs.push(String(e).slice(0, 140)));
  // one real card page and one real article, from the lists' own links
  const dyn = [];
  for (const [list, re] of [['/cards', /^\/cards\/(?!compare)[^/]+$/], ['/learn', /^\/learn\/[^/]+$/]]) {
    await p.goto(H + list, { waitUntil: 'networkidle' }).catch(() => {}); await p.waitForTimeout(900);
    const hrefs = await p.evaluate(() => [...document.querySelectorAll('a[href^="/"]')].map((a) => a.getAttribute('href').split('?')[0]));
    const hit = hrefs.find((h) => re.test(h)); if (hit) dyn.push(hit);
  }
  let bad = 0; const rows = [];
  for (const from of [...OLD, ...dyn]) {
    errs = [];
    const res = await p.goto(H + from, { waitUntil: 'networkidle' }).catch((e) => ({ failed: String(e).slice(0, 80) }));
    await p.waitForTimeout(1100);
    const m = await p.evaluate(() => ({
      to: location.pathname + location.search,
      title: document.title.slice(0, 40),
      h1: (document.querySelector('main h1, h1')?.textContent || '').trim().slice(0, 36),
      notFound: !!document.querySelector('[data-testid=input-notfound-search]') || /الصفحة غير موجودة/.test(document.title),
      soon: /(^|[^ت])قريباً|مقفل الحين/.test(document.querySelector('main')?.innerText || document.body.innerText || ''),
      words: (document.querySelector('main')?.innerText || '').trim().length,
      tabs: [...document.querySelectorAll('.rp-mobile-nav a')].map((a) => a.textContent.trim()).join('|'),
      navShown: !!document.querySelector('.rp-mobile-nav') && getComputedStyle(document.querySelector('.rp-mobile-nav')).display !== 'none',
    }));
    const status = res && res.status ? res.status() : (res && res.failed) || '?';
    const pass = status === 200 && !m.notFound && !m.soon && m.words > 40 && m.tabs === TABS && m.navShown && errs.length === 0;
    if (!pass) bad++;
    rows.push({ from, ...m, status, pass });
    console.log(`${pass ? 'ok  ' : 'FAIL'} ${from.padEnd(34)} -> ${decodeURIComponent(m.to).padEnd(30)} ${String(status).padEnd(4)} «${m.h1}»${m.notFound ? ' NOT-FOUND' : ''}${m.soon ? ' SOON' : ''}${m.tabs !== TABS || !m.navShown ? ' TABS:' + m.tabs : ''}${m.words <= 40 ? ' EMPTY:' + m.words : ''}${errs.length ? ' ERR:' + errs.join(';') : ''}`);
  }
  // and an address that never existed still gets the not-found page, with the tabs
  await p.goto(H + '/this-page-does-not-exist', { waitUntil: 'networkidle' }); await p.waitForTimeout(900);
  const nf = await p.evaluate(() => ({ nf: !!document.querySelector('[data-testid=input-notfound-search]'), tabs: [...document.querySelectorAll('.rp-mobile-nav a')].map((a) => a.textContent.trim()).join('|'), links: [...document.querySelectorAll('.rp-utility-categories a')].map((a) => a.textContent.trim() + ' ' + a.getAttribute('href')) }));
  console.log(`${nf.nf && nf.tabs === TABS ? 'ok  ' : 'FAIL'} an address that never existed shows the not-found page with the three tabs; its links: ${nf.links.join(' · ')}`);
  console.log(`\n${rows.length} old addresses, ${rows.length - bad} land on a real page, ${bad} fail`);
  const landed = {}; for (const r of rows) { const k = r.to.split('?')[0]; (landed[k] = landed[k] || []).push(r.from); }
  console.log('moved: ' + rows.filter((r) => decodeURIComponent(r.to) !== decodeURIComponent(r.from)).map((r) => `${r.from} → ${decodeURIComponent(r.to)}`).join(', '));
  await b.close();
  process.exit(bad ? 1 : 0);
})();
