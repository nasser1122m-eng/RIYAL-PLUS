// My own preview of the pages I am writing: each .dc.html drawn at a computer and a phone width, with the uploaded
// pictures served from their local copies. node render.cjs <name|all> [outDir]
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const ROOT = '/tmp/claude-0/-home-claude/edffde75-55e6-5cf6-b48d-19453c8e87aa/scratchpad/canvas/project';
const BLOBS = JSON.parse(fs.readFileSync('/home/claude/w/homes/blobs.json', 'utf8')); const ASSETS = '/home/claude/w/homes/assets/';
const OUT = process.argv[3] || '/home/claude/w/homes/shots'; fs.mkdirSync(OUT, { recursive: true });
const TYPES = { '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg' };
(async () => {
  const which = process.argv[2] || 'all';
  const files = fs.readdirSync(ROOT).filter((f) => f.endsWith('.dc.html') && !/Phone/.test(f) && (which === 'all' || f === which + '.dc.html'));
  const b = await chromium.launch();
  for (const f of files) {
    const name = f.replace('.dc.html', ''); const html = fs.readFileSync(path.join(ROOT, f), 'utf8'); const line = [name];
    for (const [tag, w, h, dsf, mobile] of [['d', 1440, 900, 1, false], ['m', 390, 844, 2, true]]) {
      const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dsf, isMobile: mobile, hasTouch: mobile });
      const p = await ctx.newPage(); const errs = [];
      p.on('console', (m) => { if (m.type() === 'error' && !/support\.js|fonts\.g|ERR_|Failed to load resource/.test(m.text())) errs.push(m.text().slice(0, 120)); });
      await p.route('**/*', (r) => { const u = new URL(r.request().url());
        if (u.pathname.startsWith('/_blob/')) { const file = BLOBS[u.pathname.slice(7)]; return file ? r.fulfill({ path: ASSETS + file, contentType: TYPES[path.extname(file)] }) : r.fulfill({ status: 404, body: '' }); }
        if (u.pathname.endsWith('/page.html')) return r.fulfill({ contentType: 'text/html; charset=utf-8', body: html.replace('<meta charset="utf-8">', '<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">') });
        if (u.pathname.endsWith('support.js')) return r.fulfill({ contentType: 'text/javascript', body: '' });
        return r.abort(); });
      await p.goto('http://preview.local/page.html'); await p.waitForTimeout(700);
      const m = await p.evaluate(() => { const de = document.documentElement; const small = [...document.querySelectorAll('body *')].filter((e) => e.children.length === 0 && (e.textContent || '').trim() && parseFloat(getComputedStyle(e).fontSize) < 13 && e.getBoundingClientRect().width > 0).length;
        const broken = [...document.images].filter((i) => !i.naturalWidth).length;
        const taps = [...document.querySelectorAll('a, button, input, summary')].filter((e) => { const q = e.getBoundingClientRect(); return q.width > 0 && (q.height < 43.5 || q.width < 43.5) && !(e.closest('p, li') && getComputedStyle(e).display.startsWith('inline')); }).length;
        const out = [...document.querySelectorAll('body *')].filter((e) => { const q = e.getBoundingClientRect(); return q.width > 0 && (q.left < -1 || q.right > innerWidth + 1); }).length;
        return { h: de.scrollHeight, sw: de.scrollWidth, small, broken, taps, out }; });
      await p.screenshot({ path: `${OUT}/${name}-${tag}.png` });
      await p.screenshot({ path: `${OUT}/${name}-${tag}-full.png`, fullPage: true });
      line.push(`${tag}: h ${m.h}${m.sw > w ? ' SIDEWAYS ' + m.sw : ''}${m.small ? ' small-text ' + m.small : ''}${m.broken ? ' broken-img ' + m.broken : ''}${m.taps ? ' small-taps ' + m.taps : ''}${m.out ? ' OUTSIDE ' + m.out : ''}${errs.length ? ' errors ' + errs.join(' | ') : ''}`);
      await ctx.close();
    }
    console.log(line.join('  ·  '));
  }
  await b.close();
})();
