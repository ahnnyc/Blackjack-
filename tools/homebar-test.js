// Stand-in for the owner's iPhone 13 home-screen app (drawn under the 47pt clock bar,
// screen reported 797 instead of 844) and for a normal one, and checks the layout:
// the top buttons clear the clock bar, no button is cut off, the page does not scroll,
// and the home-bar margin is dropped only on the short (797) screen, where the home bar
// already falls in the part cut off.
// Usage: node tools/homebar-test.js [src index.html] [output prefix]
// Defaults: the repo's index.html; output in the system's temporary folder.
const { chromium } = require('playwright');
const fs = require('fs'), os = require('os'), path = require('path');
const src = process.argv[2] || path.join(__dirname, '..', 'index.html');
const out = process.argv[3] || path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'homebar-test-')), 'homebar');
const TOP = 47, BOTTOM = 34;
fs.writeFileSync(out + '.html', fs.readFileSync(src, 'utf8')
  .replace(/env\(safe-area-inset-top, ?0px\)/g, TOP + 'px')
  .replace(/env\(safe-area-inset-bottom, ?0px\)/g, BOTTOM + 'px')
  .replace("navigator.serviceWorker.register('sw.js')", 'Promise.resolve()'));
(async () => {
  const b = await chromium.launch();
  const res = {};
  try {
    for (const [name, h] of [['iPhone 13 as reported (797)', 797], ['normal iPhone (844)', 844]]) {
      const ctx = await b.newContext({ viewport: { width: 390, height: h }, screen: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
      await ctx.addInitScript(() => Object.defineProperty(navigator, 'standalone', { get: () => true }));
      await ctx.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
      const p = await ctx.newPage();
      const errs = []; p.on('pageerror', e => errs.push(e.message));
      await p.goto('file://' + out + '.html');
      await p.click('#bankStart');
      await p.click('.chip.c25'); await p.waitForTimeout(400);
      await p.click('#actions button:has-text("Deal")'); await p.waitForTimeout(4500);
      res[name] = await p.evaluate(() => {
        const r = s => document.querySelector(s).getBoundingClientRect();
        const low = Math.max(...[...document.querySelectorAll('#actions button')].map(b => b.getBoundingClientRect().bottom));
        return { homeBarMargin: getComputedStyle(document.querySelector('#ctl')).paddingBottom, topButtons: Math.round(r('#openMenu').top),
          lowestButton: Math.round(low), visibleBottom: innerHeight, cutOff: low > innerHeight, scrolls: document.scrollingElement.scrollHeight > innerHeight };
      });
      res[name].errors = errs;
      res[name].expectHomeBarDropped = h === 797;
      await p.screenshot({ path: out + '-' + h + '.png' });
      await ctx.close();
    }
  } finally { await b.close(); }
  console.log(JSON.stringify(res));
  console.log('Pictures: ' + out + '-797.png, ' + out + '-844.png');
  for (const [name, m] of Object.entries(res)) {
    const margin = parseFloat(m.homeBarMargin);
    const checks = [
      ['top buttons clear the ' + TOP + 'px clock bar', m.topButtons >= TOP],
      ['no button cut off at the bottom', !m.cutOff],
      // on the normal screen the lowest button must also clear the home bar itself
      ...(m.expectHomeBarDropped ? [] : [['lowest button clears the ' + BOTTOM + 'px home bar', m.lowestButton <= m.visibleBottom - BOTTOM]]),
      ['the page does not scroll', !m.scrolls],
      [m.expectHomeBarDropped ? 'home-bar margin dropped (it falls in the cut-off part)' : 'home-bar margin kept (at least ' + BOTTOM + 'px)',
        m.expectHomeBarDropped ? margin < BOTTOM : margin >= BOTTOM],
      ['no page errors', m.errors.length === 0],
    ];
    for (const [what, ok] of checks) { console.log((ok ? 'PASS ' : 'FAIL ') + name + ': ' + what); if (!ok) process.exitCode = 1; }
  }
})().catch(e => { console.error(e); process.exitCode = 1; });
