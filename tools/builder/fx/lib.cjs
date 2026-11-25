const { chromium, devices } = require('playwright');
exports.H = 'http://riyal-plus.onrender.com';
exports.launch = () => chromium.launch({ args: ['--host-resolver-rules=MAP riyal-plus.onrender.com 127.0.0.1:5188'] });
exports.DEV = [['m', devices['iPhone 13']], ['d', { viewport: { width: 1366, height: 800 } }]];
exports.wizard = async (p) => {
  await p.goto(exports.H + '/my-wallet', { waitUntil: 'networkidle' });
  for (let i = 0; i < 16; i++) { const t = await p.locator('main button:visible').allInnerTexts(); const pick = ['هندس محفظتي', 'صمّم محفظتي', 'ما أدري', 'الأعلى قيمة', 'ما عندي', '8,000'].find(w => t.some(x => x.includes(w))); if (!pick) break; await p.locator('main button:visible', { hasText: pick }).first().click(); await p.waitForTimeout(400); if (/محفظتي/.test(pick)) break; }
  await p.waitForTimeout(4500);
};
