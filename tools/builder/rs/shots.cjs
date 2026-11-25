// Redesign: screenshots of the main path, phone and desktop. node shots.cjs <outdir> [names,comma] [m|d]
const { launch, H } = require('../fx/lib.cjs');
const fs = require('fs');
const OUT = '/home/claude/w/shots/' + (process.argv[2] || 'rs-x');
const only = process.argv[3] && process.argv[3] !== 'all' ? process.argv[3].split(',') : null;
const sizes = ['m', 'd'].includes(process.argv[4]) ? [process.argv[4]] : ['m', 'd'];
fs.mkdirSync(OUT, { recursive: true });
const W = { ids: [42, 95], plan: [], pref: 'best' };
const PAGES = [
  ['home', '/', null],
  ['home-wallet', '/', W],
  ['wallet-q', '/my-wallet', null],
  ['wallet-result', '/my-wallet', { ids: [42], plan: [], pref: 'best' }],
  ['wallet-q2', '/my-wallet', null],
  ['offers', '/offers', null],
  ['shops', '/shops', W],
  ['shop', '/shops/noon', W],
  ['cards', '/cards', null],
  ['banks', '/banks', null],
];
(async () => {
  const b = await launch();
  for (const size of sizes) for (const [name, route, seed] of PAGES) {
    if (only && !only.includes(name)) continue;
    const ctx = await b.newContext(size === 'm' ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
    await ctx.route((u) => !u.toString().startsWith(H), (r) => r.abort());
    await ctx.addInitScript((seed) => { if (sessionStorage.getItem('seeded')) return; sessionStorage.setItem('seeded', '1'); if (seed) localStorage.setItem('rp-my-wallet', JSON.stringify(seed)); }, seed);
    const p = await ctx.newPage(); p.setDefaultTimeout(20000);
    const errs = []; p.on('pageerror', (e) => errs.push(String(e).slice(0, 160)));
    if (name === 'wallet-result' || name === 'wallet-q2') { await p.goto(H + '/my-wallet', { waitUntil: 'networkidle' }); try { await p.click((await p.locator('[data-testid=button-wallet-quick-none]').count()) ? '[data-testid=button-wallet-quick-none]' : '[data-testid=button-wallet-quick-cards-next]'); await p.waitForTimeout(400); if (name === 'wallet-result') { await p.click('[data-testid=button-wallet-quick-total-8000]'); await p.waitForTimeout(400); await p.click('[data-testid=button-wallet-quick-done]'); await p.waitForTimeout(4500); } } catch (e) { errs.push('flow ' + e.message.slice(0, 120)); } } else await p.goto(H + route, { waitUntil: 'networkidle' }).catch((e) => errs.push('goto ' + e.message.slice(0, 80)));
    await p.waitForTimeout(2600);
    const m = await p.evaluate(() => ({ sw: document.documentElement.scrollWidth, vw: innerWidth, h: document.documentElement.scrollHeight, fonts: [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family.replace(/"/g, '') + ' ' + f.weight).filter((v, i, a) => a.indexOf(v) === i).join(' | ') }));
    await p.screenshot({ path: `${OUT}/${name}-${size}.png` });
    if (process.argv.includes('full')) { const total = await p.evaluate(() => document.documentElement.scrollHeight); for (let y = 0; y < total; y += 500) { await p.evaluate((y) => scrollTo(0, y), y); await p.waitForTimeout(120); } await p.evaluate(() => scrollTo(0, 0)); await p.waitForTimeout(500); await p.screenshot({ path: `${OUT}/${name}-${size}-full.png`, fullPage: true }); }
    console.log(size, name, JSON.stringify(m), errs.length ? 'ERR ' + errs.join(' ; ') : '');
    await ctx.close();
  }
  await b.close();
})();
