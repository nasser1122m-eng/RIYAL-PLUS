// The pictures a page shows: src, drawn size, and the nearest words. node imgs.cjs <route> [n]
const { launch, H } = require('../fx/lib.cjs');
(async () => {
  const [route, n] = process.argv.slice(2);
  const b = await launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await ctx.route((u) => !u.toString().startsWith(H), (r) => r.abort());
  await ctx.addInitScript(() => { try { localStorage.setItem('rp-my-wallet', JSON.stringify({ ids: [42], plan: [], pref: 'best' })); localStorage.setItem('rp-my-wallet-asked', '1'); sessionStorage.setItem('rp-landed', '1'); } catch (e) {} });
  const p = await ctx.newPage();
  await p.goto(H + route, { waitUntil: 'networkidle' }).catch(() => {}); await p.waitForTimeout(2500);
  const r = await p.evaluate((n) => [...document.querySelectorAll('main img')].slice(0, n).map((e) => { const q = e.getBoundingClientRect(); const row = e.closest('a, li, article, .k-cardrow') || e.parentElement; return `${e.getAttribute('src')}  ${Math.round(q.width)}x${Math.round(q.height)}  natural ${e.naturalWidth}x${e.naturalHeight}  «${(row.innerText || '').replace(/\s+/g, ' ').slice(0, 50)}»`; }), +(n || 12));
  console.log(r.join('\n'));
  await b.close();
})();
