// The page never gets stuck zoomed in (Mike, 2026-12-28): a two-finger touch is stopped on the password screen and at the
// table, one finger still works, a page zoomed anyway goes back to normal by itself, and a pinch is let through while zoomed.
// Chromium keeps to the page's zoom limit and iPhones don't, so the limit is taken out of the copy tested here.
// Usage: node tools/zoom-test.js [folder for pictures]
const { chromium } = require('playwright'); const fs = require('fs');
(async () => {
  const site = await require('./serve')(), f = site.dir + '/index.html', shots = process.argv[2];
  fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace('initial-scale=1,maximum-scale=1,user-scalable=no,viewport', 'initial-scale=1,maximum-scale=5,viewport'));
  // the password screen is off (2026-12-28); this copy turns it on, so it stays covered should it come back
  fs.writeFileSync(site.dir + '/lock.js', fs.readFileSync(site.dir + '/lock.js', 'utf8').replace(/var KEY = '[0-9a-f]*'/, "var KEY = '" + '0'.repeat(64) + "'"));
  const b = await chromium.launch(); const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  for (const host of ['127.0.0.1', 'localhost']){   // 127.0.0.1 shows the password screen
    const where = host === 'localhost' ? 'table' : 'password screen';
    const ctx = await b.newContext({ viewport: { width: 402, height: 695 }, screen: { width: 402, height: 874 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
    await ctx.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
    const p = await ctx.newPage(), errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.goto(site.url.replace('localhost', host)); await p.waitForTimeout(1500);
    const c = await ctx.newCDPSession(p), scale = () => p.evaluate(() => visualViewport.scale);
    // counts how many touches of each kind the page stopped
    const touch = n => p.evaluate(n => { const t = document.elementFromPoint(200, 300), T = [...Array(n)].map((_, i) => new Touch({ identifier: i, target: t, clientX: 150 + i * 80, clientY: 300 }));
      const go = (k, l) => { const e = new TouchEvent(k, { touches: l, changedTouches: T, bubbles: true, cancelable: true }); t.dispatchEvent(e); return e.defaultPrevented; };
      const r = go('touchmove', T); const g = new Event('gesturestart', { bubbles: true, cancelable: true }); if (n > 1) t.dispatchEvent(g); go('touchend', []); return n > 1 ? [r, g.defaultPrevented] : [r]; }, n);
    check((await touch(2)).every(x => x), where + ': two fingers stopped');
    check((await touch(1)).every(x => !x), where + ': one finger left alone');
    // zoomed with a finger still down: stays, and the pinch is let through
    await p.evaluate(() => { const t = document.body; t.dispatchEvent(new TouchEvent('touchstart', { touches: [new Touch({ identifier: 9, target: t })], bubbles: true, cancelable: true })); });
    await c.send('Emulation.setPageScaleFactor', { pageScaleFactor: 1.67 }); await p.waitForTimeout(600);
    check(await scale() > 1.6, where + ': really zoomed for the check');
    if (shots) await p.screenshot({ path: `${shots}/zoom-${host}-before.png` });
    check(await p.evaluate(() => document.documentElement.classList.contains('vw-zoomed') && getComputedStyle(document.body).touchAction) === 'manipulation', where + ': pinching allowed while zoomed');
    check((await touch(2)).every(x => !x), where + ': a pinch back out is let through');   // its touchend lifts the finger
    await p.waitForTimeout(1500);
    check(await scale() < 1.01, where + ': back to normal by itself');
    const end = await p.evaluate(() => [document.documentElement.classList.contains('vw-zoomed'), getComputedStyle(document.body).touchAction, document.querySelector('meta[name=viewport]').content]);
    check(!end[0] && end[1] === 'pan-x pan-y' && /maximum-scale=5/.test(end[2]), where + ': everything as it was after');
    if (shots) await p.screenshot({ path: `${shots}/zoom-${host}-after.png` });
    check(!errs.length, where + ': no errors ' + errs);
    await ctx.close();
  }
  await b.close(); await site.close();
  console.log(fails.length ? 'FAIL' : 'PASS'); process.exitCode = fails.length ? 1 : 0;
})();
