// The visible words of a page, for a visitor with a small saved wallet (a private test browser, not Nasser's).
// node text.cjs <route> [maxChars] [w]
const { launch, H } = require('../fx/lib.cjs');
(async () => {
  const [route, max, w] = process.argv.slice(2);
  const b = await launch();
  const ctx = await b.newContext({ viewport: { width: +(w || 390), height: 844 }, isMobile: !w, hasTouch: !w });
  await ctx.route((u) => !u.toString().startsWith(H), (r) => r.abort());
  await ctx.addInitScript(() => { try { if (!localStorage.getItem('rp-my-wallet')) { localStorage.setItem('rp-my-wallet', JSON.stringify({ ids: [42], plan: [], pref: 'best' })); localStorage.setItem('rp-my-wallet-asked', '1'); } sessionStorage.setItem('rp-landed', '1'); } catch (e) {} });
  const p = await ctx.newPage();
  await p.goto(H + route, { waitUntil: 'networkidle' }).catch(() => {}); await p.waitForTimeout(2500);
  const t = await p.evaluate(() => document.querySelector('main') ? document.querySelector('main').innerText : document.body.innerText);
  console.log(t.replace(/\n{2,}/g, '\n').slice(0, +(max || 2500)));
  await b.close();
})();
