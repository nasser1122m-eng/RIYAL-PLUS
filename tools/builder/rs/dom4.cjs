const { launch, H } = require('../fx/lib.cjs');
(async () => {
  const b = await launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await ctx.route((u) => !u.toString().startsWith(H), (r) => r.abort());
  const p = await ctx.newPage();
  await p.goto(H + '/robots.txt');
  await p.evaluate(() => { localStorage.setItem('rp-my-wallet', JSON.stringify({ ids: [42], plan: [], pref: 'best' })); localStorage.setItem('rp-my-wallet-asked', '1'); sessionStorage.setItem('rp-landed', '1'); });
  await p.goto(H + process.argv[2], { waitUntil: 'networkidle' }); await p.waitForTimeout(1800);
  // an outline of the page: tag.class for the first levels under main
  const r = await p.evaluate((depth) => { const out = []; const walk = (el, d) => { if (d > depth) return; for (const c of el.children) { if (['SVG', 'CANVAS', 'IMG', 'SCRIPT', 'STYLE'].includes(c.tagName.toUpperCase())) { out.push('  '.repeat(d) + c.tagName.toLowerCase()); continue; } const q = c.getBoundingClientRect(); out.push('  '.repeat(d) + c.tagName.toLowerCase() + (typeof c.className === 'string' && c.className ? '.' + c.className.trim().split(/\s+/).join('.') : '') + (c.dataset.testid ? ` [${c.dataset.testid}]` : '') + ` ${Math.round(q.width)}×${Math.round(q.height)}` + (c.children.length === 0 ? ' «' + (c.textContent || '').trim().slice(0, 28) + '»' : '')); walk(c, d + 1); } }; walk(document.querySelector('main'), 0); return out; }, Number(process.argv[3] || 4));
  console.log(r.join('\n'));
  await b.close();
})();
