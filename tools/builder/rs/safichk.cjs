// «صافي» gate checks (the builder prompt's "الفحص قبل نزّل", the part that can be measured here):
//  1. home at 390×664: the figure, the slider and «احسب حصادي» are on the first screen, clear of the tab bar;
//  2. touch targets on the five screens (phone): nothing a finger presses is under 44 in either direction;
//  3. the home's events still go out (umami names and our own log);
//  4. the first screen's time on a mid phone: 4× slower processor, slow 4G (1.6 Mbps down, 150 ms), cold cache.
// node safichk.cjs [label]
const { launch, H } = require('../fx/lib.cjs');
const label = process.argv[2] || 'safi';
const W = { ids: [42], plan: [], pref: 'best' };
(async () => {
  const b = await launch();
  const out = []; let pass = 0, fail = 0;
  const ok = (name, cond, extra = '') => { cond ? pass++ : fail++; out.push(`${cond ? 'PASS' : 'FAIL'} ${name}${extra ? ' — ' + extra : ''}`); };
  const local = (ctx) => ctx.route((u) => !u.toString().startsWith(H), (r) => r.abort());

  // ---- 1 and 3: the first screen and the home's events
  {
    const ctx = await b.newContext({ viewport: { width: 390, height: 664 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
    await local(ctx);
    await ctx.addInitScript(() => { window.__ev = []; window.umami = { track: (n) => window.__ev.push(n) }; });
    const p = await ctx.newPage(); const own = [];
    p.on('request', (r) => { if (r.url().includes('/api/events') && r.method() === 'POST') { try { own.push(JSON.parse(r.postData()).name); } catch (e) { own.push('?'); } } });
    await p.goto(H + '/', { waitUntil: 'networkidle' });
    const figSel = '[data-testid=text-home-seal-back]';
    await p.waitForSelector(figSel, { timeout: 15000 }).catch(() => {});
    await p.waitForTimeout(1600);
    const r = await p.evaluate(() => {
      const box = (s) => { const e = document.querySelector(s); if (!e) return null; const q = e.getBoundingClientRect(); return { top: Math.round(q.top), bottom: Math.round(q.bottom), h: Math.round(q.height), w: Math.round(q.width) }; };
      const figB = document.querySelector('[data-testid=text-home-seal-back] b') || document.querySelector('[data-testid=text-home-seal-back]');
      return { vh: innerHeight, y: scrollY, sw: document.documentElement.scrollWidth, fig: box('[data-testid=text-home-seal-back] b') || box('[data-testid=text-home-seal-back]'), figSize: figB ? parseFloat(getComputedStyle(figB).fontSize) : 0, figText: figB ? figB.innerText : '', range: box('[data-testid=range-home-seal]'), cta: box('[data-testid=link-home-my-wallet]'), nav: box('.rp-mobile-nav') };
    });
    const floor = r.nav ? r.nav.top : r.vh;
    out.push(`  390×664: figure ${JSON.stringify(r.fig)} size ${r.figSize} «${r.figText}»; slider ${JSON.stringify(r.range)}; button ${JSON.stringify(r.cta)}; tab bar top ${r.nav ? r.nav.top : 'none'}; viewport ${r.vh}`);
    ok('home 390×664: the figure is on the first screen', !!r.fig && r.fig.top >= 0 && r.fig.bottom <= floor);
    ok('home 390×664: the slider is on the first screen', !!r.range && r.range.top >= 0 && r.range.bottom <= floor);
    ok('home 390×664: «احسب حصادي» is on the first screen, clear of the tab bar', !!r.cta && r.cta.top >= 0 && r.cta.bottom <= floor, r.cta ? `button ends at ${r.cta.bottom}, bar starts at ${floor}` : 'no button');
    ok('home 390×664: nothing scrolled, no sideways scroll', r.y === 0 && r.sw <= 390, `scrollWidth ${r.sw}`);
    ok('home: the figure is between 40 and 56 on a phone', r.figSize >= 40 && r.figSize <= 56, `${r.figSize}px`);
    ok('home: the main button is 52 high and as wide as the card', !!r.cta && r.cta.h >= 52 && r.cta.w >= 300, r.cta ? `${r.cta.w}×${r.cta.h}` : '');
    await p.screenshot({ path: `/home/claude/w/shots/${label}-chk-390x664.png` });
    // the slider's event, once
    const before = await p.locator(figSel).innerText();
    await p.locator('[data-testid=range-home-seal]').focus();
    for (let i = 0; i < 6; i++) await p.keyboard.press('ArrowRight');
    await p.waitForTimeout(500);
    const after = await p.locator(figSel).innerText();
    const ev = await p.evaluate(() => window.__ev);
    ok('home: the slider changes the figure', before !== after, `${before.replace(/\s+/g, ' ')} → ${after.replace(/\s+/g, ' ')}`);
    ok('home: «home_view» is sent', ev.includes('home_view'), ev.join(','));
    ok('home: «home_seal_slide» is sent once for a slide', ev.filter((n) => n === 'home_seal_slide').length === 1, ev.join(','));
    ok('own log: «visit_start» is sent', own.includes('visit_start'), own.join(','));
    await ctx.close();
  }

  // ---- 2: touch targets on the five screens (phone)
  {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
    await local(ctx);
    const p = await ctx.newPage();
    await p.goto(H + '/robots.txt');
    await p.evaluate((w) => { localStorage.setItem('rp-my-wallet', JSON.stringify(w)); localStorage.setItem('rp-my-wallet-asked', '1'); sessionStorage.setItem('rp-landed', '1'); }, W);
    const screens = [['home', '/'], ['harvest', '/harvest'], ['wallet', '/my-wallet'], ['offers', '/offers'], ['shops', '/shops'], ['subs', '/my-wallet/subscriptions'], ['browse', '/browse'], ['style', '/style']];
    const kinds = {};
    for (const [name, route] of screens) {
      await p.goto(H + route, { waitUntil: 'networkidle' }).catch(() => {});
      await p.waitForTimeout(1800);
      const total = await p.evaluate(() => document.documentElement.scrollHeight);
      for (let y = 0; y < Math.min(total, 9000); y += 700) { await p.evaluate((y) => scrollTo(0, y), y); await p.waitForTimeout(50); }
      await p.evaluate(() => scrollTo(0, 0)); await p.waitForTimeout(200);
      // every line that opens is opened, so what is inside it is measured too
      await p.evaluate(() => document.querySelectorAll('main details, footer details').forEach((d) => { d.open = true; })); await p.waitForTimeout(250);
      const r = await p.evaluate(() => {
        const small = {}; let seen = 0;
        const cls = (x) => x.tagName.toLowerCase() + (typeof x.className === 'string' && x.className.trim() ? '.' + x.className.trim().split(/\s+/).slice(0, 2).join('.') : '');
        for (const el of document.querySelectorAll('a[href], button, input:not([type=hidden]), select, textarea, summary, [role=button], [role=tab], [role=radio], [role=checkbox], [role=switch], label[for]')) {
          const cs = getComputedStyle(el); if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity === 0 || cs.pointerEvents === 'none') continue;
          if (el.closest('[aria-hidden="true"], [hidden], .sr-only, .k-sr')) continue;
          if (el.checkVisibility && !el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true, contentVisibilityAuto: true })) continue;
          let q = el.getBoundingClientRect(); if (q.width < 1 || q.height < 1) continue;
          // A label names another control: pressing it is pressing that control, which is measured by itself.
          if (el.tagName === 'LABEL') continue;
          // A field inside its label's box is pressed anywhere in that box.
          if (/^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName) && el.closest('label')) { const lq = el.closest('label').getBoundingClientRect(); if (lq.width * lq.height > q.width * q.height) q = lq; }
          // A link inside a running sentence is read, not aimed at: the size rule is for controls that stand alone.
          if (el.tagName === 'A' && cs.display === 'inline' && el.parentElement && /^(P|LI|SPAN|SMALL|DD|TD)$/.test(el.parentElement.tagName) && el.parentElement.innerText.trim().length > el.innerText.trim().length + 12) continue;
          // A label is as big as the control it names when it wraps or sits on it; measure the label's own row.
          seen++;
          // The pressable area: the element, or a pseudo-element that widens it (the kit's ::after hit area).
          let w = q.width, h = q.height;
          for (const ps of ['::before', '::after']) { const s = getComputedStyle(el, ps); if (s.content && s.content !== 'none' && s.position === 'absolute') { const ins = ['top', 'right', 'bottom', 'left'].map((k) => parseFloat(s[k])); if (ins.every((v) => !Number.isNaN(v))) { w = Math.max(w, q.width - ins[1] - ins[3]); h = Math.max(h, q.height - ins[0] - ins[2]); } } }
          if (w < 43.5 || h < 43.5) { const key = `${cls(el)} < ${el.parentElement ? cls(el.parentElement) : ''}`; const g = (small[key] = small[key] || { n: 0, w: Math.round(w), h: Math.round(h), text: (el.innerText || el.getAttribute('aria-label') || el.getAttribute('type') || '').trim().slice(0, 30) }); g.n++; }
        }
        return { seen, small };
      });
      out.push(`  touch ${name.padEnd(8)} ${route.padEnd(26)} controls ${String(r.seen).padEnd(4)} under 44: ${Object.keys(r.small).length}`);
      for (const [k, v] of Object.entries(r.small)) { const g = (kinds[k] = kinds[k] || { ...v, n: 0, on: [] }); g.n += v.n; g.on.push(name); }
    }
    for (const [k, v] of Object.entries(kinds)) out.push(`    ${String(v.w).padStart(3)}×${String(v.h).padEnd(3)} x${String(v.n).padEnd(3)} ${k} «${v.text}» @ ${v.on.join(',')}`);
    ok('touch: nothing a finger presses on the five screens is under 44', Object.keys(kinds).length === 0, `${Object.keys(kinds).length} kinds`);
    await ctx.close();
  }

  // ---- 4: the first screen's time on a mid phone (cold cache each run)
  {
    const runs = [];
    for (let i = 0; i < 5; i++) {
      const ctx = await b.newContext({ viewport: { width: 390, height: 664 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
      await local(ctx);
      const p = await ctx.newPage();
      const cdp = await ctx.newCDPSession(p);
      await cdp.send('Network.enable');
      await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
      await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (750 * 1024) / 8 });
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
      await p.addInitScript(() => {
        window.__lcp = 0; window.__fcp = 0; window.__lcpEl = '';
        new PerformanceObserver((l) => { for (const e of l.getEntries()) { window.__lcp = e.startTime; window.__lcpEl = (e.element ? e.element.tagName + '.' + String(e.element.className).split(' ')[0] : '') + ' ' + (e.element ? (e.element.innerText || '').slice(0, 24) : ''); } }).observe({ type: 'largest-contentful-paint', buffered: true });
        new PerformanceObserver((l) => { for (const e of l.getEntries()) if (e.name === 'first-contentful-paint') window.__fcp = e.startTime; }).observe({ type: 'paint', buffered: true });
      });
      const t0 = Date.now();
      await p.goto(H + '/', { waitUntil: 'load' });
      // the figure itself: when the yearly number is on screen
      await p.waitForSelector('[data-testid=text-home-seal-back]', { timeout: 30000 }).catch(() => {});
      const figAt = Date.now() - t0;
      await p.waitForTimeout(2500);
      const m = await p.evaluate(() => ({ lcp: Math.round(window.__lcp), fcp: Math.round(window.__fcp), el: window.__lcpEl, bytes: performance.getEntriesByType('resource').reduce((s, e) => s + (e.transferSize || 0), 0) + (performance.getEntriesByType('navigation')[0]?.transferSize || 0), n: performance.getEntriesByType('resource').length }));
      runs.push({ ...m, figAt });
      await ctx.close();
    }
    const med = (k) => runs.map((r) => r[k]).sort((a, c) => a - c)[Math.floor(runs.length / 2)];
    out.push(`  speed (4× slower processor, 1.6 Mbps, 150 ms, cold): first paint ${runs.map((r) => r.fcp).join('/')} ms; largest paint ${runs.map((r) => r.lcp).join('/')} ms; figure on screen ${runs.map((r) => r.figAt).join('/')} ms; transfer ${Math.round(med('bytes') / 1024)} KB in ${med('n')} files`);
    out.push(`  largest paint element: ${runs[0].el}`);
    out.push(`  MEDIAN first paint ${med('fcp')} ms · largest paint ${med('lcp')} ms · figure ${med('figAt')} ms`);
    ok('speed: the first screen paints in under 2.5 s on a mid phone (median of 5)', med('lcp') < 2500, `${med('lcp')} ms`);
  }

  await b.close();
  console.log(out.join('\n')); console.log(`\n${pass} pass, ${fail} fail`);
})();
