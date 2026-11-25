// The first screen's time under a named line: node speed.cjs <label> <downMbps> <latencyMs> <cpuRate> [runs]
const { launch, H } = require('../fx/lib.cjs');
const [label, down, lat, cpu, runsN] = [process.argv[2], Number(process.argv[3]), Number(process.argv[4]), Number(process.argv[5]), Number(process.argv[6] || 5)];
(async () => {
  const b = await launch(); const runs = [];
  for (let i = 0; i < runsN; i++) {
    const ctx = await b.newContext({ viewport: { width: 390, height: 664 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
    await ctx.route((u) => !u.toString().startsWith(H), (r) => r.abort());
    const p = await ctx.newPage(); const cdp = await ctx.newCDPSession(p);
    await cdp.send('Network.enable'); await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
    await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: lat, downloadThroughput: (down * 1024 * 1024) / 8, uploadThroughput: (Math.min(down, 3) * 1024 * 1024) / 8 / 2 });
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu });
    await p.addInitScript(() => { window.__lcp = 0; window.__fcp = 0; new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__lcp = e.startTime; }).observe({ type: 'largest-contentful-paint', buffered: true }); new PerformanceObserver((l) => { for (const e of l.getEntries()) if (e.name === 'first-contentful-paint') window.__fcp = e.startTime; }).observe({ type: 'paint', buffered: true }); });
    const t0 = Date.now();
    await p.goto(H + '/', { waitUntil: 'load' });
    await p.waitForSelector('[data-testid=text-home-seal-back]', { timeout: 30000 }).catch(() => {});
    const figAt = Date.now() - t0; await p.waitForTimeout(1500);
    const m = await p.evaluate(() => ({ lcp: Math.round(window.__lcp), fcp: Math.round(window.__fcp), res: performance.getEntriesByType('resource').map((e) => `${e.name.split('/').slice(-1)[0].split('?')[0].slice(0, 28)}:${Math.round((e.transferSize || 0) / 1024)}`) }));
    runs.push({ ...m, figAt }); await ctx.close();
  }
  const med = (k) => runs.map((r) => r[k]).sort((a, c) => a - c)[Math.floor(runs.length / 2)];
  console.log(`${label}: ${down} Mbps, ${lat} ms, processor ${cpu}× slower — first paint ${med('fcp')} ms · largest paint ${med('lcp')} ms · figure ${med('figAt')} ms (median of ${runsN})`);
  console.log('   files:', runs[0].res.join('  '));
  await b.close();
})();
