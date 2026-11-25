const { launch, H } = require('../fx/lib.cjs');
(async () => {
  const b = await launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await ctx.route((u) => !u.toString().startsWith(H), (r) => r.abort());
  await ctx.addInitScript(() => {
    localStorage.setItem('rp-my-wallet', JSON.stringify({ ids: [42], plan: [], pref: 'best' })); localStorage.setItem('rp-my-wallet-asked', '1');
    window.__log = [];
    const t0 = performance.now(); const L = (s) => window.__log.push(Math.round(performance.now() - t0) + 'ms ' + s);
    const set = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (k === 'rp-visit') L('set rp-visit at ' + location.pathname); return set.call(this, k, v); };
    const get = Storage.prototype.getItem; Storage.prototype.getItem = function (k) { const r = get.call(this, k); if (k === 'rp-visit' || k === 'rp-my-wallet-asked') L('get ' + k + ' = ' + r + ' at ' + location.pathname); return r; };
    for (const m of ['pushState', 'replaceState']) { const o = history[m]; history[m] = function (...a) { L(m + ' -> ' + a[2]); return o.apply(this, a); }; }
  });
  const p = await ctx.newPage();
  await p.goto(H + '/', { waitUntil: 'networkidle' }); await p.waitForTimeout(2000);
  console.log((await p.evaluate(() => window.__log)).join('\n'));
  console.log('final', await p.evaluate(() => location.pathname));
  await b.close();
})();
