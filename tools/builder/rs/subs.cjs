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

    // 4. the home bills: the two with other sellers open on «بدائل أرخص», the three others on their ways
    await kind(p, 'bills');
    await p.fill(T('input-subs-bill-power'), '300'); await p.fill(T('input-subs-bill-water'), '٥٠'); await p.fill(T('input-subs-bill-rent'), '30000'); await p.fill(T('input-subs-bill-help'), '3000'); await p.fill(T('input-subs-bill-gym'), '4x00'); await p.waitForTimeout(300);
    const d = await read(p);
    const typed = 300 * 12 + 50 * 12 + 30000 + 3000 * 12 + 400 * 12;
    ok(`${size} typed bills join the total: monthly ones twelve times, the yearly one once; Arabic digits and stray letters are read`, Number(d.yearly.replace(/,/g, '')) === Math.round(monthly * 12 + typed) && d.save === c.save, JSON.stringify({ got: d.yearly, want: Math.round(monthly * 12 + typed), gym: await p.inputValue(T('input-subs-bill-gym')), water: await p.inputValue(T('input-subs-bill-water')) }));
    // An offer price counts for 14 days after its reading (22 Nov 2026): 10 gym plans under 400 a month until then, 8 after.
    const riyadh = new Date(Date.now() + 3 * 3600 * 1000).toISOString().slice(0, 10);
    const fresh = riyadh <= '2026-12-06';
    const gymN = fresh ? 10 : 8;
    const rowsNow = await p.evaluate(() => [...document.querySelectorAll('[data-testid=subs-bills] > li')].map((l) => l.querySelector('.wb-bill-head label').textContent.trim() + ':' + l.querySelector('.wb-bill-field span').textContent.trim().replace('ريال ', '') + ':' + l.querySelector('.wb-bill-more b').textContent.trim() + ':' + (l.querySelector('.wb-bill-more span')?.textContent.trim() ?? '0')).join('|'));
    ok(`${size} five home bills: cleaning help and the gym say «بدائل أرخص» and how many, the three others «الحلول»`, rowsNow === `العمالة المنزلية:بالشهر:بدائل أرخص:3|النادي:بالشهر:بدائل أرخص:${gymN}|الكهرباء:بالشهر:الحلول:4|الماء:بالشهر:الحلول:3|الإيجار:بالسنة:الحلول:3`, rowsNow);
    // cleaning help opens first: visits by the week, cheapest first, and nothing but other sellers
    const alt = (k) => p.evaluate((k) => ({ open: [...document.querySelectorAll('[data-testid=subs-bills] > li.is-open')].map((l) => l.getAttribute('data-testid')).join(), line: document.querySelector(`[data-testid=subs-alts-line-${k}]`)?.textContent.replace(/\s+/g, ' ').trim() ?? '', rows: [...document.querySelectorAll(`[data-testid=subs-alts-list-${k}] > li`)].map((l) => ({ id: l.getAttribute('data-testid').replace('subs-alt-', ''), title: l.querySelector('.wb-deal-title').textContent.replace(/\s+/g, ' ').trim(), price: l.querySelector('.wb-deal-price').textContent.replace(/\s+/g, ' ').trim(), stub: l.querySelector('.wb-deal-stub').textContent.replace(/\s+/g, ' ').trim(), words: l.querySelector('.wb-deal-words').textContent.replace(/\s+/g, ' ').trim(), href: l.querySelector('a').getAttribute('href'), first: l.classList.contains('is-first') })), fixes: document.querySelectorAll(`[data-testid=subs-fixes-${k}] .wb-fix`).length, all: document.querySelector(`[data-testid=button-subs-alts-all-${k}]`)?.textContent.replace(/\s+/g, ' ').trim() ?? null, text: document.querySelector(`[data-testid=subs-fixes-${k}]`)?.textContent ?? '' }), k);
    const hp = await alt('help');
    ok(`${size} cleaning help is open first: three visit prices under 3,000 a month, the cheapest first, each with its company's page`, hp.open === 'subs-bill-help' && hp.rows.map((r) => r.id).join() === 'ym-2h,jl-4h,ym-4h' && /تدفع 3,000 ريال بالشهر\. زيارتين بالأسبوع تكلّف أقل/.test(hp.line) && hp.rows[0].first && hp.rows.every((r) => /^https:\/\//.test(r.href)), JSON.stringify({ open: hp.open, line: hp.line, ids: hp.rows.map((r) => r.id) }));
    ok(`${size} two visits a week at 140 come to 1,213 a month: 1,787 a month kept, 21,440 a year`, /Justlife/.test(hp.rows[1].title) && /بدون مواد التنظيف · 140 ريال للزيارة/.test(hp.rows[1].words) && /1,213 ريال بالشهر/.test(hp.rows[1].price) && /وفّر\s?1,787\s?ريال بالشهر\s?21,440 بالسنة/.test(hp.rows[1].stub), JSON.stringify(hp.rows[1]));
    ok(`${size} nothing but other sellers: no Musaned, no cap, no message to send`, hp.fixes === 0 && !/مساند|السقف|السلام عليكم/.test(hp.text), hp.text.slice(0, 160));
    await p.click(T('button-subs-visits-3')); await p.waitForTimeout(250);
    const hp3 = await alt('help');
    ok(`${size} three visits a week: the same sellers recounted (Justlife 1,820 a month, 14,160 a year kept)`, /3 زيارات بالأسبوع تكلّف أقل/.test(hp3.line) && /1,820 ريال بالشهر/.test(hp3.rows.find((r) => r.id === 'jl-4h')?.price ?? '') && /14,160 بالسنة/.test(hp3.rows.find((r) => r.id === 'jl-4h')?.stub ?? ''), JSON.stringify(hp3.rows.find((r) => r.id === 'jl-4h')));
    await p.click(T('button-subs-visits-2')); await p.waitForTimeout(150);
    await shot(p, `${size}-6-help`); await shot(p, `${size}-6-help-full`, true);
    // the gym: other gyms that cost less than he pays, Riyadh's prices
    await p.click(T('button-subs-fixes-gym')); await p.waitForTimeout(400);
    const gy = await alt('gym');
    ok(`${size} one bill open at a time; the gym shows four gyms under 400 a month and offers the rest`, gy.open === 'subs-bill-gym' && gy.rows.length === 4 && gy.all === `كل الأسعار (${gymN})` && /تدفع 400 ريال بالشهر\. هذي أندية بأقل، بأسعار الرياض/.test(gy.line) && gy.fixes === 0, JSON.stringify({ open: gy.open, n: gy.rows.length, all: gy.all, line: gy.line }));
    ok(`${size} the cheapest is first: Fitness Time's year at Qurtubah Express, ${fresh ? 'under its offer while the reading is fresh (103 a month, 3,566 a year kept)' : 'at its regular price (158 a month, 2,901 a year kept)'}`, gy.rows[0].id === 'ft-express-12' && (fresh ? /1,234 ريال للسنة، تدفعها مرة وحدة/.test(gy.rows[0].words) && /عرض فت فرايدي، بدل 1,899\. قرأناه 22 نوفمبر/.test(gy.rows[0].words) && /103 ريال بالشهر/.test(gy.rows[0].price) && /3,566 بالسنة/.test(gy.rows[0].stub) : !/عرض/.test(gy.rows[0].words) && /1,899 ريال للسنة/.test(gy.rows[0].words) && /158 ريال بالشهر/.test(gy.rows[0].price) && /2,901 بالسنة/.test(gy.rows[0].stub)), JSON.stringify(gy.rows[0]));
    const core = gy.rows.find((r) => r.id === 'gn-core');
    ok(`${size} GymNation's Core at 229 a month keeps 171 a month, 2,052 a year`, !!core && /GymNation · Core/.test(core.title) && /229 ريال بالشهر/.test(core.price) && /وفّر\s?171\s?ريال بالشهر\s?2,052 بالسنة/.test(core.stub) && /gymnation\.com/.test(core.href), JSON.stringify(core));
    await p.click(T('button-subs-alts-all-gym')); await p.waitForTimeout(250);
    const gyAll = await alt('gym');
    ok(`${size} «كل الأسعار» opens them all, none dearer than he pays, and PureGym's price is worded «من»`, gyAll.rows.length === gymN && gyAll.all === null && gyAll.rows.every((r) => /وفّر/.test(r.stub)) && /^من 242 ريال بالشهر/.test(gyAll.rows.find((r) => r.id === 'pg-core')?.price ?? ''), JSON.stringify({ n: gyAll.rows.length, pg: gyAll.rows.find((r) => r.id === 'pg-core')?.price }));
    await p.waitForSelector('[data-testid=subs-gym-offers] .ot-item', { timeout: 8000 }).catch(() => null);
    const cardOffers = await p.evaluate(() => [...document.querySelectorAll('[data-testid=subs-gym-offers] .ot-item')].map((l) => ({ m: l.querySelector('.ot-merchant')?.textContent.trim(), t: l.textContent.replace(/\s+/g, ' ').trim(), href: l.querySelector('a')?.getAttribute('href') ?? '' })));
    ok(`${size} under the gyms: the banks' own offers at gyms (four at most, the biggest discount first), each with its last day and «حسب شروط البنك»`, cardOffers.length >= 1 && cardOffers.length <= 4 && cardOffers.every((o) => /حسب شروط البنك/.test(o.t) && /^https:\/\//.test(o.href)) && /خصم بالبطاقة على النوادي/.test(await p.textContent(T('subs-gym-offers'))), cardOffers.map((o) => o.m).join('، '));
    const gr = await read(p);
    ok(`${size} the open gym, its prices and its card offers: no sideways scroll and no small text`, gr.sw <= 0 && gr.small.length === 0, JSON.stringify(gr.small.slice(0, 4)));
    await shot(p, `${size}-7-gym`); await shot(p, `${size}-7-gym-full`, true);
    // paying less than every price read: it says so, and the list is still his to open
    await p.fill(T('input-subs-bill-gym'), '90'); await p.waitForTimeout(250);
    const low = await alt('gym');
    ok(`${size} paying 90 a month: no cheaper gym is claimed, and the price list opens on request`, low.rows.length === 0 && /ما لقينا نادي منشور سعره بأقل منها/.test(low.line) && low.all === 'شوف أسعار الأندية', JSON.stringify({ n: low.rows.length, line: low.line, all: low.all }));
    await p.click(T('button-subs-alts-all-gym')); await p.waitForTimeout(250);
    const lowAll = await alt('gym');
    ok(`${size} the opened price list is all twelve plans, with what each costs a year and no saving claimed`, lowAll.rows.length === 12 && lowAll.rows.every((r) => !/وفّر/.test(r.stub) && /ريال بالسنة/.test(r.stub)), JSON.stringify(lowAll.rows.slice(0, 2)));
    await p.fill(T('input-subs-bill-gym'), '400'); await p.waitForTimeout(200);
    // electricity: his own figure after 1 January 2027
    await p.click(T('button-subs-fixes-power')); await p.waitForTimeout(300);
    const pw = await p.evaluate(() => ({ open: [...document.querySelectorAll('[data-testid=subs-bills] > li.is-open')].map((l) => l.getAttribute('data-testid')), fig: document.querySelector('[data-testid=subs-power-figure]')?.textContent, text: document.querySelector('[data-testid=subs-power-next]')?.textContent.replace(/\s+/g, ' ') ?? '' }));
    ok(`${size} electricity: 300 a month becomes 431 after 1 January 2027, marked as an estimate, with the company's calculator`, pw.open.join() === 'subs-bill-power' && pw.fig === '431' && /تقدير/.test(pw.text) && /1,566 ريال زيادة بالسنة/.test(pw.text) && /حاسبة السعودية للطاقة/.test(pw.text), JSON.stringify(pw).slice(0, 300));
    await p.click(T('button-subs-breaker-ge300')); await p.waitForTimeout(200);
    ok(`${size} a bigger breaker adds its fixed charge`, (await p.textContent(T('subs-power-figure'))) === '465', await p.textContent(T('subs-power-figure')));
    await p.click(T('button-subs-breaker-lt100'));
    const srcOk = await p.evaluate(() => [...document.querySelectorAll('[data-testid=subs-fixes-power] .wb-fix')].every((f) => [...f.querySelectorAll('a')].some((a) => /المصدر/.test(a.textContent) && /^https:\/\//.test(a.getAttribute('href')))));
    ok(`${size} every way carries its official source`, srcOk, '');
    await shot(p, `${size}-8-power-full`, true);
    // a due day: the bill shows as coming, and the reminder is a calendar file for his own phone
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
    const typed2 = 300 * 12 + 77 * 12 + 30000 + 3000 * 12 + 400 * 12;
    ok(`${size} his picks and amounts are kept in this browser`, Number(e.yearly.replace(/,/g, '')) === Math.round(monthly * 12 + typed2) && !e.example, e.yearly);
    await kind(p, 'bills');
    await p.click(T('button-subs-fixes-power')); await p.waitForTimeout(250);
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
    ok(`${size} sources: 30 companies, each with its read date and its own link; the gyms name the branches read`, src.length === 30 && src.every((s) => /· (20|21|22) نوفمبر$/.test(s)) && src.some((s) => /^وقت اللياقة \(قرطبة اكسبرس، الخليج برو، حطين فتنس\) · 22 نوفمبر$/.test(s)) && /شركات العاملة المنزلية بالشهر ما تنشر أسعارها/.test(await p.textContent(T('subs-sources'))) && /حلول فواتير البيت من صفحات الجهات الرسمية.*22 نوفمبر/.test(await p.textContent(T('subs-sources'))) && (await p.evaluate(() => [...document.querySelectorAll('[data-testid=subs-sources] li a')].every((a) => /^https:\/\//.test(a.getAttribute('href'))))), src.slice(0, 3).join(' ; ') + ' … ' + src.length);
    await ctx.close();
  }
  await b.close();
  console.log(bad ? `\n${bad} FAILED` : '\nall passed');
  process.exit(bad ? 1 : 0);
})();
