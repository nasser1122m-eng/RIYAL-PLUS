// «خفّض فواتيرك» by type: the pictures sent to Nasser. node subspics.cjs <outdir>
const { launch, H } = require('../fx/lib.cjs');
const fs = require('fs');
const OUT = '/home/claude/w/shots/' + (process.argv[2] || 'subs-pics');
fs.mkdirSync(OUT, { recursive: true });
const T = (id) => `[data-testid=${id}]`;
const SEED = { example: false, plan: 'zain-250', needGb: 30, streams: { netflix: 'premium', disney: 'monthly', youtube: 'individual', thmanyah: 'premium', spotify: 'standard', 'ps-plus': 'extra', adobe: 'photoshop', 'microsoft-365': 'personal', 'amazon-prime': 'monthly', 'noon-one': 'monthly', icloud: '200gb' }, bills: { power: 300, water: 50, rent: 30000, gym: 129 } };

(async () => {
  const b = await launch();
  const mk = async (phone, seed) => {
    const ctx = await b.newContext(phone ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1280, height: 860 }, deviceScaleFactor: 1.5 });
    await ctx.route((u) => !u.toString().startsWith(H), (r) => r.abort());
    if (seed) await ctx.addInitScript((seed) => { if (!localStorage.getItem('rp-my-subs')) localStorage.setItem('rp-my-subs', JSON.stringify(seed)); }, seed);
    const p = await ctx.newPage(); p.setDefaultTimeout(20000);
    await p.goto(H + '/my-wallet/subscriptions', { waitUntil: 'networkidle' }); await p.waitForTimeout(1800);
    return { ctx, p };
  };
  // Bring an element just under the site's top bar, as a thumb would.
  const under = async (p, sel, gap = 76) => { await p.evaluate(([sel, gap]) => { const e = document.querySelector(sel); scrollTo(0, e.getBoundingClientRect().top + scrollY - gap); }, [sel, gap]); await p.waitForTimeout(350); };
  const kind = async (p, id) => { await p.click(T(`button-subs-kind-${id}`)); await p.waitForTimeout(450); };

  // 1. a first-time visitor
  { const { ctx, p } = await mk(true, null); await p.screenshot({ path: `${OUT}/1-opens.png` }); await ctx.close(); }
  // 2..6 his own picks
  { const { ctx, p } = await mk(true, SEED);
    await p.screenshot({ path: `${OUT}/2-his-total.png` });
    await kind(p, 'video'); await under(p, T('subs-kinds')); await p.screenshot({ path: `${OUT}/3-video.png` });
    await kind(p, 'games'); await under(p, T('subs-kinds')); await p.screenshot({ path: `${OUT}/4-games.png` });
    await kind(p, 'bills'); await under(p, T('subs-kinds')); await p.screenshot({ path: `${OUT}/5-bills.png` });
    await under(p, '#wb-tips-t', 84); await p.screenshot({ path: `${OUT}/6-savings.png` });
    await ctx.close(); }
  // the computer
  { const { ctx, p } = await mk(false, SEED); await kind(p, 'apps'); await p.evaluate(() => scrollTo(0, 0)); await p.waitForTimeout(300); await p.screenshot({ path: `${OUT}/wide.png`, fullPage: true }); await ctx.close(); }
  await b.close();
  console.log('done', fs.readdirSync(OUT).join(' '));
})();
