// «بدائل أرخص»: the pictures sent to Nasser. node altpics.cjs <outdir>
const { launch, H } = require('../fx/lib.cjs');
const fs = require('fs');
const OUT = '/home/claude/w/shots/' + (process.argv[2] || 'alt-pics');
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
  // 1. as it opens: nothing typed, the price list
  await under(p, T('subs-kinds')); await p.screenshot({ path: `${OUT}/1-opens.png` });
  // 2. cleaning help with his amount
  await p.fill(T('input-subs-bill-help'), '3000'); await p.fill(T('input-subs-bill-gym'), '400'); await p.waitForTimeout(300);
  await under(p, T('subs-bill-help'), 84); await p.screenshot({ path: `${OUT}/2-help.png` });
  await under(p, T('subs-alt-jl-4h'), 150); await p.screenshot({ path: `${OUT}/3-help-rows.png` });
  // 3. the gym
  await p.click(T('button-subs-fixes-gym')); await p.waitForTimeout(500);
  await under(p, T('subs-bill-gym'), 84); await p.screenshot({ path: `${OUT}/4-gym.png` });
  await under(p, T('subs-alt-gn-core'), 150); await p.screenshot({ path: `${OUT}/5-gym-rows.png` });
  await p.waitForSelector('[data-testid=subs-gym-offers] .ot-item', { timeout: 8000 }).catch(() => null);
  await under(p, T('subs-gym-offers'), 90); await p.waitForTimeout(600); await p.screenshot({ path: `${OUT}/6-gym-cards.png` });
  await ctx.close();
  // the computer
  const w = await mk(false);
  await w.p.fill(T('input-subs-bill-help'), '3000'); await w.p.fill(T('input-subs-bill-gym'), '400'); await w.p.waitForTimeout(300);
  await under(w.p, T('subs-kinds'), 90); await w.p.screenshot({ path: `${OUT}/wide-help.png` });
  await w.p.click(T('button-subs-fixes-gym')); await w.p.waitForTimeout(600);
  await w.p.waitForSelector('[data-testid=subs-gym-offers] .ot-item', { timeout: 8000 }).catch(() => null);
  await under(w.p, T('subs-kinds'), 90); await w.p.screenshot({ path: `${OUT}/wide-gym.png` });
  await under(w.p, T('subs-alt-gn-core'), 120); await w.p.screenshot({ path: `${OUT}/wide-gym-2.png` });
  await w.ctx.close();
  await b.close();
  console.log('done', fs.readdirSync(OUT).join(' '));
})();
