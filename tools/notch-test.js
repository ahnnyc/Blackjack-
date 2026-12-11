// Loads the home-screen build as an iPhone would show it (clock bar on top, home bar below)
// and checks nothing is pushed off the screen: the page is not scrolled or taller than the
// screen, the top buttons clear the clock bar, and the lowest button clears the home bar.
// Usage: node tools/notch-test.js [src index.html] [output prefix]
// Defaults: the repo's index.html; output in the system's temporary folder.
// TOP, BOTTOM and SIZES (JSON list of [width, height]) may be set in the environment.
const { chromium } = require('playwright');
const fs = require('fs'), os = require('os'), path = require('path');
const src = process.argv[2] || path.join(__dirname, '..', 'index.html');
const out = process.argv[3] || path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'notch-test-')), 'notch');
const TOP = Number(process.env.TOP || 59), BOTTOM = Number(process.env.BOTTOM || 34);
(async () => {
  let html = fs.readFileSync(src, 'utf8')
    .replace(/env\(safe-area-inset-top, 0px\)/g, TOP + 'px')
    .replace(/env\(safe-area-inset-bottom, 0px\)/g, BOTTOM + 'px')
    .replace("navigator.serviceWorker.register('sw.js')", 'Promise.resolve()');
  fs.writeFileSync(out + '.html', html);
  const b = await chromium.launch();
  const results = [];
  try {
    for (const [w, h] of (process.env.SIZES ? JSON.parse(process.env.SIZES) : [[390, 844], [375, 667], [430, 932], [320, 568]])) {
      const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
      await ctx.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
      const p = await ctx.newPage();
      const errs = []; p.on('pageerror', e => errs.push(e.message));
      await p.goto('file://' + out + '.html');
      await p.click('#bankStart');
      await p.click('.chip.c25'); await p.waitForTimeout(400);
      await p.click('#actions button:has-text("Deal")'); await p.waitForTimeout(4500);
      const m = await p.evaluate(() => {
        const r = s => document.querySelector(s).getBoundingClientRect();
        const se = document.scrollingElement;
        return { scrolledDown: se.scrollTop, pageTaller: se.scrollHeight > innerHeight,
          topButtons: Math.round(r('#openMenu').top), lowestButton: Math.round(Math.max(...[...document.querySelectorAll('#actions button')].map(b => b.getBoundingClientRect().bottom))), screen: innerHeight };
      });
      m.topClear = m.topButtons >= TOP; m.bottomClear = m.lowestButton <= m.screen - BOTTOM;
      results.push({ size: w + 'x' + h, ...m, errors: errs });
      if (w === 390) await p.screenshot({ path: out + '-390.png' });
      await ctx.close();
    }
  } finally { await b.close(); }
  console.log(JSON.stringify(results));
  for (const m of results) {
    const checks = [
      ['page not scrolled down', m.scrolledDown === 0],
      ['page no taller than the screen', !m.pageTaller],
      ['top buttons clear the ' + TOP + 'px clock bar', m.topClear],
      ['lowest button clears the ' + BOTTOM + 'px home bar', m.bottomClear],
      ['no page errors', m.errors.length === 0],
    ];
    for (const [what, ok] of checks) { console.log((ok ? 'PASS ' : 'FAIL ') + m.size + ': ' + what); if (!ok) process.exitCode = 1; }
  }
})().catch(e => { console.error(e); process.exitCode = 1; });
