const { launch, H } = require('../fx/lib.cjs');
(async () => { const b = await launch();
  for (const [n, o] of [['m', { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }], ['d', { viewport: { width: 1440, height: 900 } }]]) {
    const ctx = await b.newContext(o); await ctx.route((u) => !u.toString().startsWith(H), (r) => r.abort()); const p = await ctx.newPage();
    await p.goto(H + '/', { waitUntil: 'networkidle' }); await p.waitForTimeout(1500);
    await p.evaluate(() => document.querySelector('[data-testid=home-agent]').scrollIntoView({ block: 'center' })); await p.waitForTimeout(900);
    await p.screenshot({ path: `/home/claude/w/shots/demo-site/teaser-${n}.png` });
    const m = await p.evaluate(() => ({ sw: document.documentElement.scrollWidth, vw: innerWidth, nav: [...document.querySelectorAll('.rp-mobile-nav a')].map((a) => a.innerText.trim()), head: [...document.querySelectorAll('.rp-shell-header a, .rp-shell-header button')].map((a) => a.innerText.trim()).filter(Boolean).slice(0, 8) }));
    console.log(n, JSON.stringify(m));
    await p.click('[data-testid=link-home-agent]'); await p.waitForSelector('[data-testid=demo-start]'); console.log(n, 'teaser opens', await p.evaluate(() => location.pathname));
    await ctx.close(); }
  await b.close(); })();
