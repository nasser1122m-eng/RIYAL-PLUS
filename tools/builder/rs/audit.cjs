// Pre-release sweep of the redesign: every public page, phone and computer.
// Reports page errors, sideways scroll, and text whose contrast with what is behind it is under 4.5:1.
// node audit.cjs [m|d|both] [routeFilter]
const { launch, H } = require('../fx/lib.cjs');
const fs = require('fs');
const STATIC = ['/', '/cards', '/banks', '/cards/compare', '/offers', '/shops', '/shops/noon', '/my-wallet', '/companies', '/search', '/search?q=%D8%A7%D9%84%D8%B1%D8%A7%D8%AC%D8%AD%D9%8A', '/calculators', '/best-card', '/wallet', '/rayyan', '/rewards', '/points', '/points/market', '/where-to-pay', '/current-card', '/travel', '/how-we-compare', '/market-index', '/about', '/contact', '/privacy', '/terms', '/learn', '/favorites', '/account', '/sign-in', '/investments', '/insurance', '/loans', '/business', '/compare', '/this-page-does-not-exist'];
const which = process.argv[2] || 'both'; const filter = process.argv[3];
const W = { ids: [42, 95], plan: [], pref: 'best' };
(async () => {
  const b = await launch(); const report = {}; const meta = [];
  const sizes = which === 'both' ? ['m', 'd'] : [which];
  for (const size of sizes) {
    const ctx = await b.newContext(size === 'm' ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : { viewport: { width: 1440, height: 900 } });
    await ctx.route((u) => !u.toString().startsWith(H), (r) => r.abort());
    const p = await ctx.newPage(); p.setDefaultTimeout(20000);
    let errs = []; p.on('pageerror', (e) => errs.push(String(e).slice(0, 140)));
    // dynamic pages, from the lists' own links
    const dyn = [];
    for (const [list, re] of [['/cards', /^\/cards\/(?!compare)[^/]+$/], ['/companies', /^\/companies\/[^/]+$/], ['/learn', /^\/learn\/[^/]+$/], ['/offers', /^\/offers\/(?!cashback)[^/]+$/], ['/market-index', /^\/market-index\/[^/]+$/], ['/insurance', /^\/insurance\/(?!compare)[^/]+$/], ['/loans', /^\/loans\/(?!compare)[^/]+$/], ['/investments', /^\/investments\/(?!compare)[^/]+$/]]) {
      await p.goto(H + list, { waitUntil: 'networkidle' }).catch(() => {}); await p.waitForTimeout(500);
      const hrefs = await p.evaluate(() => [...document.querySelectorAll('a[href^="/"]')].map((a) => a.getAttribute('href').split('?')[0]));
      const hit = hrefs.find((h) => re.test(h)); if (hit) dyn.push(hit);
    }
    const routes = [...STATIC, ...dyn].filter((r) => !filter || r.includes(filter));
    for (const withWallet of [false, true]) {
      for (const route of routes) {
        if (withWallet && !['/', '/my-wallet', '/shops', '/shops/noon', '/offers', '/cards', '/where-to-pay', '/wallet'].includes(route)) continue;
        errs = [];
        await p.goto(H + '/robots.txt').catch(() => {});
        await p.evaluate((w) => { try { if (w) localStorage.setItem('rp-my-wallet', JSON.stringify(w)); else localStorage.removeItem('rp-my-wallet'); } catch (e) {} }, withWallet ? W : null);
        await p.goto(H + route, { waitUntil: 'networkidle' }).catch((e) => errs.push('goto ' + e.message.slice(0, 60)));
        await p.waitForTimeout(900);
        const total = await p.evaluate(() => document.documentElement.scrollHeight);
        for (let y = 0; y < Math.min(total, 9000); y += 600) { await p.evaluate((y) => scrollTo(0, y), y); await p.waitForTimeout(60); }
        await p.evaluate(() => scrollTo(0, 0)); await p.waitForTimeout(250);
        const r = await p.evaluate(() => {
          const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
          const cv = document.createElement('canvas'); cv.width = cv.height = 1; const cx = cv.getContext('2d', { willReadFrequently: true }); const viaCanvas = (s) => { try { cx.clearRect(0, 0, 1, 1); cx.fillStyle = '#000'; cx.fillStyle = s; cx.fillRect(0, 0, 1, 1); const d = cx.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; } catch (e) { return null; } }; const parse = (s) => { const m = s.match(/^rgba?\(([^)]+)\)$/); if (!m) return /^(oklab|oklch|lab|lch|color)\(/.test(s) ? viaCanvas(s) : null; const a = m[1].split(/[,\s/]+/).filter(Boolean).map(Number); return [a[0], a[1], a[2], a[3] == null ? 1 : a[3]]; };
          const bad = {}; let seen = 0;
          const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
          let n; while ((n = walker.nextNode())) {
            const t = n.nodeValue.trim(); if (t.length < 2) continue; const el = n.parentElement; if (!el || el.closest('script,style,noscript,svg,[aria-hidden="true"],.sr-only,.k-sr,[hidden]')) continue;
            const cs = getComputedStyle(el); if (cs.visibility === 'hidden' || cs.display === 'none' || +cs.opacity === 0) continue;
            const rc = el.getBoundingClientRect(); if (rc.width < 2 || rc.height < 2) continue;
            const fg = parse(cs.color); if (!fg) continue;
            let bg = null, via = '', e = el, unknown = false;
            while (e && e !== document.documentElement) { const s = getComputedStyle(e); if (s.backgroundImage && s.backgroundImage !== 'none' && !/data:image\/svg/.test(s.backgroundImage)) { unknown = true; break; } const c = parse(s.backgroundColor); if (c && c[3] > 0.6) { bg = c; via = e.className && typeof e.className === 'string' ? e.className.split(/\s+/)[0] : e.tagName; break; } e = e.parentElement; }
            if (unknown) continue; if (!bg) bg = [238, 242, 233, 1];
            seen++;
            const f = fg[3] < 1 ? [0, 1, 2].map((i) => fg[i] * fg[3] + bg[i] * (1 - fg[3])) : fg;
            const L1 = lum(f), L2 = lum(bg); const ratio = (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05);
            if (ratio < 4.5) { const cls = (x) => x.tagName.toLowerCase() + (typeof x.className === 'string' && x.className.trim() ? '.' + x.className.trim().split(/\s+/).slice(0, 2).join('.') : ''); const key = `${cls(el)} < ${el.parentElement ? cls(el.parentElement) : ''} | fg ${f.map(Math.round).join(',')} on ${bg.slice(0, 3).join(',')} (${via})`; (bad[key] = bad[key] || { n: 0, ratio: +ratio.toFixed(2), text: t.slice(0, 30) }).n++; }
          }
          return { sw: document.documentElement.scrollWidth, vw: innerWidth, seen, bad, title: document.title.slice(0, 40), h1: (document.querySelector('h1')?.innerText || '').slice(0, 40) };
        });
        const name = `${size}${withWallet ? '+w' : ''} ${route}`;
        meta.push(`${name.padEnd(46)} sw ${r.sw}/${r.vw}${r.sw > r.vw ? ' SIDEWAYS' : ''} texts ${r.seen} low ${Object.keys(r.bad).length}${errs.length ? ' ERR ' + errs.join(' ; ') : ''} | ${r.h1}`);
        for (const [k, v] of Object.entries(r.bad)) { const g = (report[k] = report[k] || { n: 0, ratio: v.ratio, text: v.text, pages: new Set() }); g.n += v.n; g.pages.add(name); }
      }
    }
    await ctx.close();
  }
  await b.close();
  const lines = Object.entries(report).sort((a, b) => a[1].ratio - b[1].ratio).map(([k, v]) => `${String(v.ratio).padEnd(5)} x${String(v.n).padEnd(4)} ${k} «${v.text}» @ ${[...v.pages].slice(0, 3).join(', ')}${v.pages.size > 3 ? ` +${v.pages.size - 3}` : ''}`);
  fs.writeFileSync(__dirname + '/audit.out', meta.join('\n') + '\n\n' + lines.join('\n') + '\n');
  console.log(meta.length, 'pages;', lines.length, 'low-contrast kinds;', meta.filter((m) => /SIDEWAYS|ERR/.test(m)).length, 'pages with sideways scroll or errors');
})();
