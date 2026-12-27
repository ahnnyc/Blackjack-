// Loads the home-screen build as an iPhone would show it (clock bar on top, home bar below)
// and checks nothing is pushed off the screen.
const { chromium } = require('playwright');
const fs = require('fs');
// Usage: node tools/notch-test.js [index.html] [output path without extension]; both have defaults (2026-12-11).
const src = process.argv[2] || __dirname + '/../index.html', out = process.argv[3] || require('os').tmpdir() + '/notch';
const TOP = Number(process.env.TOP || 59), BOTTOM = Number(process.env.BOTTOM || 34);
(async () => {
  let html = fs.readFileSync(src, 'utf8')
    .replace(/env\(safe-area-inset-top, 0px\)/g, TOP + 'px')
    .replace(/env\(safe-area-inset-bottom, 0px\)/g, BOTTOM + 'px')
    .replace("navigator.serviceWorker.register('sw.js')", 'Promise.resolve()');
  fs.writeFileSync(out + '.html', html);
  const b = await chromium.launch();
  const results = [];
  for (const [w, h] of (process.env.SIZES ? JSON.parse(process.env.SIZES) : [[390, 844], [375, 667], [430, 932], [320, 568]])) {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
    await ctx.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
    const p = await ctx.newPage();
    await p.goto('file://' + out + '.html');
    if (await p.isVisible('#bankStart')) await p.click('#bankStart');
    await p.click('.chip.c25'); await p.waitForTimeout(400);
    await p.click('#actions .betrow button:first-child'); await p.waitForTimeout(4500);
    const m = await p.evaluate(() => {
      const r = s => document.querySelector(s).getBoundingClientRect();
      const se = document.scrollingElement;
      return { scrolledDown: se.scrollTop, pageTaller: se.scrollHeight > innerHeight,
        topButtons: Math.round(r('#openMenu').top), lowestButton: Math.round(Math.max(...[...document.querySelectorAll('#actions button')].map(b => b.getBoundingClientRect().bottom))), screen: innerHeight };
    });
    m.topClear = m.topButtons >= TOP; m.bottomClear = m.lowestButton <= m.screen - BOTTOM;
    results.push({ size: w + 'x' + h, ...m });
    if (w === 390) await p.screenshot({ path: out + '-390.png' });
    await ctx.close();
  }
  console.log(JSON.stringify(results));
  const bad = results.filter(r => !r.topClear || !r.bottomClear || r.pageTaller || r.scrolledDown).map(r => r.size);
  console.log(bad.length ? 'FAIL: ' + bad.join(', ') : 'PASS'); process.exitCode = bad.length ? 1 : 0;
  await b.close();
})();
