// The rank bar sits at the top of the screen (Mike, 2026-12-04: "move the rank meter to the top of the screen"): inside
// the top row between Credit and the menu, with nothing overlapping (the two ranks, the share, the buttons), at phone
// widths from 320 to 430, for the longest names (Barracuda to Swordfish) and for Super Whale alone; under 360px it takes
// its own row under the buttons. Tapping the bar opens Your story. Usage: node tools/rankbar-top-test.js
const { chromium } = require('playwright'); const fs = require('fs'); const dir = __dirname;
const HOOK = "window.__bj = { get S(){ return S; }, hideSheets, render, applyMotion };\n";
fs.writeFileSync(dir + '/rbt-page.html', '<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1,viewport-fit=cover"><style>[hidden]{display:none!important}body{margin:0}</style></head><body>' +
  fs.readFileSync(dir + '/game.html', 'utf8').replace("function checkLevel(){", "function checkLevel(){ S.level = levelOf(prestige()); return;").replace('/* ---------- boot ---------- */', HOOK + '/* ---------- boot ---------- */') + '</body></html>');
const out = {}, fails = []; const check = (n, ok, got) => { out[n] = got; if (!ok) fails.push(n); };
(async () => {
  const b = await chromium.launch(); const errs = [];
  for (const [w, h] of [[430, 932], [390, 844], [375, 667], [360, 740], [320, 568]]){
    const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
    await ctx.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message));
    await p.goto('file://' + dir + '/rbt-page.html'); await p.waitForTimeout(1200);
    if (await p.isVisible('#bankStart')) await p.click('#bankStart'); await p.waitForTimeout(300);
    for (const pp of [7000, 6000000, 99999999, 100000000]){
      await p.evaluate(pp => { const S = __bj.S; S.settings.rules.motion = false; __bj.applyMotion(); S.fenceLast = 1e9; S.presHigh = 0, S.playPres = pp; __bj.hideSheets(); __bj.render(); __bj.hideSheets(); }, pp);
      await p.waitForTimeout(300);
      const g = await p.evaluate(() => {
        const r = id => { const e = document.getElementById(id); if (!e || !e.offsetParent) return null; const b = e.getBoundingClientRect(); return { l: b.left, r: b.right, t: b.top, b: b.bottom }; };
        return { inTop: !!document.querySelector('#top #levelPct'), top: r('top'), credit: r('openCredit'), menu: r('openMenu'), from: r('levelBtn'), to: r('rbTo'), n: r('rbN'), t: document.querySelector('#rbMid .rb-t') && document.querySelector('#rbMid .rb-t').getBoundingClientRect().width, vw: innerWidth, sw: document.documentElement.scrollWidth };
      });
      const apart = (a, c) => !a || !c || a.r <= c.l - 4 || c.r <= a.l - 4 || a.b <= c.t || c.b <= a.t;
      const items = [g.credit, g.menu, g.from, g.to, g.n].filter(Boolean);
      let clear = true; for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) if (!apart(items[i], items[j])) clear = false;
      const inside = items.every(x => x.l >= 0 && x.r <= g.vw) && g.sw <= g.vw;
      const row = w >= 360 ? g.from.t >= g.top.t && g.from.b <= g.credit.b + 2 : g.from.t >= g.credit.b - 2;   // beside the buttons, or a row under them below 360px
      check(w + ({ 7000: ' barracuda', 6000000: ' super', 99999999: ' megalodon', 100000000: ' leviathan' }[pp]), g.inTop && clear && inside && row && (pp > 5e6 || g.t >= 60), g);
    }
    await p.evaluate(() => { __bj.S.presHigh = 0, __bj.S.playPres = 7000; __bj.render(); __bj.hideSheets(); }); await p.waitForTimeout(200);
    await p.click('#rbMid', { force: true }); await p.waitForTimeout(500);
    check(w + ' tapOpensStory', await p.evaluate(() => [...document.querySelectorAll('.sheet')].some(s => !s.hidden && /Your record|Where you are/i.test(s.innerText))), '');
    await ctx.close();
  }
  out.errors = errs; out.fails = fails; console.log(JSON.stringify(out, null, 1)); await b.close(); fs.unlinkSync(dir + '/rbt-page.html');
  process.exit(fails.length || errs.length ? 1 : 0);
})();
