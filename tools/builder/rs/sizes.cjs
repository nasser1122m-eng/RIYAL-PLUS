// Which text sizes and weights are really on each screen: the system says four sizes and the figure.
// node sizes.cjs [m|d] [detailSize]
const { launch, H } = require('../fx/lib.cjs');
const which = process.argv[2] || 'm'; const detail = process.argv[3] ? Number(process.argv[3]) : null;
(async () => {
  const b = await launch();
  const ctx = await b.newContext(which === 'm' ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : { viewport: { width: 1280, height: 860 } });
  await ctx.route((u) => !u.toString().startsWith(H), (r) => r.abort());
  const p = await ctx.newPage();
  await p.goto(H + '/robots.txt');
  await p.evaluate(() => { localStorage.setItem('rp-my-wallet', JSON.stringify({ ids: [42], plan: [], pref: 'best' })); localStorage.setItem('rp-my-wallet-asked', '1'); sessionStorage.setItem('rp-landed', '1'); });
  const all = {};
  for (const route of ['/', '/harvest', '/my-wallet', '/offers', '/shops', '/my-wallet/subscriptions', '/browse', '/style']) {
    await p.goto(H + route, { waitUntil: 'networkidle' }).catch(() => {}); await p.waitForTimeout(1800);
    const r = await p.evaluate(() => {
      const sizes = {}; const cls = (x) => x.tagName.toLowerCase() + (typeof x.className === 'string' && x.className.trim() ? '.' + x.className.trim().split(/\s+/).slice(0, 2).join('.') : '');
      const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n;
      while ((n = w.nextNode())) {
        const t = n.nodeValue.trim(); if (!t) continue; const el = n.parentElement; if (!el || el.closest('script,style,noscript,[hidden],.sr-only,.k-sr')) continue;
        if (el.checkVisibility && !el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true, contentVisibilityAuto: true })) continue;
        const q = el.getBoundingClientRect(); if (q.width < 2 || q.height < 2) continue;
        const cs = getComputedStyle(el); const key = `${parseFloat(cs.fontSize)}/${cs.fontWeight}`;
        const g = (sizes[key] = sizes[key] || { n: 0, who: {} }); g.n++; const k = `${cls(el)} < ${el.parentElement ? cls(el.parentElement) : ''}`; g.who[k] = (g.who[k] || 0) + 1;
      }
      return sizes;
    });
    const keys = Object.keys(r).sort((a, c) => parseFloat(a) - parseFloat(c));
    console.log(route.padEnd(26), keys.map((k) => `${k}×${r[k].n}`).join('  '));
    for (const k of keys) { const g = (all[k] = all[k] || {}); for (const [who, n] of Object.entries(r[k].who)) g[`${who} @${route}`] = n; }
  }
  const wt = process.argv[4]; if (detail != null) for (const k of Object.keys(all).filter((k) => parseFloat(k) === detail && (!wt || k.endsWith('/' + wt)))) { console.log('\n== ' + k); for (const [who, n] of Object.entries(all[k]).slice(0, 40)) console.log('   x' + n, who); }
  await b.close();
})();
