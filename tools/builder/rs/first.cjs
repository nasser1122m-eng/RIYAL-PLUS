// The home's first screen on many phones and computers: is the button on it, does anything overlap, pictures for the eye.
// node first.cjs <dirName>
const { launch, H } = require('../fx/lib.cjs');
const fs = require('fs');
const OUT = '/home/claude/w/shots/' + (process.argv[2] || 'first');
fs.mkdirSync(OUT, { recursive: true });
const SIZES = [[320, 568, 1], [360, 640, 1], [375, 667, 1], [390, 664, 1], [390, 844, 1], [412, 915, 1], [430, 932, 1], [768, 1024, 0], [900, 700, 0], [1024, 768, 0], [1280, 720, 0], [1280, 800, 0], [1366, 768, 0], [1440, 900, 0], [1920, 1080, 0]];
(async () => {
  const b = await launch();
  let bad = 0;
  for (const [w, h, phone] of SIZES) {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: phone ? 2 : 1, isMobile: !!phone, hasTouch: !!phone });
    await ctx.route((u) => !u.toString().startsWith(H), (r) => r.abort());
    const p = await ctx.newPage();
    await p.goto(H + '/', { waitUntil: 'networkidle' });
    await p.waitForSelector('[data-testid=text-home-seal-back]', { timeout: 15000 }).catch(() => {});
    await p.waitForTimeout(1800);
    const r = await p.evaluate(() => {
      const box = (s) => { const e = document.querySelector(s); if (!e) return null; const q = e.getBoundingClientRect(); return { t: Math.round(q.top), b: Math.round(q.bottom), l: Math.round(q.left), r: Math.round(q.right) }; };
      const nav = [...document.querySelectorAll('nav')].map((e) => ({ e, q: e.getBoundingClientRect(), c: getComputedStyle(e) })).find((x) => x.c.position === 'fixed' && x.q.top > innerHeight / 2);
      const cards = [...document.querySelectorAll('.sf-fan-card:not([data-slot=out])')].map((e) => e.getBoundingClientRect());
      const head = document.querySelector('header');
      return { vh: innerHeight, vw: innerWidth, sw: document.documentElement.scrollWidth, floor: nav ? Math.round(nav.q.top) : innerHeight, headB: head ? Math.round(head.getBoundingClientRect().bottom) : 0,
        fanT: Math.round(Math.min(...cards.map((c) => c.top))), fanB: Math.round(Math.max(...cards.map((c) => c.bottom))), fanL: Math.round(Math.min(...cards.map((c) => c.left))), fanR: Math.round(Math.max(...cards.map((c) => c.right))),
        hook: box('.sf-hook'), fig: box('.sf-figure p'), fine: box('.sf-fine'), ask: box('.sf-ask'), cta: box('.sf-cta'), free: box('.sf-free'), title: box('.sf-title'), body: box('.sf-body'),
        fineLines: (() => { const e = document.querySelector('.sf-fine'); return e ? Math.round(e.getBoundingClientRect().height / parseFloat(getComputedStyle(e).lineHeight)) : 0; })() };
    });
    const notes = [];
    if (r.sw > r.vw) notes.push(`SIDEWAYS ${r.sw}`);
    if (!r.cta || r.cta.b > r.floor) notes.push(`button below the first screen (ends ${r.cta && r.cta.b}, floor ${r.floor})`);
    if (r.fanL < 0 || r.fanR > r.vw) notes.push(`cards cross the edge (${r.fanL}…${r.fanR})`);
    if (r.fanT < r.headB) notes.push(`cards under the header (top ${r.fanT}, header ends ${r.headB})`);
    if (phone) {
      // On a phone the order runs down the screen: the cards, the hook, the figure, its line, the slider, the button.
      const seq = [['cards', r.fanB], ['hook', r.hook.t], ['hook-end', r.hook.b], ['figure', r.fig.t], ['figure-end', r.fig.b], ['line', r.fine.t], ['line-end', r.fine.b], ['slider', r.ask.t], ['slider-end', r.ask.b], ['button', r.cta.t]];
      for (let i = 1; i < seq.length; i++) if (seq[i][1] < seq[i - 1][1] - (seq[i - 1][0] === 'cards' ? 14 : 0)) notes.push(`${seq[i][0]} starts above ${seq[i - 1][0]} (${seq[i][1]} < ${seq[i - 1][1]})`);
    }
    if (notes.length) bad++;
    console.log(`${w}×${h}: cards ${r.fanT}–${r.fanB} · figure ${r.fig.t}–${r.fig.b} · line ${r.fine.t}–${r.fine.b} (${r.fineLines} lines) · slider ${r.ask.t}–${r.ask.b} · button ${r.cta.t}–${r.cta.b} · free ${r.free.b} · floor ${r.floor}${notes.length ? '  <<< ' + notes.join('; ') : ''}`);
    await p.screenshot({ path: `${OUT}/${w}x${h}.png` });
    await ctx.close();
  }
  console.log(bad ? `${bad} sizes with a problem` : 'all sizes: the button is on the first screen, nothing crosses or overlaps');
  await b.close();
})();
