// «فواتير البيت»: the pictures sent to Nasser. node hbpics.cjs <outdir>
const { launch, H } = require('../fx/lib.cjs');
const fs = require('fs');
const OUT = '/home/claude/w/shots/' + (process.argv[2] || 'hb-pics');
fs.mkdirSync(OUT, { recursive: true });
const T = (id) => `[data-testid=${id}]`;
(async () => {
  const b = await launch();
  const mk = async (phone) => {
    const ctx = await b.newContext(phone ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1280, height: 860 }, deviceScaleFactor: 1.5 });
    await ctx.route((u) => !u.toString().startsWith(H), (r) => r.abort());
    const p = await ctx.newPage(); p.setDefaultTimeout(20000);
    await p.goto(H + '/my-wallet/subscriptions', { waitUntil: 'networkidle' }); await p.waitForTimeout(1800);
    await p.click(T('button-subs-kind-bills')); await p.waitForTimeout(400);
    return { ctx, p };
  };
  const under = async (p, sel, gap = 76) => { await p.evaluate(([sel, gap]) => { const e = document.querySelector(sel); scrollTo(0, e.getBoundingClientRect().top + scrollY - gap); }, [sel, gap]); await p.waitForTimeout(350); };
  const { ctx, p } = await mk(true);
  await under(p, T('subs-kinds')); await p.screenshot({ path: `${OUT}/1-opens.png` });
  await p.fill(T('input-subs-bill-power'), '300'); await p.fill(T('input-subs-bill-water'), '150'); await p.fill(T('input-subs-bill-help'), '1800'); await p.fill(T('input-subs-bill-rent'), '30000'); await p.waitForTimeout(300);
  await under(p, T('subs-bill-power'), 84); await p.screenshot({ path: `${OUT}/2-power.png` });
  await under(p, T('subs-fix-power-ac'), 84); await p.screenshot({ path: `${OUT}/3-power-ways.png` });
  await p.click(T('button-subs-fixes-water')); await p.waitForTimeout(300); await under(p, T('subs-bill-water'), 84); await p.screenshot({ path: `${OUT}/4-water.png` });
  await p.click(T('button-subs-fixes-help')); await p.waitForTimeout(300); await under(p, T('subs-bill-help'), 84); await p.screenshot({ path: `${OUT}/5-help.png` });
  await p.click(T('button-subs-fixes-rent')); await p.waitForTimeout(300); await under(p, T('subs-bill-rent'), 84); await p.screenshot({ path: `${OUT}/6-rent.png` });
  await ctx.close();
  // the computer
  const w = await mk(false);
  await w.p.fill(T('input-subs-bill-power'), '300'); await w.p.fill(T('input-subs-bill-water'), '150'); await w.p.fill(T('input-subs-bill-help'), '1800'); await w.p.fill(T('input-subs-bill-rent'), '30000'); await w.p.waitForTimeout(300);
  const total = await w.p.evaluate(() => document.documentElement.scrollHeight);
  for (let y = 0; y < total; y += 500) { await w.p.evaluate((y) => scrollTo(0, y), y); await w.p.waitForTimeout(120); }
  await w.p.evaluate(() => scrollTo(0, 0)); await w.p.waitForTimeout(500);
  await w.p.screenshot({ path: `${OUT}/wide.png`, fullPage: true });
  await w.ctx.close();
  await b.close();
  console.log('done', fs.readdirSync(OUT).join(' '));
})();
