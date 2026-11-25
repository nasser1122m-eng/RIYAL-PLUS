// «خفّض فواتيرك» by type (21 Nov 2026): checks and pictures. node subs.cjs <outdir>
const { launch, H } = require('../fx/lib.cjs');
const fs = require('fs');
const OUT = '/home/claude/w/shots/' + (process.argv[2] || 'subs-x');
fs.mkdirSync(OUT, { recursive: true });
let bad = 0;
const ok = (name, pass, extra = '') => { if (!pass) bad++; console.log((pass ? 'ok   ' : 'FAIL ') + name + (extra ? '  ' + extra : '')); };
const T = (id) => `[data-testid=${id}]`;

(async () => {
  const b = await launch();
  const mk = async (size) => {
    const phone = size === 'phone';
    const ctx = await b.newContext(phone ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1280, height: 860 }, deviceScaleFactor: 1 });
    await ctx.route((u) => !u.toString().startsWith(H), (r) => r.abort());
    const p = await ctx.newPage(); p.setDefaultTimeout(20000);
    p.errs = []; p.on('pageerror', (e) => p.errs.push(String(e).slice(0, 200)));
    p.on('console', (m) => { if (m.type() === 'error' && !/net::ERR_FAILED|Failed to load resource/.test(m.text())) p.errs.push('console: ' + m.text().slice(0, 200)); });
    return { ctx, p };
  };
  const read = (p) => p.evaluate(() => {
    const q = (s) => document.querySelector(s);
    const vis = (e) => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' && !e.closest('details:not([open]) > :not(summary)'); };
    const small = [...document.querySelectorAll('[data-testid=wallet-subs] *')].filter((e) => vis(e) && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())).map((e) => ({ fs: parseFloat(getComputedStyle(e).fontSize), t: e.textContent.trim().slice(0, 24) })).filter((x) => x.fs < 13);
    const clipped = [...document.querySelectorAll('.wp-logo--name')].filter(vis).filter((e) => e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1).map((e) => e.textContent.trim());
    const filled = [...document.querySelectorAll('[data-testid=wallet-subs] .k-btn--primary')].filter(vis).map((e) => e.textContent.trim());
    return {
      yearly: q('[data-testid=subs-yearly] b')?.textContent, monthly: q('[data-testid=subs-monthly]')?.textContent.trim(), save: q('[data-testid=subs-save] b')?.textContent ?? null,
      example: q('[data-testid=subs-hero]').textContent.includes('مثال'), title: q('[data-testid=subs-open-title]')?.textContent.trim(),
      kinds: [...document.querySelectorAll('[data-testid=subs-kinds] button')].map((x) => x.textContent.trim()), on: [...document.querySelectorAll('[data-testid=subs-kinds] button[aria-pressed=true]')].map((x) => x.textContent.trim()),
      tips: [...document.querySelectorAll('[data-testid=subs-stream-tips] > li')].map((l) => l.querySelector('.wb-deal-title').textContent.trim() + ' | ' + l.querySelector('.wb-deal-stub').textContent.trim()),
      offers: [...document.querySelectorAll('[data-testid=subs-offers] > li')].map((l) => l.querySelector('.wb-deal-title').textContent.trim() + ' | ' + l.querySelector('.wb-deal-line').textContent.trim()),
      services: [...document.querySelectorAll('.wb-streams > li')].map((l) => l.querySelector('.wb-stream-words b').textContent.trim() + ' ' + l.querySelector('.wb-stream-words span').textContent.trim()),
      deals: document.querySelectorAll('[data-testid=subs-mobile-deals] > li').length, sw: document.documentElement.scrollWidth - innerWidth, small, clipped, filled,
      best: q('[data-testid=link-subs-best]')?.textContent.trim() ?? null, bestHref: q('[data-testid=link-subs-best]')?.getAttribute('href') ?? null,
    };
  });
  const kind = async (p, id) => { await p.click(T(`button-subs-kind-${id}`)); await p.waitForTimeout(250); };
  const shot = async (p, name, full = false) => { await p.evaluate(() => scrollTo(0, 0)); await p.waitForTimeout(250); await p.screenshot({ path: `${OUT}/${name}.png`, fullPage: full }); };

  for (const size of ['phone', 'wide']) {
    const { ctx, p } = await mk(size);
    await p.goto(H + '/my-wallet/subscriptions', { waitUntil: 'networkidle' }); await p.waitForTimeout(1800);

    // 1. as it opens: the example, the phone line open, eight types in one row
    const a = await read(p);
    ok(`${size} opens on the phone line with the example, as before`, a.yearly === '2,700' && a.example && a.deals === 3 && a.title === 'جوالك' && a.on.join() === 'الجوال', JSON.stringify({ y: a.yearly, save: a.save, title: a.title, on: a.on, m: a.monthly }));
    ok(`${size} eight types in one row, in the agreed order`, a.kinds.join('|') === 'الجوال|المشاهدة|الموسيقى|التخزين|الألعاب|التوصيل|البرامج|فواتير البيت', a.kinds.join('|'));
    ok(`${size} one filled button, no sideways page scroll, no text under 13px`, a.filled.length === 1 && a.sw <= 0 && a.small.length === 0, JSON.stringify({ filled: a.filled, sw: a.sw, small: a.small.slice(0, 4) }));
    if (size === 'phone') {
      const row = await p.evaluate(() => { const r = document.querySelector('[data-testid=subs-kinds]'); const first = r.firstElementChild.getBoundingClientRect(); return { scrolls: r.scrollWidth > r.clientWidth + 4, top: Math.round(r.getBoundingClientRect().top), firstInView: first.left >= 0 && first.right <= innerWidth }; });
      ok('phone the row of types is dragged sideways (wider than the screen), and starts with the phone line in view', row.scrolls && row.firstInView, JSON.stringify(row));
    }
    await shot(p, `${size}-1-opens`);
    await shot(p, `${size}-1-opens-full`, true);

    // 2. every kind opens with its companies; nothing is cut on a name tile
    const want = { video: 7, music: 3, cloud: 2, games: 2, delivery: 2, apps: 3 };
    const seen = {}; const cut = []; const offers = {};
    for (const k of Object.keys(want)) { await kind(p, k); const r = await read(p); seen[k] = r.services.length; cut.push(...r.clipped); offers[k] = r.offers.map((o) => o.split(' | ')[0]); if (r.sw > 0) cut.push('sideways:' + k); }
    ok(`${size} each kind lists its companies`, JSON.stringify(seen) === JSON.stringify(want), JSON.stringify(seen));
    ok(`${size} no company name is cut on its tile`, cut.length === 0, cut.join(', '));
    ok(`${size} published offers sit with their kind, with the last day when the page gave one`, JSON.stringify(offers) === JSON.stringify({ video: ['OSN+‎'], music: [], cloud: [], games: ['PlayStation Plus'], delivery: ['Amazon Prime'], apps: ['Adobe', 'Canva'] }), JSON.stringify(offers));
    await kind(p, 'games'); const g = await read(p);
    ok(`${size} the PlayStation offer says its last day`, /ينتهي 30 نوفمبر/.test(g.offers.join(' ')) && /حسب شروط PlayStation Plus/.test(g.offers.join(' ')), g.offers.join(' '));

    // 3. his own picks: a plan each, the suggestions under the open type, the total
    await kind(p, 'mobile'); await p.click(T('button-subs-brand-zain')); await p.click(T('button-subs-plan-zain-250')); await p.click(T('button-subs-need-30'));
    await kind(p, 'video'); for (const s of ['netflix', 'disney', 'youtube', 'thmanyah']) await p.click(T(`button-subs-stream-${s}`));
    await p.click(T('button-subs-stream-netflix-premium')); await p.click(T('button-subs-stream-thmanyah-premium'));
    await shot(p, `${size}-2-video`); await shot(p, `${size}-2-video-full`, true);
    await kind(p, 'music'); await p.click(T('button-subs-stream-spotify'));
    await kind(p, 'games'); await p.click(T('button-subs-stream-ps-plus')); await p.click(T('button-subs-stream-ps-plus-extra'));
    await shot(p, `${size}-3-games`);
    await kind(p, 'apps'); await p.click(T('button-subs-stream-adobe')); await p.click(T('button-subs-stream-microsoft-365'));
    await shot(p, `${size}-4-apps-full`, true);
    await kind(p, 'delivery'); await p.click(T('button-subs-stream-amazon-prime')); await p.click(T('button-subs-stream-noon-one'));
    await kind(p, 'cloud'); await p.click(T('button-subs-stream-icloud')); await p.click(T('button-subs-stream-icloud-200gb')); await p.waitForTimeout(300);
    const c = await read(p);
    // 250 + netflix 71 + disney 49.99 + youtube 29.99 + thmanyah 70 + spotify 23.99 + ps extra 49.99 + photoshop 99.11 + ms personal 42.99 + prime 16 + noon 29 + icloud 12.99 = 745.05 a month
    const monthly = 250 + 71 + 49.99 + 29.99 + 70 + 23.99 + 49.99 + 99.11 + 42.99 + 16 + 29 + 12.99;
    // zain 250 → cheapest covering 30GB; netflix 264; disney 149.98; youtube→lite 156; thmanyah yearly 140; spotify (YouTube Music) 287.88; ps extra yearly 199.89; photoshop→photography 155.28; ms personal 85.89; prime 52
    const tipSum = 264 + (49.99 * 12 - 449.9) + 156 + 140 + 23.99 * 12 + (49.99 * 12 - 399.99) + (99.11 - 86.17) * 12 + (42.99 * 12 - 429.99) + 52;
    const mobileSave = (250 - 113.85) * 12;
    const round = (n) => Math.round(n).toLocaleString('en-US');
    ok(`${size} his picks add up to the yearly total`, c.yearly === round(monthly * 12) && !c.example, JSON.stringify({ got: c.yearly, want: round(monthly * 12), m: c.monthly }));
    ok(`${size} the saving is the phone plan plus one suggestion a company`, c.save === round(mobileSave + tipSum) && c.tips.length === 10 && /^جوالك: سلام · سولو 99/.test(c.tips[0]), JSON.stringify({ got: c.save, want: round(mobileSave + tipSum), n: c.tips.length, first: c.tips[0] }));
    const shown = c.tips.map((t) => Number((t.split(' | ')[1].match(/[\d,]+/) || ['0'])[0].replace(/,/g, ''))).reduce((x, y) => x + y, 0);
    ok(`${size} the savings listed under the open type add up to the number at the top (to the riyal, after rounding each)`, Math.abs(shown - Number(c.save.replace(/,/g, ''))) <= 5, `${shown} vs ${c.save}`);
    ok(`${size} Spotify beside YouTube Premium: one suggestion, the music app it already has`, c.tips.filter((t) => /Spotify/.test(t)).length === 1 && /Spotify: يغنيك عنه YouTube Music \| وفّر288ريال بالسنة/.test(c.tips.join(' ; ').replace(/\s+(?=\d)|(?<=\d)\s+/g, '')), c.tips.filter((t) => /Spotify|YouTube/.test(t)).join(' ; '));
    ok(`${size} the numbers on the types say how many he has in each`, (await p.evaluate(() => [...document.querySelectorAll('[data-testid=subs-kinds] button')].map((x) => x.querySelector('i')?.textContent ?? '0').join(''))) === '04111220', await p.evaluate(() => [...document.querySelectorAll('[data-testid=subs-kinds] button')].map((x) => x.querySelector('i')?.textContent ?? '0').join('')));
    ok(`${size} the one filled button leads to the biggest saving's page`, c.filled.length === 1 && /الباقة عند سلام/.test(c.best || '') && /salam\.sa/.test(c.bestHref || ''), `${c.best} ${c.bestHref}`);
    await shot(p, `${size}-5-picked-full`, true);

    // 4. the home bills: only the ones with a way down, each with its ways
    await kind(p, 'bills');
    await p.fill(T('input-subs-bill-power'), '300'); await p.fill(T('input-subs-bill-water'), '٥٠'); await p.fill(T('input-subs-bill-rent'), '30000'); await p.fill(T('input-subs-bill-help'), '12x9'); await p.waitForTimeout(300);
    const d = await read(p);
    const typed = 300 * 12 + 50 * 12 + 30000 + 129 * 12;
    ok(`${size} typed bills join the total: monthly ones twelve times, the yearly one once; Arabic digits and stray letters are read`, Number(d.yearly.replace(/,/g, '')) === Math.round(monthly * 12 + typed) && d.save === c.save, JSON.stringify({ got: d.yearly, want: Math.round(monthly * 12 + typed), help: await p.inputValue(T('input-subs-bill-help')), water: await p.inputValue(T('input-subs-bill-water')) }));
    const rowsNow = await p.evaluate(() => [...document.querySelectorAll('[data-testid=subs-bills] > li')].map((l) => l.querySelector('.wb-bill-head label').textContent.trim() + ':' + l.querySelector('.wb-bill-field span').textContent.trim().replace('ريال ', '') + ':' + l.querySelector('.wb-bill-more span').textContent.trim()).join('|'));
    ok(`${size} four home bills, each says month or year and how many ways it has; the removed ones are gone`, rowsNow === 'الكهرباء:بالشهر:4|الماء:بالشهر:3|العمالة المنزلية:بالشهر:3|الإيجار:بالسنة:3', rowsNow);
    // electricity opens first, with his own figure after 1 January 2027
    const pw = await p.evaluate(() => ({ open: [...document.querySelectorAll('[data-testid=subs-bills] > li.is-open')].map((l) => l.getAttribute('data-testid')), fig: document.querySelector('[data-testid=subs-power-figure]')?.textContent, text: document.querySelector('[data-testid=subs-power-next]')?.textContent.replace(/\s+/g, ' ') ?? '' }));
    ok(`${size} electricity is open first: 300 a month becomes 431 after 1 January 2027, marked as an estimate, with the company's calculator`, pw.open.join() === 'subs-bill-power' && pw.fig === '431' && /تقدير/.test(pw.text) && /1,566 ريال زيادة بالسنة/.test(pw.text) && /حاسبة السعودية للطاقة/.test(pw.text), JSON.stringify(pw).slice(0, 300));
    await p.click(T('button-subs-breaker-ge300')); await p.waitForTimeout(200);
    ok(`${size} a bigger breaker adds its fixed charge`, (await p.textContent(T('subs-power-figure'))) === '465', await p.textContent(T('subs-power-figure')));
    await p.click(T('button-subs-breaker-lt100'));
    const srcOk = await p.evaluate(() => [...document.querySelectorAll('[data-testid=subs-fixes-power] .wb-fix')].every((f) => [...f.querySelectorAll('a')].some((a) => /المصدر/.test(a.textContent) && /^https:\/\//.test(a.getAttribute('href')))));
    ok(`${size} every way carries its official source`, srcOk, '');
    await shot(p, `${size}-6-bills`); await shot(p, `${size}-6-bills-full`, true);
    // one bill open at a time; the ready message is on the page and copies
    await p.click(T('button-subs-fixes-help')); await p.waitForTimeout(250);
    const hp = await p.evaluate(() => ({ open: [...document.querySelectorAll('[data-testid=subs-bills] > li.is-open')].map((l) => l.getAttribute('data-testid')), fixes: [...document.querySelectorAll('[data-testid=subs-fixes-help] .wb-fix-title')].map((x) => x.textContent.trim()), msg: document.querySelector('[data-testid=subs-fixes-help] .wb-fix-msg p')?.textContent ?? '' }));
    ok(`${size} one bill open at a time; home help shows Musaned, the ministry's cap, the hourly way, and a message to send`, hp.open.join() === 'subs-bill-help' && hp.fixes.length === 3 && /مساند/.test(hp.fixes[0]) && /السلام عليكم/.test(hp.msg), JSON.stringify(hp).slice(0, 260));
    await shot(p, `${size}-7-help-full`, true);
    // a due day: the bill shows as coming, and the reminder is a calendar file for his own phone
    await p.click(T('button-subs-fixes-power')); await p.waitForTimeout(200);
    const today = new Date(Date.now() + 3 * 3600 * 1000); const inThree = new Date(today.getTime() + 3 * 86400000).getUTCDate();
    const day = inThree <= 28 ? inThree : 1;
    ok(`${size} the reminder waits for a day`, await p.isDisabled(T('button-subs-remind-power')), '');
    await p.selectOption(T('select-subs-due-power'), String(day)); await p.waitForTimeout(250);
    const soon = (await p.textContent(T('subs-soon')).catch(() => '')) || '';
    ok(`${size} a bill due within two weeks shows under «الجاية»`, /الجاية/.test(soon) && /الكهرباء/.test(soon), soon);
    const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 8000 }).catch(() => null), p.click(T('button-subs-remind-power'))]);
    const ics = dl ? require('fs').readFileSync(await dl.path(), 'utf8') : '';
    ok(`${size} «ذكّرني» hands him a calendar file: the bill's day every month, an alert three days ahead`, !!dl && /riyalplus-power\.ics$/.test(dl.suggestedFilename()) && new RegExp(`RRULE:FREQ=MONTHLY;BYMONTHDAY=${day}\\r\\n`).test(ics) && /TRIGGER:-P3D/.test(ics), dl ? dl.suggestedFilename() : 'no download');
    ok(`${size} home bills: no sideways scroll, no small text, inputs at 16px or more`, (await read(p)).sw <= 0 && (await read(p)).small.length === 0 && (await p.evaluate(() => [...document.querySelectorAll('.wb-bill-field input, .wb-due select, .wb-due input')].every((i) => parseFloat(getComputedStyle(i).fontSize) >= 16))), JSON.stringify((await read(p)).small.slice(0, 3)));

    // 5. kept in this browser, and nothing about the amounts leaves it
    const sent = []; p.on('request', (r) => { if (r.method() === 'POST') sent.push(r.url().replace(H, '') + ' ' + (r.postData() || '').slice(0, 300)); });
    await p.fill(T('input-subs-bill-water'), '77'); await p.waitForTimeout(600);
    await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(1500);
    const e = await read(p);
    const typed2 = 300 * 12 + 77 * 12 + 30000 + 129 * 12;
    ok(`${size} his picks and amounts are kept in this browser`, Number(e.yearly.replace(/,/g, '')) === Math.round(monthly * 12 + typed2) && !e.example, e.yearly);
    await kind(p, 'bills');
    ok(`${size} the kept amounts and the due day are back`, (await p.inputValue(T('input-subs-bill-rent'))) === '30000' && (await p.inputValue(T('input-subs-bill-water'))) === '77' && (await p.inputValue(T('select-subs-due-power'))) === String(day), '');
    ok(`${size} no amount is sent anywhere`, !sent.some((s) => /30000|"77"|:77\b|bills|due/.test(s)), sent.join(' ; ').slice(0, 300));
    // a bill typed higher than it was when the page opened is said to have gone up
    await p.fill(T('input-subs-bill-power'), '360'); await p.waitForTimeout(250);
    ok(`${size} a bill typed higher than last time says by how much`, /زادت الفاتورة 60 ريال/.test((await p.textContent(T('subs-rose-power')).catch(() => '')) || ''), (await p.textContent(T('subs-rose-power')).catch(() => '')) || '');
    await p.fill(T('input-subs-bill-power'), '300'); await p.waitForTimeout(200);
    ok(`${size} no page errors`, p.errs.length === 0, p.errs.join(' | '));


    // 6. the sources: every company with the day it was read
    await p.click(`${T('subs-sources')} summary`); await p.waitForTimeout(200);
    const src = await p.evaluate(() => [...document.querySelectorAll('[data-testid=subs-sources] li')].map((l) => l.textContent.trim()));
    ok(`${size} sources: 24 companies, each with its read date and its own link`, src.length === 24 && src.every((s) => /· (20|21) نوفمبر$/.test(s)) && /حلول فواتير البيت من صفحات الجهات الرسمية.*22 نوفمبر/.test(await p.textContent(T('subs-sources'))) && (await p.evaluate(() => [...document.querySelectorAll('[data-testid=subs-sources] li a')].every((a) => /^https:\/\//.test(a.getAttribute('href'))))), src.slice(0, 3).join(' ; ') + ' … ' + src.length);
    await ctx.close();
  }
  await b.close();
  console.log(bad ? `\n${bad} FAILED` : '\nall passed');
  process.exit(bad ? 1 : 0);
})();
