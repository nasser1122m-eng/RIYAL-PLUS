// The investor demo, walked end to end. node demo.cjs <outdir> [m|d]
const { launch, H } = require('../fx/lib.cjs'); const fs = require('fs');
const OUT = '/home/claude/w/shots/' + (process.argv[2] || 'demo-x'); fs.mkdirSync(OUT, { recursive: true });
const size = process.argv[3] || 'm';
const num = (t) => Number(String(t || '').replace(/[^\d]/g, ''));
(async () => {
  const b = await launch();
  const ctx = await b.newContext(size === 'm' ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1440, height: 900 } });
  const events = []; const out = [];
  await ctx.route((u) => !u.toString().startsWith(H), (r) => r.abort());
  const p = await ctx.newPage(); p.setDefaultTimeout(15000);
  p.on('request', (r) => { if (/\/api\/events|umami/.test(r.url())) events.push(r.url()); });
  const errs = []; p.on('pageerror', (e) => errs.push(String(e).slice(0, 200)));
  const ok = (name, cond, extra = '') => out.push(`${cond ? 'PASS' : 'FAIL'} ${name}${extra ? ' (' + extra + ')' : ''}`);
  const shot = async (n) => { await p.waitForTimeout(350); await p.screenshot({ path: `${OUT}/${n}-${size}.png` }); };
  const ribbon = async (n) => ok(`${n}: the ribbon shows`, (await p.locator('[data-testid=demo-ribbon]').innerText().catch(() => '')).includes('عرض تجريبي · عميل نموذجي وأرقام بطاقات حقيقية'));
  const t0 = Date.now();
  await p.goto(H + '/demo', { waitUntil: 'networkidle' }); await ribbon('start'); await shot('01-start');
  ok('start: noindex', (await p.evaluate(() => document.querySelector('meta[name=robots]')?.content || '')).includes('noindex'));
  ok('start: the three tabs show', await p.evaluate(() => [...document.querySelectorAll('.rp-mobile-nav a')].map((a) => a.textContent.trim()).join('|') === 'حصادي|محفظتي|تصفّح' && getComputedStyle(document.querySelector('.rp-mobile-nav')).display !== 'none'));
  await p.click('[data-testid=demo-sample]'); await p.waitForSelector('[data-testid=demo-question]'); await ribbon('question'); await shot('02-question');
  await p.click('[data-testid=demo-compare-all]'); await p.waitForSelector('[data-testid=demo-reading]'); await shot('03-reading');
  const tRead = Date.now(); await p.waitForSelector('[data-testid=demo-harvest-number]'); ok('reading: two seconds at most', Date.now() - tRead <= 2400, `${Date.now() - tRead} ms`);
  await ribbon('harvest');
  const read = async () => ({ harvest: num(await p.innerText('[data-testid=demo-harvest-number]')), card: num(await p.innerText('[data-testid=demo-amount-card]')), fees: num(await p.innerText('[data-testid=demo-amount-fees]')), bills: num(await p.innerText('[data-testid=demo-amount-bills]')), offers: await p.innerText('[data-testid=demo-row-offers] .demo-count') });
  const all = await read(); await shot('04-harvest');
  ok('harvest: the number is the sum of its rows', all.harvest === all.card + all.fees + all.bills, JSON.stringify(all));
  ok('harvest: the bills row is tagged «مثال»', (await p.innerText('[data-testid=demo-row-bills]')).includes('مثال'));
  ok('harvest: bills are 1,440', all.bills === 1440);
  await p.click('[data-testid=demo-harvest-number]'); await p.waitForSelector('[data-testid=demo-trace]'); const tr = await p.innerText('[data-testid=demo-trace]'); await shot('04b-trace');
  ok('trace: titled «من وين هالرقم؟», shows the sum and the example part', (await p.locator('text=من وين هالرقم؟').count()) > 0 && tr.includes('المجموع') && tr.includes('مثال'), tr.replace(/\n/g, ' ').slice(0, 120));
  await p.keyboard.press('Escape'); await p.waitForTimeout(400);
  await p.click('[data-testid=demo-switch-islamic]'); await p.waitForTimeout(1500); await p.waitForSelector('[data-testid=demo-harvest-number]'); const isl = await read();
  ok('harvest (Sharia): the number is the sum of its rows', isl.harvest === isl.card + isl.fees + isl.bills, JSON.stringify(isl));
  for (const [s, n] of [['cards', '06-cards'], ['fees', '07-fees'], ['offers', '08-offers'], ['alternatives', '09-alternatives'], ['purchases', '10-purchases'], ['guard', '11-guard'], ['share', '05-share']]) {
    await p.goto(H + '/demo/' + s, { waitUntil: 'networkidle' }); await p.waitForSelector(`[data-testid=demo-${s}]`); await p.waitForTimeout(900); await ribbon(s);
    const text = await p.innerText(`[data-testid=demo-${s}]`);
    if (s === 'cards') ok('cards (Sharia): no «تقليدية» card', !text.includes('تقليدية') && text.includes('متوافقة مع الشريعة'), text.replace(/\n/g, ' ').slice(0, 160));
    if (s === 'guard') { await p.click('[data-testid=demo-guard-book]'); ok('guard: «احجز مكاني» answers and keeps nothing', (await p.innerText('[data-testid=demo-guard-booked]')).includes('تم. هذا عرض تجريبي، ما حفظنا شيء.')); ok('guard: no empty brackets on the site', !text.includes('[') && text.includes('السعر نعلنه')); }
    if (s === 'fees') { await p.click('[data-testid=demo-fee-letter]'); await p.waitForSelector('[data-testid=demo-letter-text]'); const l = await p.innerText('[data-testid=demo-letter-text]'); ok('fees: the letter carries the card and the fee', /490/.test(l) && /بلاتينيوم/.test(l)); await shot('07b-letter'); await p.keyboard.press('Escape'); await p.waitForTimeout(300); }
    if (s === 'share') { await p.waitForSelector('[data-testid=demo-share-image]'); const alt = await p.getAttribute('[data-testid=demo-share-image]', 'alt'); ok('share: no card or bank name on the image', !/الراجحي|بلاتينيوم/.test(alt)); }
    if (s === 'offers') ok('offers: both groups and the members state', text.includes('فاتتك') && text.includes('الجاية') && text.includes('عروض حصرية لأعضاء ريال+'), `${(text.match(/المصدر/g) || []).length} source links`);
    if (s === 'alternatives') ok('alternatives: every sample figure carries «مثال»', (text.match(/مثال/g) || []).length >= 3 && text.includes('ادفع بالبطاقة الصح'));
    if (s === 'purchases') { await p.click('[data-testid=demo-purchases-open]'); await p.waitForTimeout(400); ok('purchases: totals first, then 39 rows with right-card tags', (await p.locator('[data-testid=demo-purchase-totals] li').count()) >= 5 && (await p.locator('[data-testid=demo-purchase-list] li').count()) === 39 && (await p.innerText('[data-testid=demo-purchases]')).includes('البطاقة الصح:')); }
    const m = await p.evaluate(() => ({ sw: document.documentElement.scrollWidth, vw: innerWidth })); ok(`${s}: no sideways scroll`, m.sw <= m.vw, `${m.sw}/${m.vw}`);
    await shot(n);
  }
  // the tour
  await p.goto(H + '/demo?tour=1', { waitUntil: 'networkidle' }); await p.waitForSelector('[data-testid=demo-tour]'); await shot('12-tour-start');
  const stops = []; for (let i = 0; i < 6; i++) { await p.click('[data-testid=demo-tour-next]'); await p.waitForTimeout(1300); stops.push(await p.evaluate(() => location.pathname)); }
  ok('tour: seven stops in order', stops.join(' ') === '/demo/harvest /demo/cards /demo/fees /demo/alternatives /demo/offers /demo/guard', stops.join(' ')); await shot('12-tour-end');
  console.log('analytics requests outside the tour (counted since 20 Nov):', events.length);
  ok('no page errors', errs.length === 0, errs.join(' | '));
  console.log(out.join('\n')); console.log('all cards:', JSON.stringify(all)); console.log('Sharia only:', JSON.stringify(isl)); console.log('walk time (script):', Math.round((Date.now() - t0) / 1000), 's');
  await b.close();
})();
