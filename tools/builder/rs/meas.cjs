// node meas.cjs <width> <height> <selector...>  : boxes and a few computed styles on the home
const { launch, H } = require('../fx/lib.cjs');
(async () => {
  const [w, h, ...sels] = process.argv.slice(2);
  const b = await launch();
  const ctx = await b.newContext({ viewport: { width: +w, height: +h } });
  await ctx.route((u) => !u.toString().startsWith(H), (r) => r.abort());
  const p = await ctx.newPage();
  await p.goto(H + '/', { waitUntil: 'networkidle' }); await p.waitForTimeout(1500);
  for (const s of sels) {
    const r = await p.evaluate((s) => [...document.querySelectorAll(s)].slice(0, 6).map((e) => { const b = e.getBoundingClientRect(); const c = getComputedStyle(e); return `${e.tagName.toLowerCase()}.${String(e.className).slice(0, 40)} x${Math.round(b.left)} y${Math.round(b.top + scrollY)} w${Math.round(b.width)} h${Math.round(b.height)} disp:${c.display} maxw:${c.maxWidth} fs:${c.fontSize} fw:${c.fontWeight} m:${c.margin} p:${c.padding}`; }), s);
    console.log(s + '\n  ' + r.join('\n  '));
  }
  await b.close();
})();
