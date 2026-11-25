// Print the markup of chosen parts, to style them: node dom3.cjs <route> <selector> [n]
const { launch, H } = require('../fx/lib.cjs');
(async () => {
  const b = await launch();
  const ctx = await b.newContext({ viewport: { width: Number(process.argv[5] || 390), height: 844 }, isMobile: !process.argv[5], hasTouch: !process.argv[5] });
  await ctx.route((u) => !u.toString().startsWith(H), (r) => r.abort());
  const p = await ctx.newPage();
  await p.goto(H + '/robots.txt');
  await p.evaluate(() => { localStorage.setItem('rp-my-wallet', JSON.stringify({ ids: [42], plan: [], pref: 'best' })); localStorage.setItem('rp-my-wallet-asked', '1'); sessionStorage.setItem('rp-landed', '1'); });
  await p.goto(H + process.argv[2], { waitUntil: 'networkidle' }); await p.waitForTimeout(1800);
  const r = await p.evaluate(([sel, n]) => [...document.querySelectorAll(sel)].slice(0, n).map((e) => e.outerHTML.replace(/<svg[\s\S]*?<\/svg>/g, '<svg/>').replace(/\s(style|data-[a-z-]+|aria-[a-z-]+|loading|decoding|width|height|referrerpolicy|target|rel|srcset|sizes)="[^"]*"/g, '').replace(/src="[^"]{40,}"/g, 'src="…"').replace(/href="[^"]{60,}"/g, 'href="…"')), [process.argv[3], Number(process.argv[4] || 1)]);
  console.log(r.join('\n---\n'));
  await b.close();
})();
