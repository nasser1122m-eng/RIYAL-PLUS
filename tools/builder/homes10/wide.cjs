// Which elements are wider than the phone screen, or start outside it? node wide.cjs <name>
const { chromium } = require('playwright'); const fs = require('fs');
(async () => { const html = fs.readFileSync('/tmp/claude-0/-home-claude/edffde75-55e6-5cf6-b48d-19453c8e87aa/scratchpad/canvas/project/' + process.argv[2] + '.dc.html', 'utf8').replace('<meta charset="utf-8">', '<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">');
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }); const p = await ctx.newPage();
  await p.route('**/*', (r) => r.request().url().endsWith('/page.html') ? r.fulfill({ contentType: 'text/html; charset=utf-8', body: html }) : r.abort());
  await p.goto('http://preview.local/page.html'); await p.waitForTimeout(500);
  console.log((await p.evaluate(() => [...document.querySelectorAll('body *')].map((e) => { const q = e.getBoundingClientRect(); return { e, q }; }).filter(({ q }) => q.width > 0 && (q.left < -1 || q.right > innerWidth + 1)).slice(0, 14).map(({ e, q }) => `${e.tagName.toLowerCase()} x${Math.round(q.left)}..${Math.round(q.right)} w${Math.round(q.width)} «${(e.textContent || '').trim().slice(0, 30)}»`))).join('\n') || 'nothing outside the screen');
  await b.close(); })();
