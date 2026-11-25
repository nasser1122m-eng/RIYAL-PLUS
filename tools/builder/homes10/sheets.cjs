// The pictures for Nasser: one overview of the ten phone first screens, then one sheet per home page (computer + phone).
const { chromium } = require('playwright'); const fs = require('fs');
const S = '/home/claude/w/homes/shots/'; const OUT = '/home/claude/w/out/homes10/';
const H = [['Main', 'الحاسبة', 'Wise', 'يشوف رقمه قبل أي تسجيل، ومن ثلاث أماكن.'], ['Home02', 'الجولة', 'Rocket Money', 'وعد واحد فوق، وتحته جولة على الأقسام الثلاثة.'], ['Home03', 'الأبواب', 'NerdWallet', 'أربع أبواب بالألوان، ويختار اللي يهمه.'], ['Home04', 'وش معك؟', 'Monzo', 'يبدأ من حالته: مدى بس، بطاقة وحدة، أو أكثر.'], ['Home05', 'الإيصال', 'Ramp و Cash App', 'إيصال استرجاع، وكل سطر فيه قسم من الموقع.'], ['Home06', 'المنتج', 'Mercury', 'شاشة حصادي نفسها هي أول شي يشوفه.'], ['Home07', 'الليل', 'Revolut', 'غامق وفخم، وبطاقات حقيقية تطفو.'], ['Home08', 'الصناديق', 'Apple', 'الموقع كله في ستة صناديق.'], ['Home09', 'رحلة الريال', 'Wealthsimple', 'قصة الريال: يطلع، يمر على ثلاث محطات، ويرجع.'], ['Home10', 'قبل ما تدفع', 'Klarna و Google', 'مربع بحث: يكتب متجر أو فاتورة.']];
const css = `*{box-sizing:border-box}html,body{margin:0}body{background:#E9EDEA;color:#0E1A16;font-family:"IBM Plex Sans Arabic",sans-serif;direction:rtl}
.sheet{display:inline-block;padding:36px 40px 40px}h1{margin:0;font-size:34px;font-weight:700;line-height:1.3}
.head{display:flex;align-items:center;gap:18px;margin-bottom:22px}.num{flex:none;width:64px;height:64px;display:grid;place-items:center;border-radius:20px;background:#0F5A44;color:#fff;font-size:30px;font-weight:700}
.ref{display:inline-flex;align-items:center;min-height:36px;padding:0 16px;border-radius:999px;background:#fff;font-size:18px;font-weight:700;margin-inline-start:14px;vertical-align:middle}
.idea{margin:2px 0 0;font-size:21px;color:#3E4B45}.row{display:flex;gap:28px;align-items:flex-start;direction:ltr}
img{display:block;background:#fff;box-shadow:0 2px 6px rgba(14,26,22,.08),0 18px 44px rgba(14,26,22,.16)}.d{border-radius:14px}.m{border-radius:26px}
.grid{display:grid;grid-template-columns:repeat(5,250px);gap:30px 24px;direction:rtl}.cell{display:grid;gap:10px}.cap{display:flex;align-items:center;gap:10px;font-size:21px;font-weight:700}.cap b{flex:none;width:38px;height:38px;display:grid;place-items:center;border-radius:12px;background:#0F5A44;color:#fff;font-size:19px}`;
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1500, height: 900 }, deviceScaleFactor: 1.5 });
  const shoot = async (name, body) => { const p = await ctx.newPage(); const f = `/home/claude/w/homes/_${name}.html`; fs.writeFileSync(f, `<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><style>${css}</style><body><div class="sheet" id="s">${body}</div></body></html>`);
    await p.goto('file://' + f); await p.waitForTimeout(500); await p.locator('#s').screenshot({ path: OUT + name + '.png' }); console.log(name, Math.round(fs.statSync(OUT + name + '.png').size / 1024) + ' KB'); await p.close(); };
  await shoot('riyalplus-homes-00-overview', `<div class="head"><h1>ريال+ · عشر صفحات رئيسية، أول شاشة على الجوال</h1></div><div class="grid">${H.map(([n, t], i) => `<div class="cell"><div class="cap"><b>${i + 1}</b>${t}</div><img class="m" src="file://${S}${n}-m.png" width="250"></div>`).join('')}</div>`);
  for (let i = 0; i < H.length; i++) { const [n, t, ref, idea] = H[i];
    await shoot(`riyalplus-homes-${String(i + 1).padStart(2, '0')}`, `<div class="head"><span class="num">${i + 1}</span><div><h1>${t}<span class="ref">على طريقة ${ref}</span></h1><p class="idea">${idea}</p></div></div><div class="row"><img class="d" src="file://${S}${n}-d.png" width="1010"><img class="m" src="file://${S}${n}-m.png" width="292"></div>`); }
  await b.close();
})();
