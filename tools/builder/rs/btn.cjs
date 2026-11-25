const { launch, H } = require('../fx/lib.cjs');
(async () => { const b = await launch(); const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }); await ctx.route((u) => !u.toString().startsWith(H), (r) => r.abort()); const p = await ctx.newPage();
  const seen = {};
  for (const route of ['/cards/alrajhi-signature-cashback-plus', '/rayyan', '/cards/compare', '/rewards', '/learn/choose-cashback-card', '/cards', '/', '/shops/noon', '/offers', '/calculators', '/how-we-compare', '/contact', '/search']) {
    await p.goto(H + route, { waitUntil: 'networkidle' }).catch(() => {}); await p.waitForTimeout(700);
    const r = await p.evaluate(() => { const out = []; for (const e of document.querySelectorAll('a, button')) { const s = getComputedStyle(e); const m = s.backgroundColor.match(/rgba?\((\d+), (\d+), (\d+)(?:, ([\d.]+))?/); if (!m || (m[4] != null && +m[4] < 0.6)) continue; const [r, g, b2] = [+m[1], +m[2], +m[3]]; const rc = e.getBoundingClientRect(); if (rc.width < 40 || rc.height < 24) continue; if (g > r + 25 && g > b2 + 10 && g < 170) out.push((typeof e.className === 'string' ? e.className.trim().split(/\s+/).slice(0, 4).join('.') : '') + ' | ' + s.backgroundColor + ' | ' + (e.innerText || '').trim().slice(0, 18)); } return out; });
    for (const x of r) seen[x] = (seen[x] || 0) + 1, (seen[x + '@'] = route);
  }
  for (const [k, v] of Object.entries(seen)) if (!k.endsWith('@')) console.log(v, k, seen[k + '@']);
  await b.close(); })();
