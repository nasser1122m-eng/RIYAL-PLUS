// «صافي»: the five screens, phone and computer. node safishots.cjs <outdir> [only]
const { launch, H } = require('../fx/lib.cjs');
const fs = require('fs');
const OUT = '/home/claude/w/shots/' + (process.argv[2] || 'safi');
const ONLY = process.argv[3] || '';
fs.mkdirSync(OUT, { recursive: true });
const SEED = { ids: [42], plan: [], pref: 'best' };
const SCREENS = [
  { name: 'home', path: '/', seed: false, more: 2 },
  { name: 'harvest', path: '/harvest', seed: true, more: 1 },
  { name: 'wallet', path: '/my-wallet', seed: true, more: 2 },
  { name: 'offers', path: '/offers', seed: true, more: 1 },
  { name: 'shops', path: '/shops', seed: true, more: 0 },
  { name: 'browse', path: '/browse', seed: true, more: 0 },
  { name: 'subs', path: '/my-wallet/subscriptions', seed: true, more: 1 },
  { name: 'style', path: '/style', seed: true, more: 5 },
];
(async () => {
  const b = await launch();
  for (const [size, opts] of [['m', { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }], ['d', { viewport: { width: 1280, height: 860 }, deviceScaleFactor: 1.5 }]]) {
    for (const s of SCREENS) {
      if (ONLY && !ONLY.split(',').includes(s.name)) continue;
      const ctx = await b.newContext(opts);
      await ctx.route((u) => !u.toString().startsWith(H), (r) => r.abort());
      if (s.seed) await ctx.addInitScript((seed) => { localStorage.setItem('rp-my-wallet', JSON.stringify(seed)); localStorage.setItem('rp-my-wallet-asked', '1'); sessionStorage.setItem('rp-landed', '1'); }, SEED);
      const p = await ctx.newPage(); p.setDefaultTimeout(20000);
      const errs = []; p.on('pageerror', (e) => errs.push(String(e).slice(0, 140)));
      await p.goto(H + s.path, { waitUntil: 'networkidle' }); await p.waitForTimeout(2600);
      await p.screenshot({ path: `${OUT}/${size}-${s.name}.png` });
      for (let i = 1; i <= s.more; i++) { await p.evaluate((h) => scrollBy(0, h), size === 'm' ? 700 : 720); await p.waitForTimeout(700); await p.screenshot({ path: `${OUT}/${size}-${s.name}-${i + 1}.png` }); }
      const m = await p.evaluate(() => ({ sw: document.documentElement.scrollWidth - innerWidth, fonts: [...new Set([...document.querySelectorAll('h1, p, b, a, button')].slice(0, 200).map((e) => getComputedStyle(e).fontFamily.split(',')[0].replace(/"/g, '')))].join('|') }));
      console.log(size, s.name, 'sideways', m.sw, 'fonts', m.fonts, errs.length ? 'ERRORS ' + errs.join(' ; ') : '');
      await ctx.close();
    }
  }
  await b.close();
})();
