// Riyal+ loop-1 design checks (Head of Design's brief §6), at 390×664 on every loop-1 screen:
//  1. contrast ≥ 4.5:1 for all text;  2. at most 7 font sizes (first screen, and the page's main content);
//  3. buttons are pills, none #0B3D2E;  4. green only on money back, red only on warnings (listed for review), no lime;
//  5. nothing covered by fixed bars (the page's end sits above them; at most one floating element);
//  6. screenshots, and greyscale ones of the result and the store page;
//  7. (18 Nov 2026, Design addendum §1) the result's three states, each in colour and greyscale: the headline figure on
//     the first screen, and no red on the result. Which state shows depends on the cards checked in /admin/card-checks
//     (all checked: «يفوتك» or «بطاقاتك ممتازة لصرفك»; otherwise the total first, marked «-estimate» in the name).
// Run against a local server: BASE_URL=http://localhost:5188 node artifacts/qaren/scripts/design-check.cjs
// (needs Playwright with Chromium). Screenshots and report.json go to OUT_DIR (default ./design-check-out).
const { chromium } = require('playwright');
const H = process.env.BASE_URL || 'http://localhost:5188';
const out = (process.env.OUT_DIR || './design-check-out').replace(/\/?$/, '/');
const launch = () => chromium.launch();
require('fs').mkdirSync(out, { recursive: true });

const audit = () => {
  const parse = (c) => { const m = c && c.match(/rgba?\(([^)]+)\)/); if (!m) return null; const v = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); return { r: v[0], g: v[1], b: v[2], a: v[3] == null ? 1 : v[3] }; };
  const lum = ({ r, g, b }) => { const f = (x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const blend = (fg, bg) => ({ r: fg.r * fg.a + bg.r * (1 - fg.a), g: fg.g * fg.a + bg.g * (1 - fg.a), b: fg.b * fg.a + bg.b * (1 - fg.a), a: 1 });
  const bgOf = (el) => { const stack = []; let e = el; while (e) { const cs = getComputedStyle(e); const c = parse(cs.backgroundColor); if (cs.backgroundImage && cs.backgroundImage !== 'none' && !/url\(/.test(cs.backgroundImage)) { const m = cs.backgroundImage.match(/rgba?\([^)]+\)/); if (m) stack.push(parse(m[0])); } if (c && c.a > 0) stack.push(c); if (c && c.a >= 1) break; e = e.parentElement; } let bg = { r: 255, g: 255, b: 255, a: 1 }; for (let i = stack.length - 1; i >= 0; i--) bg = blend(stack[i], bg); return bg; };
  const hex = (c) => '#' + [c.r, c.g, c.b].map((x) => Math.round(x).toString(16).padStart(2, '0')).join('').toUpperCase();
  const visible = (el) => { const cs = getComputedStyle(el); if (cs.visibility === 'hidden' || +cs.opacity === 0 || cs.display === 'none') return false; const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && (el.offsetParent || cs.position === 'fixed'); };
  const textOf = (el) => [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent.trim()).join(' ').trim();
  const inChrome = (el) => el.closest('header.rp-site-header, .rp-mobile-nav, footer, [data-rp-chrome]') != null;
  const limes = []; const lowContrast = []; const sizesAll = new Set(); const sizesFirst = new Set(); const greens = []; const reds = []; const badButtons = [];
  const H0 = innerHeight;
  for (const el of document.querySelectorAll('body *')) {
    if (!visible(el)) continue;
    const cs = getComputedStyle(el);
    const t = textOf(el);
    const r = el.getBoundingClientRect();
    if (t) {
      const fg = parse(cs.color); if (!fg) continue;
      const bg = bgOf(el); const f = blend(fg, bg);
      const L1 = lum(f), L2 = lum(bg); const ratio = (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05);
      if (ratio < 4.5) lowContrast.push(`${ratio.toFixed(2)} ${hex(f)} on ${hex(bg)} ${cs.fontSize} «${t.slice(0, 36)}»`);
      if (!inChrome(el)) { sizesAll.add(cs.fontSize); if (r.top < H0 && r.bottom > 0) sizesFirst.add(cs.fontSize); }
      const c = hex(f);
      if (c === '#0A7A50' || c === '#7EE8B8') greens.push(`${c} «${(el.innerText || t).trim().replace(/\s+/g, ' ').slice(0, 44)}»`);
      if (c === '#B3261E') reds.push(`«${t.slice(0, 40)}»`);
      if (c === '#D8EC74') limes.push(`text «${t.slice(0, 30)}»`);
    }
    // Choice tiles (banks, amounts) and the explore tiles are tiles, with tile corners by the brief; the rest are buttons.
    { const bgc0 = parse(cs.backgroundColor); if (bgc0 && bgc0.a > 0 && hex(bgc0) === '#D8EC74') limes.push(`background «${(el.innerText || '').trim().slice(0, 30)}»`); }
    const isButton = el.matches('button, a.k-btn, a.btn-primary, a.btn-outline, a.btn-secondary, [role=button], a.sh-go-btn, a.mw-tile-apply') && !el.matches('.k-tile, .mw-tile2, [data-testid^=wallet-tile-], .k-link, .mw-link, summary');
    if (isButton) {
      const bgc = parse(cs.backgroundColor); const filled = bgc && bgc.a > 0 && !(bgc.r === 255 && bgc.g === 255 && bgc.b === 255 && false);
      const bordered = parseFloat(cs.borderTopWidth) > 0 || /inset/.test(cs.boxShadow);
      const radius = parseFloat(cs.borderTopLeftRadius) || 0;
      if ((filled || bordered) && r.height > 0 && radius + 1 < r.height / 2) badButtons.push(`${Math.round(radius)}px on ${Math.round(r.height)}px «${(el.innerText || el.getAttribute('aria-label') || '').trim().slice(0, 30)}»`);
      if (bgc && hex(bgc) === '#0B3D2E') badButtons.push(`#0B3D2E «${(el.innerText || '').trim().slice(0, 30)}»`);
    }
  }
  return { limes: [...new Set(limes)], lowContrast: [...new Set(lowContrast)], sizesFirst: [...sizesFirst].sort((a, b) => parseFloat(a) - parseFloat(b)), sizesAll: [...sizesAll].sort((a, b) => parseFloat(a) - parseFloat(b)), greens: [...new Set(greens)], reds: [...new Set(reds)], badButtons: [...new Set(badButtons)] };
};

// The page's end must sit above the fixed bars at the bottom: scroll to the end, compare.
const coverage = () => {
  const fixed = [...document.querySelectorAll('body *')].filter((el) => { const cs = getComputedStyle(el); if (cs.position !== 'fixed' || cs.display === 'none' || cs.visibility === 'hidden') return false; const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.bottom >= innerHeight - 1 && r.top > innerHeight / 2; });
  const barTop = fixed.length ? Math.min(...fixed.map((el) => el.getBoundingClientRect().top)) : innerHeight;
  let last = null; let lastBottom = -1;
  const inFixed = (el) => { for (let e = el; e; e = e.parentElement) if (getComputedStyle(e).position === 'fixed') return true; return false; };
  for (const el of document.querySelectorAll('body *')) {
    if (inFixed(el)) continue;
    const cs = getComputedStyle(el); if (cs.display === 'none' || cs.visibility === 'hidden') continue;
    const t = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent.trim()).join('').trim();
    if (!t && !el.matches('a, button, input, img')) continue;
    const r = el.getBoundingClientRect(); if (!r.width || !r.height) continue;
    if (r.bottom > lastBottom) { lastBottom = r.bottom; last = (t || el.tagName).slice(0, 30); }
  }
  // Floating elements: anything fixed near the bottom that is not a bar (the menu or a page's action bar).
  const floating = [...document.querySelectorAll('body *')].filter((el) => { const cs = getComputedStyle(el); if (cs.position !== 'fixed' || cs.display === 'none' || cs.visibility === 'hidden') return false; const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.top > innerHeight / 2 && !el.matches('.rp-mobile-nav, .k-bar'); }).length;
  return { barTop: Math.round(barTop), lastBottom: Math.round(lastBottom), last, ok: lastBottom <= barTop + 0.5, bars: fixed.map((el) => (el.className.toString() || el.tagName).slice(0, 30)), floating };
};

(async () => {
  const b = await launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 664 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const p = await ctx.newPage(); p.setDefaultTimeout(15000);
  const report = [];
  const check = async (name, { grey = false, shot = true } = {}) => {
    await p.waitForTimeout(600);
    await p.evaluate(() => scrollTo(0, 0)); await p.waitForTimeout(300);
    const a = await p.evaluate(audit);
    if (shot) await p.screenshot({ path: `${out}${name}.png` });
    if (grey) { await p.addStyleTag({ content: 'html{filter:grayscale(1)}' }); await p.screenshot({ path: `${out}${name}-grey.png` }); await p.evaluate(() => { const s = [...document.querySelectorAll('style')].pop(); if (s && s.textContent.includes('grayscale')) s.remove(); }); }
    await p.evaluate(() => scrollTo(0, document.documentElement.scrollHeight)); await p.waitForTimeout(500);
    const c = await p.evaluate(coverage);
    await p.evaluate(() => scrollTo(0, 0));
    report.push({ name, ...a, cover: c });
    const flag = (ok) => (ok ? 'ok  ' : 'FAIL');
    console.log(`\n== ${name}`);
    console.log(`  ${flag(a.lowContrast.length === 0)} contrast ≥ 4.5${a.lowContrast.length ? ': ' + a.lowContrast.slice(0, 6).join(' | ') : ''}`);
    console.log(`  ${flag(a.sizesFirst.length <= 7)} sizes on the first screen: ${a.sizesFirst.length} (${a.sizesFirst.join(' ')}); whole main content: ${a.sizesAll.length} (${a.sizesAll.join(' ')})`);
    console.log(`  ${flag(a.badButtons.length === 0)} buttons are pills, no #0B3D2E${a.badButtons.length ? ': ' + a.badButtons.slice(0, 6).join(' | ') : ''}`);
    console.log(`  ${flag(c.ok && c.floating <= 1)} page ends above the bars (last «${c.last}» at ${c.lastBottom}, bars from ${c.barTop}; floating: ${c.floating})`);
    console.log(`  green (${a.greens.length}): ${a.greens.slice(0, 12).join(' | ')}`);
    console.log(`  red (${a.reds.length}): ${a.reds.join(' | ')}`);
    console.log(`  ${flag(a.limes.length === 0)} no lime${a.limes.length ? ': ' + a.limes.slice(0, 6).join(' | ') : ''}`);
  };

  // A new visitor: the 30-second entry, one screen per question.
  await p.goto(H + '/my-wallet', { waitUntil: 'networkidle' }); await p.evaluate(() => localStorage.clear()); await p.reload({ waitUntil: 'networkidle' });
  await check('1-q1');
  await p.locator('[data-testid="button-wallet-quick-bank-alrajhi"]').click(); await p.locator('.k-check').nth(0).click(); await p.locator('.k-check').nth(1).click();
  await check('1-q1-picked', { shot: true });
  await p.locator('[data-testid="button-wallet-quick-cards-next"]').click();
  await check('1-q2');
  await p.locator('[data-testid="button-wallet-quick-total-8000"]').click();
  await p.locator('[data-testid="button-wallet-quick-kind-dining"]').click();
  await check('1-q3');
  await p.locator('[data-testid="button-wallet-quick-done"]').click();
  await p.locator('h1:has-text("محفظتك جاهزة")').waitFor({ timeout: 20000 }).catch(() => {});
  await p.waitForTimeout(2500);
  await check('2-result', { grey: true });
  // Each part under the result (the explore tiles), as a visitor opens them.
  for (const t of ['pay', 'offers', 'perks', 'sum']) {
    await p.locator(`[data-testid=wallet-tile-${t}]`).click().catch(() => {}); await p.waitForTimeout(700);
    const a = await p.evaluate(audit);
    console.log(`\n== 2-result part «${t}»`);
    console.log(`  ${a.lowContrast.length ? 'FAIL' : 'ok  '} contrast ≥ 4.5${a.lowContrast.length ? ': ' + a.lowContrast.slice(0, 6).join(' | ') : ''}`);
    console.log(`  ${a.badButtons.length ? 'FAIL' : 'ok  '} buttons are pills${a.badButtons.length ? ': ' + a.badButtons.slice(0, 6).join(' | ') : ''}`);
    console.log(`  sizes in main: ${a.sizesAll.length} (${a.sizesAll.join(' ')})`);
    console.log(`  green: ${a.greens.slice(0, 10).join(' | ')}`);
  }
  await p.evaluate(() => scrollTo(0, 0));
  // The detailed questions (from «عدّل الأرقام»): the first question and the confirm screen.
  await p.locator('[data-testid="button-wallet-estimate-edit"]').click(); await p.waitForTimeout(800);
  await check('1-detailed-first');
  for (let i = 0; i < 14; i++) {
    const btns = await p.locator('main button:visible').allInnerTexts();
    if (await p.locator('main h2:has-text("كل شي جاهز"), main h3:has-text("كل شي جاهز")').count()) break;
    if (btns.some((t) => /هندس محفظتي/.test(t.trim()))) break;
    const pick = ['التالي', 'ما أدري', 'الأعلى قيمة', 'لا، ما عندي'].find((w) => btns.some((t) => t.includes(w)));
    if (!pick) break;
    await p.locator('main button:visible', { hasText: pick }).first().click(); await p.waitForTimeout(400);
  }
  await check('1-detailed-confirm');
  await p.locator('main button:visible', { hasText: 'صمّم محفظتي' }).first().click().catch(() => {});
  await p.waitForTimeout(4000);
  // The store page with the wallet, and the returning home.
  await p.goto(H + '/shops/goldenscent', { waitUntil: 'networkidle' }); await p.waitForTimeout(3000);
  await check('3-store-wallet', { grey: true });
  await p.goto(H + '/', { waitUntil: 'networkidle' }); await p.waitForTimeout(3500);
  await check('4-member-home');
  // The result's three states (Design addendum §1), built from the server's own suggestion so they work on any data:
  // no cards (C); one card of the suggested wallet (the rest is the gap); the whole suggested wallet held (no gap).
  const api = await p.evaluate(async () => (await fetch('/api/advisor/holdings', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ cardIds: [], monthlyTotal: 8000 }) })).json());
  const sugIds = (api.suggested && api.suggested.cardIds) || [];
  for (const [name, ids] of [['5-state-none', []], ['5-state-gap', sugIds.slice(0, 1)], ['5-state-fine', sugIds]]) {
    await p.evaluate((ids) => { localStorage.setItem('rp-my-wallet', JSON.stringify({ ids, plan: [], total: 8000, amounts: {}, pref: 'best' })); localStorage.setItem('rp-my-wallet-asked', '1'); localStorage.removeItem('rp-my-wallet-estimate'); }, ids);
    await p.goto(H + '/my-wallet', { waitUntil: 'networkidle' }); await p.waitForTimeout(3000);
    const st = await p.evaluate(() => { const f = document.querySelector('[data-testid="text-wallet-gap"], [data-testid="text-wallet-net"]'); const r = f && f.getBoundingClientRect(); return { state: document.querySelector('[data-testid="wallet-result"]')?.getAttribute('data-state'), figure: f && f.textContent, onFirst: r ? r.bottom <= innerHeight : false }; });
    await check(`${name}-${st.state}`, { grey: true });
    const last = report[report.length - 1];
    last.headlineOnFirstScreen = st.onFirst;
    console.log(`  ${st.onFirst ? 'ok  ' : 'FAIL'} the headline figure (${st.figure}) is on the first screen`);
    console.log(`  ${last.reds.length === 0 ? 'ok  ' : 'FAIL'} no red on the result`);
  }
  // A visitor without a wallet on a store page.
  await p.evaluate(() => localStorage.clear());
  await p.goto(H + '/shops/noon', { waitUntil: 'networkidle' }); await p.waitForTimeout(2500);
  await check('3-store-no-wallet');
  require('fs').writeFileSync(out + 'report.json', JSON.stringify(report, null, 1));
  await b.close();
})();
