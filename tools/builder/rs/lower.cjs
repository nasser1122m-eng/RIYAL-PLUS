// «محفظتي», lower part, at 390 px: sections 2 and 3 on one screen. node lower.cjs <outdir>
const { launch, H } = require('../fx/lib.cjs');
const OUT = '/home/claude/w/shots/' + (process.argv[2] || 'ord-x');
(async () => {
  const b = await launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await ctx.route((u) => !u.toString().startsWith(H), (r) => r.abort());
  await ctx.addInitScript((seed) => { if (sessionStorage.getItem('seeded')) return; sessionStorage.setItem('seeded', '1'); localStorage.setItem('rp-my-wallet', JSON.stringify(seed)); }, { ids: [42], plan: [], pref: 'best' });
  const p = await ctx.newPage(); p.setDefaultTimeout(20000);
  await p.goto(H + '/harvest', { waitUntil: 'networkidle' }); await p.waitForTimeout(600);
  for (let i = 0; i < 6; i++) { const next = p.locator('[data-testid=button-wallet-quick-compare-all], [data-testid=button-wallet-quick-none], [data-testid=button-wallet-quick-cards-next]:not([disabled]), [data-testid=button-wallet-quick-total-8000], [data-testid=button-wallet-quick-done]'); if (!(await next.count())) break; await next.first().click(); await p.waitForTimeout(500); if (await p.locator('[data-testid=harvest]').count()) break; }
  await p.waitForTimeout(3500);
  await p.click('[data-testid=link-tab-wallet]'); await p.waitForTimeout(3500);
  const y = await p.evaluate(() => { const h = [...document.querySelectorAll('main h2')].find((e) => /بطاقتك الحين|بطاقاتك الحين/.test(e.textContent)); return h ? h.getBoundingClientRect().top + scrollY - 84 : 900; });
  await p.evaluate((y) => scrollTo(0, y), y); await p.waitForTimeout(700);
  await p.screenshot({ path: `${OUT}/wallet-lower.png` });
  console.log('lower at', Math.round(y));
  await b.close();
})();
