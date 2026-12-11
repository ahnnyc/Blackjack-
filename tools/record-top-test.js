// Opens each menu screen (Record, Rules, Settings, Credit) on the home-screen build as an iPhone draws it, and checks
// the screen's panel and its Done button sit fully below the clock bar at the top of the phone.
// The clock bar is the safe area at the top (47px on a notched iPhone, 20px on an older one), stood in for here by
// replacing env(safe-area-inset-top). Every sheet pads its top by 16px + that safe area and centres its panel inside,
// never taller than the room left (.sheet / .panel in game.html), so a panel's top must be at least 16px under the
// clock bar, and its Done button must sit inside the panel (its top no higher than the panel's), not cut off by the
// panel's edge. (An older design asked for 44px; the 16px gap is today's design, not a loosened check: the panel
// must still never reach the clock.)
// Usage: node tools/record-top-test.js [src] [out]   src defaults to ../index.html, out to a path in the temp folder
// (out + '.html' is the page tested, out + '-record.png' a picture of the Record screen).
const { chromium } = require('playwright'); const fs = require('fs'); const os = require('os'); const path = require('path');
const src = path.resolve(process.argv[2] || path.join(__dirname, '..', 'index.html'));
const out = path.resolve(process.argv[3] || path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'record-top-')), 'rt'));
const GAP = 16;   // the sheet's own padding under the safe area
(async () => {
  const b = await chromium.launch(); const res = [], errs = [];
  for (const [w, h, top, bot] of [[390, 797, 47, 34], [390, 844, 47, 34], [375, 667, 20, 0], [320, 568, 20, 0]]) {
    const html = fs.readFileSync(src, 'utf8').replace(/env\(safe-area-inset-top, 0px\)/g, top + 'px').replace(/env\(safe-area-inset-bottom, 0px\)/g, bot + 'px').replace("navigator.serviceWorker.register('sw.js')", 'Promise.resolve()');
    fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(out + '.html', html);
    const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
    await ctx.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push(w + 'x' + h + ': ' + e.message));
    await p.goto('file://' + out + '.html');
    await p.click('#bankStart');
    for (const id of ['#openRecord', '#openRules', '#openSettings', '#openCredit']) {
      if (id !== '#openCredit') await p.click('#openMenu');
      await p.click(id); await p.waitForTimeout(500);
      const m = await p.evaluate(() => { const s = [...document.querySelectorAll('.sheet')].find(x => !x.hidden); if (!s) return { open: false };
        const pn = s.querySelector('.panel').getBoundingClientRect(); const d = s.querySelector('[data-close]');
        return { open: true, sheet: s.id, panelTop: Math.round(pn.top), doneTop: d ? Math.round(d.getBoundingClientRect().top) : null }; });
      const clear = m.open && m.panelTop >= top + GAP && m.doneTop != null && m.doneTop >= m.panelTop;
      res.push({ size: w + 'x' + h, clockBar: top, screen: id.slice(5), ...m, clear });
      if (w === 390 && h === 797 && id === '#openRecord') await p.screenshot({ path: out + '-record.png' });
      await p.click('.sheet:not([hidden]) [data-close]').catch(() => p.keyboard.press('Escape')); await p.waitForTimeout(300);
    }
    await ctx.close();
  }
  await b.close();
  for (const r of res) console.log((r.clear ? 'PASS ' : 'FAIL ') + r.size + ' ' + r.screen + (r.open ? ': panel top ' + r.panelTop + 'px, Done top ' + r.doneTop + 'px, clock bar ' + r.clockBar + 'px (panel needs ' + (r.clockBar + GAP) + 'px or lower, Done no higher than the panel)' : ': no screen opened'));
  for (const e of errs) console.log('FAIL page error ' + e);
  const ok = res.length === 16 && res.every(r => r.clear) && !errs.length;
  console.log((ok ? 'PASS' : 'FAIL') + ': record-top-test (picture: ' + out + '-record.png)');
  process.exit(ok ? 0 : 1);
})().catch(e => { console.error(e); console.log('FAIL: record-top-test (crashed)'); process.exit(1); });
