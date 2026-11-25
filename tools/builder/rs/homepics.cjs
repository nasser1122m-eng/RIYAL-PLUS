// The home's pictures for Nasser: fresh shots of the new home, then five sheets (before/after and the whole page).
// node homepics.cjs <shotsDirName> <outDir>
const { launch, H } = require('../fx/lib.cjs');
const fs = require('fs');
const SH = '/home/claude/w/shots/' + (process.argv[2] || 'home-final');
const OUT = process.argv[3] || '/home/claude/w/out/home';
const BEFORE = '/home/claude/w/shots/safi-before';
fs.mkdirSync(SH, { recursive: true }); fs.mkdirSync(OUT, { recursive: true });
const local = (ctx) => ctx.route((u) => !u.toString().startsWith(H), (r) => r.abort());
const ready = async (p) => { await p.goto(H + '/', { waitUntil: 'networkidle' }); await p.waitForSelector('[data-testid=text-home-seal-back]', { timeout: 15000 }); await p.waitForTimeout(2600); };
const slide = async (p, v) => { await p.evaluate((v) => { const e = document.querySelector('#sl-range'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(e, String(v)); e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); }, v); await p.waitForTimeout(1400); };
(async () => {
  const b = await launch();
  // ---- phone: three screens, then the hero at three spends
  {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }); await local(ctx);
    const p = await ctx.newPage(); await ready(p);
    await p.screenshot({ path: `${SH}/m-1.png` });
    for (const i of [2, 3]) { await p.evaluate(() => scrollBy(0, 696)); await p.waitForTimeout(800); await p.screenshot({ path: `${SH}/m-${i}.png` }); }
    const total = await p.evaluate(() => document.documentElement.scrollHeight);
    console.log('phone page height', total);
    await ctx.close();
    const c2 = await b.newContext({ viewport: { width: 390, height: 664 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }); await local(c2);
    const q = await c2.newPage(); await ready(q);
    for (const v of [2000, 8000, 16000]) { await slide(q, v); const end = await q.evaluate(() => Math.round(document.querySelector('.sf-free').getBoundingClientRect().bottom)); await q.screenshot({ path: `${SH}/m-s${v}.png`, clip: { x: 0, y: 64, width: 390, height: end + 16 - 64 } }); console.log('spend', v, await q.locator('[data-testid=text-home-seal-back]').innerText()); }
    await c2.close();
  }
  // ---- computer: the first screen and the whole page
  {
    const ctx = await b.newContext({ viewport: { width: 1280, height: 860 }, deviceScaleFactor: 1.5 }); await local(ctx);
    const p = await ctx.newPage(); await ready(p);
    await p.screenshot({ path: `${SH}/d-1.png` });
    const total = await p.evaluate(() => document.documentElement.scrollHeight);
    for (let y = 0; y < total; y += 500) { await p.evaluate((y) => scrollTo(0, y), y); await p.waitForTimeout(250); }
    await p.evaluate(() => scrollTo(0, 0)); await p.waitForTimeout(600);
    await p.screenshot({ path: `${SH}/d-full.png`, fullPage: true });
    console.log('computer page height', total);
    await ctx.close();
  }
  // ---- the sheets
  const css = `
    @font-face { font-family: "Cap"; font-weight: 400; src: local("IBM Plex Sans Arabic"); }
    * { box-sizing: border-box; } html, body { margin: 0; }
    body { background: #EEF1EF; color: #0E1A16; font-family: "IBM Plex Sans Arabic", sans-serif; direction: rtl; }
    .sheet { display: inline-block; padding: 36px 36px 40px; }
    h1 { margin: 0 0 24px; font-size: 30px; font-weight: 700; line-height: 1.3; }
    .row { display: flex; gap: 28px; align-items: flex-start; }
    .col { display: grid; gap: 28px; }
    figure { margin: 0; display: grid; gap: 14px; justify-items: start; }
    figure img { display: block; border-radius: 22px; box-shadow: 0 2px 6px rgba(14,26,22,.08), 0 18px 44px rgba(14,26,22,.14); background: #fff; }
    .wide img { border-radius: 14px; }
    figcaption { display: inline-flex; align-items: center; min-height: 44px; padding: 0 20px; border-radius: 999px; font-size: 22px; font-weight: 700; line-height: 1; background: #FFFFFF; color: #0E1A16; }
    figcaption.now { background: #0F5A44; color: #FFFFFF; }
    figcaption small { font-size: 22px; font-weight: 400; margin-inline-start: 8px; }
  `;
  const fig = (file, w, cap, now, cls = '') => `<figure class="${cls}"><figcaption class="${now ? 'now' : ''}">${cap}</figcaption><img src="file://${file}" width="${w}"></figure>`;
  const sheets = [
    ['riyalplus-home-1-phone-before-after', 1, `<h1>الرئيسية على الجوال</h1><div class="row">${fig(`${BEFORE}/m-home.png`, 390, 'قبل', false)}${fig(`${SH}/m-1.png`, 390, 'بعد', true)}</div>`],
    ['riyalplus-home-2-computer-before-after', 1, `<h1>الرئيسية على الكمبيوتر</h1><div class="col">${fig(`${BEFORE}/d-home.png`, 1180, 'قبل', false, 'wide')}${fig(`${SH}/d-1.png`, 1180, 'بعد', true, 'wide')}</div>`],
    ['riyalplus-home-3-slider', 1, `<h1>يحرّك الشريط: البطاقات والرقم يتغيّرون مع بعض</h1><div class="row">${fig(`${SH}/m-s2000.png`, 390, 'يصرف 2,000 <small>بطاقة وحدة</small>', true)}${fig(`${SH}/m-s8000.png`, 390, 'يصرف 8,000 <small>بطاقتين</small>', true)}${fig(`${SH}/m-s16000.png`, 390, 'يصرف 16,000 <small>ثلاث بطاقات</small>', true)}</div>`],
    ['riyalplus-home-4-phone-whole-page', 1, `<h1>الصفحة كاملة على الجوال</h1><div class="row">${fig(`${SH}/m-1.png`, 390, '1', true)}${fig(`${SH}/m-2.png`, 390, '2', true)}${fig(`${SH}/m-3.png`, 390, '3', true)}</div>`],
    ['riyalplus-home-5-computer-whole-page', 1, `<h1>الصفحة كاملة على الكمبيوتر</h1><div class="col">${fig(`${SH}/d-full.png`, 1180, 'بعد', true, 'wide')}</div>`],
  ];
  const ctx = await b.newContext({ viewport: { width: 1400, height: 900 }, deviceScaleFactor: 1.5 });
  for (const [name, , body] of sheets) {
    const p = await ctx.newPage();
    const html = `<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><style>${css}</style><body><div class="sheet" id="s">${body}</div></body></html>`;
    const f = `${SH}/_${name}.html`; fs.writeFileSync(f, html);
    await p.goto('file://' + f); await p.waitForLoadState('load'); await p.waitForTimeout(500);
    const el = p.locator('#s'); await el.screenshot({ path: `${OUT}/${name}.png` });
    const box = await el.boundingBox(); console.log(name, Math.round(box.width) + '×' + Math.round(box.height), Math.round(fs.statSync(`${OUT}/${name}.png`).size / 1024) + ' KB');
    await p.close();
  }
  await b.close();
})();
