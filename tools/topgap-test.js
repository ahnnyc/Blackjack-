// The space above the top bar (Mike, 2026-12-24): 20px under the clock when opened from the home screen, 8px in a browser
// tab; and a dealt hand fits with nothing cut off, the deck at the top right included. Pictures go to the output path.
// Usage: node tools/topgap-test.js [index.html] [output path without extension]
const { chromium } = require('playwright'); const fs = require('fs');
const src = process.argv[2] || __dirname + '/../index.html', out = process.argv[3] || require('os').tmpdir() + '/topgap';
const CASES = [   // name, width, height, screen height, clock bar, home bar, how it was opened
  ['17-home', 402, 874, 874, 62, 34, 'standalone'], ['17-home-short', 402, 812, 874, 62, 34, 'standalone'], ['17max-home', 440, 956, 956, 62, 34, 'standalone'],
  ['13-home', 390, 797, 844, 47, 34, 'standalone'], ['17-safari', 402, 695, 874, 0, 0, 'browser'], ['17max-safari', 440, 777, 956, 0, 0, 'browser'], ['13-safari', 390, 664, 844, 0, 0, 'browser'], ['se-safari', 375, 553, 667, 0, 0, 'browser'], ['se-home', 375, 667, 667, 20, 0, 'standalone']];
(async () => {
  const b = await chromium.launch();
  const bad = (await Promise.all(CASES.map(async ([name, w, h, sh, top, bot, mode]) => {
    const f = `${out}-${name}.html`;
    fs.writeFileSync(f, fs.readFileSync(src, 'utf8').replace(/env\(safe-area-inset-top, ?0px\)/g, top + 'px').replace(/env\(safe-area-inset-bottom, ?0px\)/g, bot + 'px')
      .replace("navigator.serviceWorker.register('sw.js')", 'Promise.resolve()'));
    const ctx = await b.newContext({ viewport: { width: w, height: h }, screen: { width: w, height: sh }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    await ctx.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
    if (mode === 'standalone') await ctx.addInitScript(() => Object.defineProperty(navigator, 'standalone', { get: () => true }));
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.goto('file://' + f);
    const really = await p.evaluate(m => document.documentElement.classList.contains('in-tab') === (m === 'browser'), mode);
    if (await p.isVisible('#bankStart')) await p.click('#bankStart');
    await p.click('.chip.c25'); await p.waitForTimeout(500); await p.click('#actions .betrow button:first-child'); await p.waitForTimeout(8000);
    const m = await p.evaluate(() => { const r = s => document.querySelector(s).getBoundingClientRect(), T = document.querySelector('#table');
      return { top: Math.round(r('#top').top), card: Math.round(r('#hands .card').width), tableOver: T.scrollHeight - T.clientHeight, deckRoom: +(r('#shoe').top - r('#table').top).toFixed(1), low: Math.round(r('#countBox').bottom), screen: innerHeight, scrolls: document.scrollingElement.scrollHeight > innerHeight }; });
    await p.screenshot({ path: `${out}-${name}.png` }); await ctx.close();
    const want = top + (mode === 'browser' ? 8 : 20);
    const ok = really && m.top === want && m.tableOver <= 1 && m.deckRoom >= 0 && m.low <= h && !m.scrolls && !errs.length;
    console.log(name, JSON.stringify(m), ok ? 'ok' : `WRONG (top bar should start at ${want}, deckRoom 0 or more, tableOver 1 or less) ${errs}`);
    return ok ? null : name;
  }))).filter(Boolean);
  await b.close();
  console.log(bad.length ? 'FAIL: ' + bad.join(', ') : 'PASS'); process.exitCode = bad.length ? 1 : 0;
})();
