const { launch, H } = require('../fx/lib.cjs');
(async () => {
  const b = await launch(); const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }); await ctx.route((u) => !u.toString().startsWith(H), (r) => r.abort());
  const p = await ctx.newPage();
  const skel = (sel, depth) => p.evaluate(([sel, depth]) => { const e = document.querySelector(sel); if (!e) return 'NONE ' + sel; const walk = (n, d) => { if (d > depth) return ''; const kids = [...n.children].slice(0, 7).map((c) => walk(c, d + 1)).join(''); const t = n.children.length ? '' : (n.textContent || '').trim().slice(0, 24); return `${'  '.repeat(d)}<${n.tagName.toLowerCase()}${n.className && typeof n.className === 'string' ? '.' + n.className.trim().split(/\s+/).join('.') : ''}${n.dataset?.testid ? ' #' + n.dataset.testid : ''}> ${t}\n${kids}`; }; return walk(e, 0); }, [sel, depth]);
  const chain = (sel) => p.evaluate((sel) => { let e = document.querySelector(sel); const out = []; while (e && e !== document.body) { out.push(e.tagName.toLowerCase() + (typeof e.className === 'string' && e.className ? '.' + e.className.trim().split(/\s+/).slice(0, 4).join('.') : '')); e = e.parentElement; } return out.join(' < '); }, sel);
  await p.goto(H + '/my-wallet', { waitUntil: 'networkidle' }); await p.waitForTimeout(800);
  console.log('WALLET chain:', await chain('[data-testid=wallet-quick]'));
  console.log(await skel('main', 3));
  await p.goto(H + '/cards', { waitUntil: 'networkidle' }); await p.waitForTimeout(800);
  console.log('CARDS row:\n' + await skel('.rp-cards-page li, .rp-cards-page article', 5));
  await ctx.addInitScript(() => localStorage.setItem('rp-my-wallet', JSON.stringify({ ids: [42, 95], plan: [], pref: 'best' })));
  await p.goto(H + '/shops/noon', { waitUntil: 'networkidle' }); await p.waitForTimeout(800);
  console.log('SHOP chain:', await chain('[data-testid^=link-shop-go], a[href*="noon"][target]'));
  console.log(await skel('main', 4));
  await b.close();
})();
