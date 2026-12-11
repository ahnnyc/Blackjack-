// The top row (Credit, menu) must fit on one line, without overlap, at every phone width.
// Usage: node tools/toprow-test.js [src index.html] [output prefix]
// Defaults: the repo's index.html; output in the system's temporary folder.
const { chromium } = require('playwright'); const fs = require('fs'), os = require('os'), path = require('path');
const src = process.argv[2] || path.join(__dirname, '..', 'index.html');
const out = process.argv[3] || path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'toprow-test-')), 'toprow');
(async () => {
  const b = await chromium.launch(); const res = {};
  try {
    for (const [w, h, top, bot] of [[390, 797, 47, 34], [375, 667, 20, 0], [320, 568, 20, 0], [430, 932, 59, 34]]) {
      fs.writeFileSync(out + '.html', fs.readFileSync(src, 'utf8').replace(/env\(safe-area-inset-top, 0px\)/g, top + 'px').replace(/env\(safe-area-inset-bottom, 0px\)/g, bot + 'px').replace("navigator.serviceWorker.register('sw.js')", 'Promise.resolve()'));
      const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
      await ctx.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
      const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
      await p.goto('file://' + out + '.html'); await p.click('#bankStart');
      await p.click('.chip.c25'); await p.waitForTimeout(300); await p.click('#actions button:has-text("Deal")'); await p.waitForTimeout(3500);
      const m = await p.evaluate(() => {
        const bs = ['#openCredit', '#openMenu'].map(s => document.querySelector(s).getBoundingClientRect());
        const overlap = bs.some((a, i) => bs.slice(i + 1).some(c => a.right > c.left + 0.5 && c.right > a.left + 0.5));
        const R = bs.map(r => [Math.round(r.left), Math.round(r.right)]); return { R, oneLine: new Set(bs.map(r => Math.round(r.top))).size === 1, overlap, inside: bs.every(r => r.left >= 15 && r.right <= innerWidth - 15), labelsWrap: bs.some(r => r.height > 50), pageWider: document.documentElement.scrollWidth > innerWidth };
      });
      res[w + 'x' + h] = { ...m, errors: errs };
      await p.screenshot({ path: `${out}-${w}.png` }); await ctx.close();
    }
  } finally { await b.close(); }
  console.log(JSON.stringify(res));
  for (const [size, m] of Object.entries(res)) {
    const checks = [
      ['Credit and menu on one line', m.oneLine],
      ['Credit and menu do not overlap', !m.overlap],
      ['both at least 15px inside the screen edges', m.inside],
      ['no label wraps onto a second line', !m.labelsWrap],
      ['page no wider than the screen', !m.pageWider],
      ['no page errors', m.errors.length === 0],
    ];
    for (const [what, ok] of checks) { console.log((ok ? 'PASS ' : 'FAIL ') + size + ': ' + what); if (!ok) process.exitCode = 1; }
  }
})().catch(e => { console.error(e); process.exitCode = 1; });
