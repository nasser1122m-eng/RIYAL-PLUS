// The home's hero while it waits, and when the estimate fails. node states.cjs <outdir>
const { launch, H } = require('../fx/lib.cjs');
const fs = require('fs');
const OUT = '/home/claude/w/shots/' + (process.argv[2] || 'states'); fs.mkdirSync(OUT, { recursive: true });
(async () => {
  const b = await launch();
  const mk = async () => { const ctx = await b.newContext({ viewport: { width: 390, height: 664 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }); return ctx; };
  // waiting: the two answers are held back
  let ctx = await mk();
  await ctx.route((u) => !u.toString().startsWith(H), (r) => r.abort());
  await ctx.route(/\/api\/(advisor\/estimate-curve|cards)/, async (r) => { await new Promise((ok) => setTimeout(ok, 6000)); r.continue().catch(() => {}); });
  let p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(String(e).slice(0, 120)));
  await p.goto(H + '/', { waitUntil: 'domcontentloaded' }); await p.waitForSelector('.sf-hero', { timeout: 15000 }); await p.waitForTimeout(1500);
  await p.screenshot({ path: `${OUT}/waiting.png` });
  console.log('waiting:', JSON.stringify(await p.evaluate(() => ({ fan: document.querySelector('.sf-fan')?.className, blanks: document.querySelectorAll('.sf-fan-blank').length, skel: !!document.querySelector('.sf-figure-wait'), range: !!document.querySelector('[data-testid=range-home-seal]'), cta: !!document.querySelector('[data-testid=link-home-my-wallet]') }))), errs.join(';'));
  await ctx.close();
  // failed: the estimate does not answer
  ctx = await mk();
  await ctx.route((u) => !u.toString().startsWith(H), (r) => r.abort());
  await ctx.route(/\/api\/advisor\/estimate-curve/, (r) => r.fulfill({ status: 500, body: '{}' }));
  p = await ctx.newPage();
  await p.goto(H + '/', { waitUntil: 'networkidle' }); await p.waitForTimeout(1500);
  await p.screenshot({ path: `${OUT}/failed.png` });
  console.log('failed:', JSON.stringify(await p.evaluate(() => ({ n: document.querySelector('.sf-fan')?.dataset.n, cards: document.querySelectorAll('.sf-fan-card').length, fig: !!document.querySelector('[data-testid=text-home-seal-back]'), range: !!document.querySelector('[data-testid=range-home-seal]'), cta: document.querySelector('[data-testid=link-home-my-wallet]')?.innerText, fine: !!document.querySelector('.sf-fine') }))));
  await ctx.close();
  // an older server: figures but no cards
  ctx = await mk();
  await ctx.route((u) => !u.toString().startsWith(H), (r) => r.abort());
  await ctx.route(/\/api\/advisor\/estimate-curve/, async (r) => { const j = await (await fetch('http://127.0.0.1:5188/api/advisor/estimate-curve')).json(); for (const pt of j.points) delete pt.cardIds; r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(j) }); });
  p = await ctx.newPage();
  await p.goto(H + '/', { waitUntil: 'networkidle' }); await p.waitForTimeout(1500);
  await p.screenshot({ path: `${OUT}/older-server.png` });
  console.log('older server:', JSON.stringify(await p.evaluate(() => ({ n: document.querySelector('.sf-fan')?.dataset.n, cards: document.querySelectorAll('.sf-fan-card').length, fig: document.querySelector('[data-testid=text-home-seal-back]')?.innerText.replace(/\s+/g, ' ') }))));
  await ctx.close();
  // less motion: the figure is there at once, nothing slides
  ctx = await b.newContext({ viewport: { width: 390, height: 664 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
  await ctx.route((u) => !u.toString().startsWith(H), (r) => r.abort());
  p = await ctx.newPage();
  await p.goto(H + '/', { waitUntil: 'networkidle' }); await p.waitForTimeout(300);
  console.log('less motion:', JSON.stringify(await p.evaluate(() => ({ fig: document.querySelector('[data-testid=text-home-seal-back]')?.innerText.replace(/\s+/g, ' '), cardTransition: getComputedStyle(document.querySelector('.sf-fan-card')).transitionDuration }))));
  await ctx.close();
  await b.close();
})();
