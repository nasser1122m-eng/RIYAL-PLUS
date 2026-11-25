// Which font files does each main screen really fetch, and does anything ask another host?
const { launch, H } = require('../fx/lib.cjs');
(async () => {
  const b = await launch();
  const routes = ['/', '/harvest', '/my-wallet', '/offers', '/shops', '/browse', '/my-wallet/subscriptions', '/cards', '/banks', '/how-we-compare', '/style', '/rayyan', '/learn'];
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const outside = new Set();
  await ctx.route((u) => !u.toString().startsWith(H), (r) => { outside.add(new URL(r.request().url()).host); r.abort(); });
  await ctx.addInitScript(() => { localStorage.setItem('rp-my-wallet', JSON.stringify({ ids: [42], plan: [], pref: 'best' })); localStorage.setItem('rp-my-wallet-asked', '1'); sessionStorage.setItem('rp-landed', '1'); });
  const all = new Set();
  for (const r of routes) {
    const p = await ctx.newPage(); const fonts = new Set();
    p.on('request', (q) => { if (/\.(woff2?|ttf|otf)(\?|$)/.test(q.url())) { fonts.add(q.url().split('/').pop()); all.add(q.url().split('/').pop()); } });
    await p.goto(H + r, { waitUntil: 'networkidle' }).catch(() => {}); await p.waitForTimeout(1200);
    await p.evaluate(() => scrollTo(0, document.documentElement.scrollHeight)); await p.waitForTimeout(600);
    console.log(r.padEnd(26), [...fonts].join(', ') || '(from cache)');
    await p.close();
  }
  console.log('font files fetched in all:', [...all].join(', '));
  console.log('hosts outside the site that were asked:', [...outside].join(', ') || 'none');
  await b.close();
})();
