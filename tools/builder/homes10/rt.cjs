// Draw each page twice: with an empty stand-in for the canvas runtime (my earlier previews) and with the canvas's own runtime file.
// node rt.cjs <runtime.js path> [name,name|all]
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path'); const crypto = require('crypto');
const ROOT = '/tmp/claude-0/-home-claude/edffde75-55e6-5cf6-b48d-19453c8e87aa/scratchpad/canvas/project';
const BLOBS = JSON.parse(fs.readFileSync('/home/claude/w/homes/blobs.json', 'utf8')); const ASSETS = '/home/claude/w/homes/assets/';
const RUNTIME = fs.readFileSync(process.argv[2], 'utf8'); const OUT = '/home/claude/w/homes/rt'; fs.mkdirSync(OUT, { recursive: true });
const TYPES = { '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg' };
(async () => {
  const which = (process.argv[3] || 'all').split(',');
  const files = fs.readdirSync(ROOT).filter((f) => f.endsWith('.dc.html') && (which[0] === 'all' || which.includes(f.replace('.dc.html', '')))).sort();
  const b = await chromium.launch();
  for (const f of files) {
    const name = f.replace('.dc.html', ''); const html = fs.readFileSync(path.join(ROOT, f), 'utf8'); const isPhone = /Phone/.test(name);
    const sizes = isPhone ? [['p', 390, 844]] : [['d', 1440, 900], ['m', 390, 844]];
    for (const [tag, w, h] of sizes) {
      const row = {};
      for (const mode of ['stub', 'real']) {
        const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
        const p = await ctx.newPage(); const errs = []; const blocked = [];
        p.on('pageerror', (e) => errs.push('pageerror: ' + String(e.message).slice(0, 160)));
        p.on('console', (m) => { if (m.type() === 'error') errs.push('console: ' + m.text().slice(0, 160)); });
        await p.route('**/*', (r) => { const u = new URL(r.request().url());
          if (u.pathname.startsWith('/_blob/')) { const file = BLOBS[u.pathname.slice(7)]; return file ? r.fulfill({ path: path.resolve(ASSETS, file), contentType: TYPES[path.extname(file)] }) : r.fulfill({ status: 404, body: '' }); }
          if (u.pathname.endsWith('/page.html')) return r.fulfill({ contentType: 'text/html; charset=utf-8', body: html.replace('<meta charset="utf-8">', '<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">') });
          if (u.pathname.endsWith('support.js')) return r.fulfill({ contentType: 'text/javascript', body: mode === 'real' ? RUNTIME : '' });
          blocked.push(u.host + u.pathname.slice(0, 40)); return r.abort(); });
        await p.goto('http://preview.local/page.html'); await p.waitForTimeout(1500);
        const q = await p.evaluate(() => { const t = document.body.innerText.replace(/\s+/g, ' ').trim(); const imgs = [...document.images];
          return { h: document.documentElement.scrollHeight, w: document.documentElement.scrollWidth, text: t, imgs: imgs.length, broken: imgs.filter((i) => !i.complete || !i.naturalWidth).length,
            xdc: !!document.querySelector('x-dc'), helmet: !!document.querySelector('helmet'), root: (document.querySelector('#top') || document.body.firstElementChild || {}).tagName, links: document.querySelectorAll('a').length, buttons: document.querySelectorAll('button').length, inputs: document.querySelectorAll('input').length, headStyles: document.head.querySelectorAll('style,link[rel=stylesheet]').length }; });
        row[mode] = { ...q, hash: crypto.createHash('md5').update(q.text).digest('hex').slice(0, 8), len: q.text.length, errs: [...new Set(errs)], blocked: [...new Set(blocked)] };
        await p.screenshot({ path: `${OUT}/${name}-${tag}-${mode}.png`, fullPage: true });
        await ctx.close();
      }
      const s = row.stub, r = row.real; const same = s.hash === r.hash && s.h === r.h && s.imgs === r.imgs && r.broken === 0 && s.w === r.w;
      console.log(`${name} ${tag}  ${same ? 'SAME' : 'DIFF'}  h ${s.h}/${r.h}  w ${s.w}/${r.w}  text ${s.len}/${r.len} ${s.hash}/${r.hash}  imgs ${s.imgs}/${r.imgs} broken ${r.broken}  a ${s.links}/${r.links} btn ${s.buttons}/${r.buttons} in ${s.inputs}/${r.inputs}  real: x-dc ${r.xdc} helmet ${r.helmet} headStyles ${r.headStyles}`);
      if (r.errs.length) console.log('   real errors:', r.errs.slice(0, 4).join(' | '));
      if (r.blocked.length) console.log('   real asked for:', r.blocked.slice(0, 6).join(' , '));
    }
  }
  await b.close();
})();
