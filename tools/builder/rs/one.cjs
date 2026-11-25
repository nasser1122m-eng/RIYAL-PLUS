// node one.cjs <w> <h> <out.png> [dsf] [fullPage]
const { launch, H } = require('../fx/lib.cjs');
(async () => {
  const [w, h, out, dsf, full] = process.argv.slice(2);
  const b = await launch();
  const ctx = await b.newContext({ viewport: { width: +w, height: +h }, deviceScaleFactor: +(dsf || 1) });
  await ctx.route((u) => !u.toString().startsWith(H), (r) => r.abort());
  const p = await ctx.newPage();
  await p.goto(H + '/', { waitUntil: 'networkidle' }); await p.waitForSelector('[data-testid=text-home-seal-back]'); await p.waitForTimeout(2200);
  if (full) { const t = await p.evaluate(() => document.documentElement.scrollHeight); for (let y = 0; y < t; y += 500) { await p.evaluate((y) => scrollTo(0, y), y); await p.waitForTimeout(200); } await p.evaluate(() => scrollTo(0, 0)); await p.waitForTimeout(500); }
  await p.screenshot({ path: out, fullPage: !!full });
  await b.close();
})();
