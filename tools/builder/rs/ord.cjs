// Site order (20 Nov 2026): the brief's «Done means» at 390 px, with screenshots. node ord.cjs <outdir> [demo]
const { launch, H } = require('../fx/lib.cjs');
const fs = require('fs');
const OUT = '/home/claude/w/shots/' + (process.argv[2] || 'ord-x');
fs.mkdirSync(OUT, { recursive: true });
let bad = 0;
const ok = (name, pass, extra = '') => { if (!pass) bad++; console.log((pass ? 'ok   ' : 'FAIL ') + name + (extra ? '  ' + extra : '')); };
const TABS = 'حصادي|محفظتي|تصفّح';
(async () => {
  const b = await launch();
  const mk = async (seed) => {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    await ctx.route((u) => !u.toString().startsWith(H), (r) => r.abort());
    await ctx.addInitScript((seed) => { if (sessionStorage.getItem('seeded')) return; sessionStorage.setItem('seeded', '1'); if (seed) localStorage.setItem('rp-my-wallet', JSON.stringify(seed)); }, seed);
    const p = await ctx.newPage(); p.setDefaultTimeout(20000);
    p.errs = []; p.on('pageerror', (e) => p.errs.push(String(e).slice(0, 160)));
    return { ctx, p };
  };
  // What every page must hold: the three tabs in order, no sideways scroll, no errors; and its measures.
  const page = async (p, name, { screens, filled = 1, shot = true } = {}) => {
    await p.waitForTimeout(700);
    if (shot) await p.screenshot({ path: `${OUT}/${name}.png` });
    const total = await p.evaluate(() => document.documentElement.scrollHeight); for (let y = 0; y < total; y += 600) { await p.evaluate((y) => scrollTo(0, y), y); await p.waitForTimeout(70); } await p.evaluate(() => scrollTo(0, 0)); await p.waitForTimeout(300);
    if (shot) await p.screenshot({ path: `${OUT}/${name}-full.png`, fullPage: true });
    const m = await p.evaluate(() => {
      const vis = (e) => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' && !e.closest('[hidden], details:not([open]) > :not(summary)'); };
      const foot = document.querySelector('.rp-shell-footer');
      const filledEls = [...document.querySelectorAll('.k-btn--primary, .sl-cta, .sf-cta, .btn-primary, .cp-cta, .ct-apply, .ry-go')].filter(vis);
      return { tabs: [...document.querySelectorAll('.rp-mobile-nav a')].map((a) => a.textContent.trim()).join('|'), navShown: getComputedStyle(document.querySelector('.rp-mobile-nav')).display !== 'none', lit: [...document.querySelectorAll('.rp-mobile-nav [aria-current=page]')].map((a) => a.textContent.trim()).join(','), sw: document.documentElement.scrollWidth - innerWidth, screens: Math.round(((foot ? foot.getBoundingClientRect().top + scrollY : document.documentElement.scrollHeight) / innerHeight) * 10) / 10, filled: filledEls.map((e) => e.textContent.trim().slice(0, 24)), soon: /(^|[^ت])قريباً|مقفل الحين/.test(document.querySelector('main')?.innerText || ''), menu: !!document.querySelector('[data-testid=button-mobile-menu]'), foot: [...document.querySelectorAll('.rp-shell-footer a')].map((a) => a.textContent.trim()).filter((t) => t && t !== 'ريال+').length };
    });
    ok(`${name}: three tabs in order, no menu, no sideways scroll, no errors`, m.tabs === TABS && m.navShown && !m.menu && m.sw <= 0 && p.errs.length === 0, `tabs ${m.tabs} lit ${m.lit} ${p.errs.join(';')}`);
    if (screens) ok(`${name}: at most ${screens} screens (footer not counted)`, m.screens <= screens, `${m.screens}`);
    if (filled != null) ok(`${name}: exactly ${filled} filled button`, m.filled.length === filled, JSON.stringify(m.filled));
    ok(`${name}: no «قريباً» or «مقفل الحين»`, !m.soon);
    return m;
  };
  const firstScreen = async (p, name) => { await p.evaluate(() => scrollTo(0, 0)); await p.waitForTimeout(300); const m = await p.evaluate(() => { const vis = (e) => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' && !e.closest('[hidden], details:not([open]) > :not(summary)'); }; const nav = document.querySelector('.rp-mobile-nav').getBoundingClientRect(); const f = [...document.querySelectorAll('.k-btn--primary, .sl-cta, .btn-primary')].filter(vis); return { n: f.length, labels: f.map((e) => e.textContent.trim().slice(0, 26)), onFirst: f.length > 0 && f[0].getBoundingClientRect().bottom <= nav.top + 1 && f[0].getBoundingClientRect().top >= 0, bottom: f[0] ? Math.round(f[0].getBoundingClientRect().bottom) : null, navTop: Math.round(nav.top) }; }); ok(`${name}: one filled button, on the first screen`, m.n === 1 && m.onFirst, JSON.stringify(m)); return m; };
  const answer = async (p) => { await p.goto(H + '/harvest', { waitUntil: 'networkidle' }); await p.waitForTimeout(600); for (let i = 0; i < 6; i++) { const next = p.locator('[data-testid=button-wallet-quick-compare-all], [data-testid=button-wallet-quick-none], [data-testid=button-wallet-quick-cards-next], [data-testid=button-wallet-quick-total-8000], [data-testid=button-wallet-quick-done]'); if (!(await next.count())) break; await next.first().click(); await p.waitForTimeout(500); if (await p.locator('[data-testid=harvest]').count()) break; } await p.waitForTimeout(4000); };

  // ---- a first-time visitor
  let { ctx, p } = await mk(null);
  await p.goto(H + '/', { waitUntil: 'networkidle' }); await p.waitForTimeout(2500);
  const home = await page(p, 'home', { screens: 3 });
  ok('home: the one button reads «احسب حصادي»', home.filled.join() === 'احسب حصادي', home.filled.join());
  ok('footer: five links', home.foot === 5, String(home.foot));
  await p.goto(H + '/browse', { waitUntil: 'networkidle' }); await p.waitForTimeout(2500);
  const br = await page(p, 'browse', { filled: 0 });
  const shelves = await p.evaluate(() => [...document.querySelectorAll('.br-shelf')].map((a) => a.querySelector('b').textContent + ' ' + a.querySelector('.br-shelf-count').textContent));
  ok('browse: five shelves with counts, search, compare', shelves.length === 5 && shelves.every((s) => /\d/.test(s)) && await p.locator('[data-testid=browse-search] input').count() === 1 && await p.locator('[data-testid=link-browse-compare]').count() === 1 && br.lit === 'تصفّح', shelves.join(' · '));
  for (const [from, to] of [['/rewards', '/browse'], ['/insurance', '/browse'], ['/business', '/browse'], ['/companies', '/browse'], ['/market-index', '/browse'], ['/sign-in', '/browse'], ['/account', '/browse'], ['/my-wallet/spending', '/harvest']]) { await p.goto(H + from, { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(900); ok(`${from} opens ${to}`, new URL(p.url()).pathname === to, new URL(p.url()).pathname); }
  await ctx.close();

  // ---- with a card: the questions, «حصادي», the walk
  ({ ctx, p } = await mk({ ids: [42], plan: [], pref: 'best' }));
  await p.goto(H + '/harvest', { waitUntil: 'networkidle' }); await p.waitForTimeout(800);
  await page(p, 'question-1', { filled: null });
  const q1 = await p.evaluate(() => document.querySelector('main').innerText.replace(/\n+/g, ' | ').slice(0, 200));
  console.log('     first question:', q1);
  await answer(p);
  const hv = await page(p, 'harvest', { screens: 2 });
  const plan = await p.evaluate(() => ({ number: document.querySelector('[data-testid=harvest-number] b')?.textContent, label: document.querySelector('.ws-hero-label')?.textContent.trim(), rows: [...document.querySelectorAll('[data-testid=harvest-plan] > li')].map((l) => l.querySelector('.hv-step-n').textContent + ' ' + l.querySelector('b').textContent + ' ' + (l.querySelector('.hv-step-amount')?.textContent.trim() || '-')), links: [...document.querySelectorAll('[data-testid=harvest-links] button')].map((x) => x.textContent.trim()), start: document.querySelector('[data-testid=link-harvest-start]')?.textContent.trim(), sum: [...document.querySelectorAll('[data-testid^=plan-amount-] b')].reduce((t, e) => t + Number(e.textContent.replace(/,/g, '')), 0) }));
  ok('harvest: the number, the plan, the button, three links', plan.label === 'ضاع عليك هالسنة' && plan.rows.length >= 2 && plan.start === 'ابدأ بالخطوة 1' && plan.links.join('·') === 'عدّل الأرقام·كيف حسبناها؟·شارك حصادك' && hv.lit === 'حصادي', JSON.stringify(plan));
  ok('harvest: the riyal rows add up to the number', String(plan.sum) === (plan.number || '').replace(/,/g, ''), `${plan.sum} vs ${plan.number}`);
  await p.click('[data-testid=button-harvest-how]'); await p.waitForTimeout(700); await p.screenshot({ path: `${OUT}/harvest-how.png` });
  ok('harvest: «كيف حسبناها؟» opens the strips', await p.locator('[data-testid=spend-rows] > li').count() >= 5);
  await p.keyboard.press('Escape'); await p.waitForTimeout(400);
  // the walk
  const seen = [];
  await p.click('[data-testid=link-harvest-start]'); await p.waitForTimeout(3000);
  for (let i = 0; i < 6; i++) {
    const at = await p.evaluate(() => ({ path: location.pathname, place: document.querySelector('[data-testid=walk-place]')?.textContent.trim() || null, next: document.querySelector('[data-testid=link-walk-next]')?.textContent.trim().replace(/\s+/g, ' ') || null }));
    seen.push(`${at.path} [${at.place}] -> ${at.next}`);
    if (at.path === '/harvest' || !at.next) break;
    if (i === 0) { await page(p, 'step-1-wallet', { filled: 1 }); await firstScreen(p, 'step 1 «محفظتي»'); }
    else { await p.screenshot({ path: `${OUT}/step-${i + 1}.png` }); if (at.path === '/my-wallet/subscriptions') { await firstScreen(p, 'step «خفّض فواتيرك»'); const h1 = (await p.locator('main h1').first().textContent()).trim(); ok('step «خفّض فواتيرك»: the page carries the name of the row that opens it', h1 === 'خفّض فواتيرك', h1); } else console.log('     ' + at.path + ' filled: ' + JSON.stringify(await p.evaluate(() => [...document.querySelectorAll('.k-btn--primary, .btn-primary')].filter((e) => e.getBoundingClientRect().width > 0).map((e) => e.textContent.trim().slice(0, 20))))); }
    await p.locator('[data-testid=link-walk-next]').scrollIntoViewIfNeeded(); await p.click('[data-testid=link-walk-next]'); await p.waitForTimeout(2500);
  }
  console.log('     walk:', seen.join('  ||  '));
  ok('walk: every step once, then back on «حصادي»', seen.length === plan.rows.length + 1 && seen[seen.length - 1].startsWith('/harvest') && seen.slice(0, -1).every((s, i) => s.includes(`الخطوة ${i + 1} من ${plan.rows.length}`)), '');
  // «محفظتي» from its tab: no walk bar
  await p.click('[data-testid=link-tab-wallet]'); await p.waitForTimeout(3000);
  const wm = await page(p, 'wallet', { filled: 1 });
  const secs = await p.evaluate(() => ({ titles: [...document.querySelectorAll('main h2, main summary')].map((h) => h.textContent.trim()).filter(Boolean), bar: !!document.querySelector('[data-testid=walk-bar]'), apply: [...document.querySelectorAll('[data-testid^=link-wallet-apply-]')].map((a) => a.textContent.trim()) }));
  ok('wallet: the four sections in order, no walk bar from the tab', !secs.bar && wm.lit === 'محفظتي' && ['البطاقة الصح', 'بطاقتك الحين', 'وين تستخدم كل بطاقة؟', 'مزايا بطاقاتك'].every((t, i, a) => secs.titles.indexOf(t) >= 0 && (i === 0 || secs.titles.indexOf(t) > secs.titles.indexOf(a[i - 1]))), JSON.stringify(secs));
  // «عدّل الأرقام» on «محفظتي»: the detailed questions, and their last button «احسب حصادي» opens «حصادي»
  await p.click('[data-testid=button-wallet-estimate-edit]'); await p.waitForTimeout(900);
  let lastBtn = null;
  for (let i = 0; i < 24; i++) {
    const btns = (await p.locator('main button:visible').allInnerTexts()).map((t) => t.trim());
    if (btns.some((t) => t === 'احسب حصادي')) { lastBtn = 'احسب حصادي'; break; }
    const pick = ['التالي', 'ما أدري', 'الأعلى قيمة', 'لا، ما عندي'].find((w) => btns.some((t) => t.includes(w)));
    if (!pick) { console.log('     detailed questions stopped at: ' + JSON.stringify(btns.slice(0, 8))); break; }
    await p.locator('main button:visible', { hasText: pick }).first().click(); await p.waitForTimeout(350);
  }
  if (lastBtn) { await p.locator('main button:visible', { hasText: 'احسب حصادي' }).first().click(); await p.waitForTimeout(4500); }
  const ed = await p.evaluate(() => ({ path: location.pathname, harvest: !!document.querySelector('[data-testid=harvest]'), number: document.querySelector('[data-testid=harvest-number] b')?.textContent || null, asking: !!document.querySelector('.mw-ask, [data-testid=wallet-ask]') }));
  ok('«عدّل الأرقام» on «محفظتي»: the last button «احسب حصادي» opens «حصادي»', lastBtn === 'احسب حصادي' && ed.path === '/harvest' && ed.harvest && !ed.asking && /\d/.test(ed.number || ''), JSON.stringify(ed));
  await p.goto(H + '/cards/compare?ids=42,95', { waitUntil: 'networkidle' }); await p.waitForTimeout(2500);
  const cv = await p.evaluate(() => { const a = document.querySelector('[data-testid=link-verdict-best-card]'); return a ? { t: a.textContent.trim(), h: a.getAttribute('href') } : null; });
  ok('compare page: its button reads «احسب حصادي» and opens «حصادي»', !!cv && cv.t.startsWith('احسب حصادي') && cv.h === '/harvest', JSON.stringify(cv));
  const oldName = [];
  for (const u of ['/cards', '/cards/compare?ids=42,95', '/about', '/privacy', '/this-page-does-not-exist', '/offers', '/shops', '/banks', '/learn', '/browse', '/harvest', '/my-wallet', '/my-wallet/subscriptions']) { await p.goto(H + u, { waitUntil: 'networkidle' }); await p.waitForTimeout(900); if (await p.evaluate(() => /صمّم محفظت|هندس محفظت/.test(document.body.innerText + ' ' + document.title + ' ' + (document.querySelector('meta[name=description]')?.content || '')))) oldName.push(u); }
  ok('no page still says «صمّم محفظتي»', oldName.length === 0, oldName.join(' '));
  // a saved visitor: the site opens on «حصادي» once a visit; after that «ريال+» opens the home page (Nasser, 22 Nov 2026)
  const tab = await ctx.newPage(); tab.setDefaultTimeout(20000);   // a new tab is a new visit
  await tab.goto(H + '/', { waitUntil: 'networkidle' }); await tab.waitForTimeout(1500);
  ok('a saved visitor who opens the site lands on «حصادي»', new URL(tab.url()).pathname === '/harvest', tab.url());
  await tab.click('a.rp-shell-logo'); await tab.waitForTimeout(1500);
  const hm = await tab.evaluate(() => ({ path: location.pathname, home: !!document.querySelector('.rp-home'), h1: document.querySelector('h1')?.textContent.replace(/\s+/g, ' ').trim() ?? '', harvestTab: [...document.querySelectorAll('a[href="/harvest"]')].length }));
  ok('then «ريال+» opens the home page itself, with «حصادي» still one tap away', hm.path === '/' && hm.home && hm.h1.length > 10 && hm.harvestTab >= 1, JSON.stringify(hm));
  await tab.screenshot({ path: `${OUT}/logo-home.png` });
  await tab.reload({ waitUntil: 'networkidle' }); await tab.waitForTimeout(1500);
  ok('a refresh keeps the home page', new URL(tab.url()).pathname === '/' && (await tab.evaluate(() => !!document.querySelector('.rp-home'))), tab.url());
  await tab.goto(H + '/browse', { waitUntil: 'networkidle' }); await tab.waitForTimeout(800); await tab.click('a.rp-shell-logo'); await tab.waitForTimeout(1200);
  ok('«ريال+» opens the home page from any page', new URL(tab.url()).pathname === '/' && (await tab.evaluate(() => !!document.querySelector('.rp-home'))), tab.url());
  await tab.close();
  const tab2 = await ctx.newPage(); tab2.setDefaultTimeout(20000);
  await tab2.goto(H + '/browse', { waitUntil: 'networkidle' }); await tab2.waitForTimeout(800); await tab2.click('a.rp-shell-logo'); await tab2.waitForTimeout(1200);
  ok('a visit that starts on another page: «ريال+» opens the home page too', new URL(tab2.url()).pathname === '/' && (await tab2.evaluate(() => !!document.querySelector('.rp-home'))), tab2.url());
  await tab2.close();
  for (const u of ['/cards', '/cards/compare', '/offers', '/shops', '/banks', '/learn', '/my-wallet/subscriptions', '/about', '/how-we-compare', '/contact', '/privacy', '/terms']) { await p.goto(H + u, { waitUntil: 'networkidle' }); await p.waitForTimeout(1200); await page(p, 'page' + u.replace(/\//g, '-'), { filled: null, shot: false }); }
  await ctx.close();

  // ---- a first-time visitor who starts on «محفظتي» (its tab, or an old link): the questions end on «حصادي»
  ({ ctx, p } = await mk(null));
  await p.goto(H + '/my-wallet', { waitUntil: 'networkidle' }); await p.waitForTimeout(900);
  const asked = await p.locator('[data-testid=wallet-ask]').count();
  for (let i = 0; i < 6; i++) { const next = p.locator('[data-testid=button-wallet-quick-compare-all], [data-testid=button-wallet-quick-none], [data-testid=button-wallet-quick-cards-next]:not([disabled]), [data-testid=button-wallet-quick-total-8000], [data-testid=button-wallet-quick-done]'); if (!(await next.count())) break; await next.first().click(); await p.waitForTimeout(500); if (await p.locator('[data-testid=harvest]').count()) break; }
  await p.waitForTimeout(4500);
  const fm = await p.evaluate(() => ({ path: location.pathname, label: document.querySelector('.ws-hero-label')?.textContent.trim(), number: document.querySelector('[data-testid=harvest-number] b')?.textContent || null, lit: [...document.querySelectorAll('.rp-mobile-nav [aria-current=page]')].map((a) => a.textContent.trim()).join(',') }));
  ok('the questions answered on «محفظتي» open «حصادي»', asked === 1 && fm.path === '/harvest' && fm.label === 'يرجع لك بالسنة' && /\d/.test(fm.number || '') && fm.lit === 'حصادي' && p.errs.length === 0, JSON.stringify(fm) + p.errs.join(';'));
  await p.screenshot({ path: `${OUT}/harvest-no-card.png` });
  await p.goBack(); await p.waitForTimeout(2500);
  const back = await p.evaluate(() => ({ path: location.pathname, asking: !!document.querySelector('[data-testid=wallet-ask]'), wallet: !!document.querySelector('main h1') && document.querySelector('main h1').textContent.trim() }));
  ok('back from «حصادي» shows «محفظتي», not the questions again', back.path === '/my-wallet' && !back.asking && back.wallet === 'محفظتي', JSON.stringify(back));
  await ctx.close();

  // ---- a card whose fees take more than it returns (found on the live site, 21 Nov): it «costs», never «returns -N»
  ({ ctx, p } = await mk({ ids: [37], plan: [], pref: 'best' }));
  await answer(p);
  const neg = await p.evaluate(() => ({ label: document.querySelector('.ws-hero-label')?.textContent.trim(), number: document.querySelector('[data-testid=harvest-number] b')?.textContent, sub: document.querySelector('.hv-hero-sub')?.textContent.trim(), page: document.querySelector('main').innerText }));
  ok('a costly card: «حصادي» says what it costs, with no minus sign anywhere', neg.label === 'ضاع عليك هالسنة' && /^بطاقتك تكلّفك [\d,]+ ريال بالسنة، وصرفك يقدر يرجع [\d,]+\. بعد الرسوم\.$/.test(neg.sub || '') && !/[-−]\s?\d/.test(neg.page), neg.sub);
  await p.screenshot({ path: `${OUT}/harvest-costly-card.png` });
  await p.click('[data-testid=button-harvest-how]'); await p.waitForTimeout(800);
  const negHow = await p.evaluate(() => document.querySelector('[data-testid=spend-ledger]')?.innerText.replace(/\n+/g, ' | ') || '');
  ok('a costly card: «كيف حسبناها؟» has no minus sign either', negHow.length > 0 && !/[-−]\s?\d/.test(negHow), negHow.slice(0, 160));
  await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  await p.click('[data-testid=link-tab-wallet]'); await p.waitForTimeout(3500);
  const negW = await p.evaluate(() => document.querySelector('main').innerText);
  ok('a costly card: «محفظتي» has no minus sign', !/[-−]\s?\d/.test(negW), (negW.match(/[^|\n]*[-−]\s?\d[^|\n]*/) || [''])[0].slice(0, 80));
  await ctx.close();

  // ---- the demo, in the same order
  ({ ctx, p } = await mk(null));
  await p.goto(H + '/demo', { waitUntil: 'networkidle' }); await p.waitForTimeout(1500);
  const st = await page(p, 'demo-start', { filled: 1 });
  ok('demo start: the headline', (await p.locator('.demo-hero-title').textContent()) === 'كم ضاع عليك هالسنة؟');
  await p.goto(H + '/demo/harvest', { waitUntil: 'networkidle' }); await p.waitForTimeout(4500);
  const dh = await page(p, 'demo-harvest', { filled: 1 });
  const dp = await p.evaluate(() => ({ number: Number(document.querySelector('[data-testid=demo-harvest-number]').textContent.replace(/,/g, '')), rows: [...document.querySelectorAll('[data-testid=demo-plan] > li')].map((l) => ({ n: l.querySelector('.hv-step-n').textContent.trim(), t: l.querySelector('.demo-row-main b').textContent.trim(), sar: l.querySelector('.demo-amount b') ? Number(l.querySelector('.demo-amount b').textContent.replace(/[^0-9]/g, '')) : null })), start: document.querySelector('[data-testid=demo-start-walk]')?.textContent.trim(), guard: !!document.querySelector('[data-testid=demo-go-guard]'), ribbon: !!document.querySelector('[data-testid=demo-ribbon]') }));
  const riyal = dp.rows.filter((r) => r.sar != null).map((r) => r.sar);
  ok('demo harvest: rows numbered and sorted, fees merged, offers last, sum = the number', dp.ribbon && dp.rows.map((r) => r.n).join('') === '1234'.slice(0, dp.rows.length) && riyal.every((v, i) => i === 0 || riyal[i - 1] >= v) && riyal.reduce((a, c) => a + c, 0) === dp.number && dp.rows[dp.rows.length - 1].sar == null && dp.rows.some((r) => r.t.startsWith('الرسوم')) && dp.start === 'ابدأ بالخطوة 1' && !dp.guard && dh.lit === 'حصادي', JSON.stringify(dp));
  const dseen = [];
  await p.click('[data-testid=demo-start-walk]'); await p.waitForTimeout(3500);
  for (let i = 0; i < 7; i++) {
    const at = await p.evaluate(() => ({ path: location.pathname, place: document.querySelector('[data-testid=walk-place]')?.textContent.trim() || null, next: document.querySelector('[data-testid=link-walk-next]')?.textContent.trim().replace(/\s+/g, ' ') || null }));
    dseen.push(`${at.path} [${at.place}]`);
    if (i === 0) await page(p, 'demo-step-1', { filled: null });
    if (at.place) await firstScreen(p, 'demo ' + at.path); else await p.screenshot({ path: `${OUT}/demo-guard.png` });
    if (!at.next) break;
    await p.locator('[data-testid=link-walk-next]').scrollIntoViewIfNeeded(); await p.click('[data-testid=link-walk-next]'); await p.waitForTimeout(3000);
  }
  console.log('     demo walk:', dseen.join('  ||  '));
  ok('demo walk: every step once, ends on the guard', dseen.length === dp.rows.length + 1 && dseen[dseen.length - 1].startsWith('/demo/guard') && new Set(dseen).size === dseen.length, '');
  await p.goto(H + '/demo/offers', { waitUntil: 'networkidle' }); await p.waitForTimeout(4500);
  const dof = await p.evaluate(() => ({ order: [...document.querySelectorAll('[data-testid=demo-offers-next], [data-testid=demo-offers-missed]')].map((e) => e.getAttribute('data-testid')), shown: document.querySelectorAll('[data-testid=demo-offers-next] .k-card').length, missedOpen: document.querySelector('[data-testid=demo-offers-missed]')?.open, summary: document.querySelector('[data-testid=demo-offers-missed] summary')?.textContent.trim() }));
  ok('demo offers: «الجاية» first with at most five, «فاتتك» folded with its count and total', dof.order.join() === 'demo-offers-next,demo-offers-missed' && dof.shown <= 5 && dof.missedOpen === false && /فاتتك \d+/.test(dof.summary || ''), JSON.stringify(dof));
  await p.screenshot({ path: `${OUT}/demo-offers.png` });
  await p.goto(H + '/demo/purchases', { waitUntil: 'networkidle' }); await p.waitForTimeout(3500);
  ok('demo purchases: totals first, the 39 behind «شوف العمليات»', await p.locator('[data-testid=demo-purchase-totals] > li').count() >= 5 && await p.locator('[data-testid=demo-purchase-list]').count() === 0 && await p.locator('[data-testid=demo-purchases-open]').count() === 1);
  await p.screenshot({ path: `${OUT}/demo-purchases.png` });
  await p.goto(H + '/demo/cards', { waitUntil: 'networkidle' }); await p.waitForTimeout(3500);
  const dc = await page(p, 'demo-wallet', { filled: null });
  ok('demo: «محفظتي» tab lights on the demo\'s cards page', dc.lit === 'محفظتي', dc.lit);
  await ctx.close();
  await b.close();
  console.log(bad ? `\n${bad} FAILED` : '\nall passed');
})();
