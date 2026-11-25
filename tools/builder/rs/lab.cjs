// The slider's label at narrow widths and at the largest amount: does the question wrap, does anything jump?
const { launch, H } = require('../fx/lib.cjs');
(async () => {
  const b = await launch();
  for (const [w, h] of [[320, 568], [340, 600], [360, 640], [375, 667], [390, 664]]) {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true });
    await ctx.route((u) => !u.toString().startsWith(H), (r) => r.abort());
    const p = await ctx.newPage();
    await p.goto(H + '/', { waitUntil: 'networkidle' });
    await p.waitForSelector('[data-testid=text-home-seal-back]');
    await p.waitForTimeout(1200);
    const read = () => p.evaluate(() => { const q = (s) => document.querySelector(s).getBoundingClientRect(); const l = document.querySelector('.sf-ask label'); const nav = [...document.querySelectorAll('nav')].find((e) => getComputedStyle(e).position === 'fixed' && e.getBoundingClientRect().top > innerHeight / 2); return { labelH: Math.round(q('.sf-ask label').height), qW: Math.round(q('.sf-ask label span').width), bW: Math.round(q('.sf-ask label b').width), room: Math.round(l.getBoundingClientRect().width), cta: Math.round(q('.sf-cta').bottom), fig: Math.round(q('.sf-figure').height), fine: Math.round(q('.sf-fine').height), floor: nav ? Math.round(nav.getBoundingClientRect().top) : innerHeight }; });
    const set = async (v) => { await p.evaluate((v) => { const e = document.querySelector('#sl-range'); const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(e, String(v)); e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); }, v); await p.waitForTimeout(700); };
    const out = [];
    for (const v of [8000, 1000, 30000, 16000]) { await set(v); out.push(v + ':' + JSON.stringify(await read())); }
    console.log(w + '×' + h + '\n  ' + out.join('\n  '));
    await ctx.close();
  }
  await b.close();
})();
