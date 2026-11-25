const { launch, H } = require('../fx/lib.cjs');
(async () => { const b = await launch(); const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
  await ctx.addInitScript(() => { if (sessionStorage.getItem('s')) return; sessionStorage.setItem('s', '1'); localStorage.setItem('rp-my-wallet', JSON.stringify({ ids: [42], plan: [], pref: 'best' })); });
  const p = await ctx.newPage(); await p.goto(H + '/my-wallet', { waitUntil: 'networkidle' });
  await p.click('[data-testid=button-wallet-quick-cards-next]'); await p.waitForTimeout(300); await p.click('[data-testid=button-wallet-quick-total-8000]'); await p.waitForTimeout(300); await p.click('[data-testid=button-wallet-quick-done]'); await p.waitForTimeout(3500);
  await p.goto(H + '/my-wallet/spending', { waitUntil: 'networkidle' }); await p.waitForTimeout(2500);
  console.log(JSON.stringify(await p.evaluate(() => { const m = document.querySelector('.ws-row:not(.is-fine) .ws-meter'); const n = m.querySelector('.ws-meter-now'); const mr = m.getBoundingClientRect(), nr = n.getBoundingClientRect(); return { dir: getComputedStyle(m).direction, display: getComputedStyle(m).display, m: [Math.round(mr.left), Math.round(mr.right)], n: [Math.round(nr.left), Math.round(nr.right)] }; })));
  await b.close(); })();
