// Side gutters on a phone: where the logo, the title and the first cards start and end, on each of the screens.
const { launch, H } = require('../fx/lib.cjs');
(async () => {
  const b = await launch();
  for (const vw of [390, 1280]) {
  const ctx = await b.newContext({ viewport: { width: vw, height: 844 }, isMobile: vw < 500, hasTouch: vw < 500 });
  await ctx.route((u) => !u.toString().startsWith(H), (r) => r.abort());
  const p = await ctx.newPage();
  await p.goto(H + '/robots.txt');
  await p.evaluate(() => { localStorage.setItem('rp-my-wallet', JSON.stringify({ ids: [42], plan: [], pref: 'best' })); localStorage.setItem('rp-my-wallet-asked', '1'); sessionStorage.setItem('rp-landed', '1'); });
  for (const route of ['/', '/harvest', '/my-wallet', '/offers', '/shops', '/my-wallet/subscriptions', '/browse', '/style']) {
    await p.goto(H + route, { waitUntil: 'networkidle' }).catch(() => {}); await p.waitForTimeout(1500);
    const r = await p.evaluate(() => {
      const vw = innerWidth; const out = [];
      const add = (name, el) => { if (!el) return; const q = el.getBoundingClientRect(); if (q.width < 2) return; out.push(`${name}:${Math.round(q.left)}|${Math.round(vw - q.right)}`); };
      add('logo', document.querySelector('.rp-shell-header .rp-shell-logo'));
      add('h1', document.querySelector('main h1'));
      const main = document.querySelector('main'); if (!main) return out;
      // the widest boxed things in the first two screens
      const seen = new Set();
      for (const el of main.querySelectorAll('section, .k-panel, .sf-card, .sf-ask, .sf-cta, .ws-hero, .hv-step, a.ot-tile, a.sh-tile--one, .wb-deal, li, .k-card, .sh-tabs, .mw-search, input, .k-btn')) {
        const q = el.getBoundingClientRect(); if (q.width < vw * 0.5 || q.top > 1600 || q.height < 20) continue;
        const cs = getComputedStyle(el); if (cs.borderTopWidth === '0px' && cs.backgroundColor === 'rgba(0, 0, 0, 0)') continue;
        const key = `${Math.round(q.left)}|${Math.round(vw - q.right)}`; if (seen.has(key)) continue; seen.add(key);
        out.push(`${el.tagName.toLowerCase()}.${String(el.className).split(' ')[0]}:${key}`);
      }
      return out;
    });
    console.log(String(vw).padEnd(5), route.padEnd(26), r.join('  '));
  }
  await ctx.close();
  }
  await b.close();
})();
