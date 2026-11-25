const { launch, H } = require('../fx/lib.cjs');
(async () => {
  const b = await launch(); const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }); await ctx.route((u) => !u.toString().startsWith(H), (r) => r.abort());
  await ctx.addInitScript(() => localStorage.setItem('rp-my-wallet', JSON.stringify({ ids: [42, 95], plan: [], pref: 'best' })));
  const p = await ctx.newPage();
  const skel = (sel, depth) => p.evaluate(([sel, depth]) => { const e = document.querySelector(sel); if (!e) return 'NONE ' + sel; const walk = (n, d) => { if (d > depth) return ''; const kids = [...n.children].slice(0, 8).map((c) => walk(c, d + 1)).join(''); const t = n.children.length ? '' : (n.textContent || '').trim().slice(0, 28); return `${'  '.repeat(d)}<${n.tagName.toLowerCase()}${n.className && typeof n.className === 'string' ? '.' + n.className.trim().split(/\s+/).join('.') : ''}${n.dataset?.testid ? ' #' + n.dataset.testid : ''}> ${t}\n${kids}`; }; return walk(e, 0); }, [sel, depth]);
  await p.goto(H + (process.argv[2] || '/shops/noon'), { waitUntil: 'networkidle' }); await p.waitForTimeout(900);
  console.log(await skel(process.argv[3] || '[data-testid=store-your-best]', +(process.argv[4] || 5)));
  await b.close();
})();
