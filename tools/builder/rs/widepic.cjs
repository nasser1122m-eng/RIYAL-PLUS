const { launch, H } = require('../fx/lib.cjs');
const SEED = { example: false, plan: 'zain-250', needGb: 30, streams: { netflix: 'premium', disney: 'monthly', youtube: 'individual', thmanyah: 'premium', spotify: 'standard', 'ps-plus': 'extra', adobe: 'photoshop', 'microsoft-365': 'personal', 'amazon-prime': 'monthly', 'noon-one': 'monthly', icloud: '200gb' }, bills: { power: 300, water: 50, rent: 30000, gym: 129 } };
(async () => {
  const b = await launch();
  const ctx = await b.newContext({ viewport: { width: 1280, height: 860 }, deviceScaleFactor: 1.5 });
  await ctx.route((u) => !u.toString().startsWith(H), (r) => r.abort());
  await ctx.addInitScript((seed) => { if (!localStorage.getItem('rp-my-subs')) localStorage.setItem('rp-my-subs', JSON.stringify(seed)); }, SEED);
  const p = await ctx.newPage();
  await p.goto(H + '/my-wallet/subscriptions', { waitUntil: 'networkidle' }); await p.waitForTimeout(1800);
  await p.click('[data-testid=button-subs-kind-apps]'); await p.waitForTimeout(400);
  const before = await p.evaluate(() => { const s = document.querySelector('#wb-tips-t')?.closest('section'); const r = s?.getBoundingClientRect(); const cs = s ? getComputedStyle(s) : null; return { top: r && Math.round(r.top + scrollY), h: r && Math.round(r.height), opacity: cs?.opacity, transform: cs?.transform, cls: s?.className, anim: cs?.animationName, liOpacity: getComputedStyle(document.querySelector('[data-testid=subs-stream-tips] li')).opacity, total: document.documentElement.scrollHeight }; });
  console.log('before scroll', JSON.stringify(before));
  const total = await p.evaluate(() => document.documentElement.scrollHeight);
  for (let y = 0; y < total; y += 500) { await p.evaluate((y) => scrollTo(0, y), y); await p.waitForTimeout(120); }
  await p.evaluate(() => scrollTo(0, 0)); await p.waitForTimeout(500);
  await p.screenshot({ path: '/home/claude/w/shots/subs-pics/wide.png', fullPage: true });
  await b.close();
})();
