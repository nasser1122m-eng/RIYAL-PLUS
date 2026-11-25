const { launch, H } = require('../fx/lib.cjs');
(async () => {
  const b = await launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await ctx.route((u) => !u.toString().startsWith(H), (r) => r.abort());
  await ctx.addInitScript(() => { localStorage.setItem('rp-my-wallet', JSON.stringify({ ids: [42], plan: [], pref: 'best' })); localStorage.setItem('rp-my-wallet-asked', '1'); });
  const p = await ctx.newPage(); p.on('console', (m) => { if (/error/i.test(m.type())) console.log('console', m.text().slice(0, 200)); });
  await p.goto(H + '/', { waitUntil: 'networkidle' }); await p.waitForTimeout(2000);
  console.log('tab 1 opened / ->', await p.evaluate(() => location.pathname + ' visit=' + sessionStorage.getItem('rp-landed') + ' asked=' + localStorage.getItem('rp-my-wallet-asked')));
  await p.click('a.rp-shell-logo'); await p.waitForTimeout(1200);
  console.log('tab 1 logo ->', await p.evaluate(() => location.pathname + ' home=' + !!document.querySelector('.rp-home')));
  const t = await ctx.newPage();
  await t.goto(H + '/', { waitUntil: 'networkidle' }); await t.waitForTimeout(2000);
  console.log('tab 2 opened / ->', await t.evaluate(() => location.pathname + ' visit=' + sessionStorage.getItem('rp-landed')));
  const t3 = await ctx.newPage();
  await t3.goto(H + '/', { waitUntil: 'domcontentloaded' }); await t3.waitForTimeout(3000);
  console.log('tab 3 opened / (domcontentloaded) ->', await t3.evaluate(() => location.pathname + ' visit=' + sessionStorage.getItem('rp-landed')));
  await b.close();
})();
