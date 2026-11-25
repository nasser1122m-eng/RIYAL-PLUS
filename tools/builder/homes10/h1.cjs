// Close look at each page's main headline at a computer and a phone width: node h1.cjs <name,name|all> [outDir]
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const ROOT = '/tmp/claude-0/-home-claude/edffde75-55e6-5cf6-b48d-19453c8e87aa/scratchpad/canvas/project';
const BLOBS = JSON.parse(fs.readFileSync('/home/claude/w/homes/blobs.json', 'utf8')); const ASSETS = '/home/claude/w/homes/assets/';
const OUT = process.argv[3] || '/home/claude/w/homes/h1'; fs.mkdirSync(OUT, { recursive: true });
const TYPES = { '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg' };
(async () => {
  const which = (process.argv[2] || 'all').split(',');
  const files = fs.readdirSync(ROOT).filter((f) => f.endsWith('.dc.html') && !/Phone/.test(f) && (which[0] === 'all' || which.includes(f.replace('.dc.html', ''))));
  const b = await chromium.launch();
  for (const f of files) {
    const name = f.replace('.dc.html', ''); const html = fs.readFileSync(path.join(ROOT, f), 'utf8');
    for (const [tag, w, h, mobile] of [['d', 1440, 900, false], ['m', 390, 844, true]]) {
      const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, isMobile: mobile, hasTouch: mobile });
      const p = await ctx.newPage();
      await p.route('**/*', (r) => { const u = new URL(r.request().url());
        if (u.pathname.startsWith('/_blob/')) { const file = BLOBS[u.pathname.slice(7)]; return file ? r.fulfill({ path: ASSETS + file, contentType: TYPES[path.extname(file)] }) : r.fulfill({ status: 404, body: '' }); }
        if (u.pathname.endsWith('/page.html')) return r.fulfill({ contentType: 'text/html; charset=utf-8', body: html.replace('<meta charset="utf-8">', '<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">') });
        if (u.pathname.endsWith('support.js')) return r.fulfill({ contentType: 'text/javascript', body: '' });
        return r.abort(); });
      await p.goto('http://preview.local/page.html'); await p.waitForTimeout(500);
      const q = await p.evaluate(() => { const e = document.querySelector('h1'); const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return { x: r.left, y: r.top + scrollY, w: r.width, h: r.height, fs: cs.fontSize, lh: cs.lineHeight }; });
      const pad = 14; const clip = { x: Math.max(0, q.x - pad), y: Math.max(0, q.y - pad), width: Math.min(w, q.w + pad * 2), height: q.h + pad * 2 };
      await p.screenshot({ path: `${OUT}/${name}-${tag}.png`, clip, fullPage: true });
      console.log(name, tag, 'font', q.fs, 'line', q.lh, 'box', Math.round(q.w) + 'x' + Math.round(q.h));
      await ctx.close();
    }
  }
  await b.close();
})();
