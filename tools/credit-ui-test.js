// The Credit screen names its two lenders in big headings, Casino credit and Juice man, and what a Pay back or Borrow
// button opens is brought onto the screen (Mike, 2026-12-05: "It's not clear which is the casino credit and which is
// the juice man ... it's hard to scroll down after clicking an option to borrow or pay back").
// Usage: node tools/credit-ui-test.js   (reads tools/game.html)
const { chromium } = require('playwright'); const fs = require('fs'); const dir = __dirname;
const HOOK = "window.__bj = { get S(){ return S; }, hideSheets, render, applyMotion, openCashier, handsThisGame };\n";
fs.writeFileSync(dir + '/cu-page.html', '<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1,viewport-fit=cover"><style>[hidden]{display:none!important}body{margin:0}</style></head><body>' +
  fs.readFileSync(dir + '/game.html', 'utf8').replace('/* ---------- boot ---------- */', HOOK + '/* ---------- boot ---------- */') + '</body></html>');
(async () => {
  const b = await chromium.launch(); const out = {}, fails = [], errs = []; const check = (n, ok, got) => { out[n] = got; if (!ok) fails.push(n); };
  for (const [w, h] of [[390, 844], [375, 667], [320, 568]]){
    const ctx = await b.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true });
    await ctx.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.stack || e.message));
    await p.goto('file://' + dir + '/cu-page.html'); await p.waitForTimeout(1500);
    await p.click('#bankStart'); await p.waitForTimeout(400);
    await p.evaluate(() => { const S = __bj.S; S.settings.rules.motion = false; __bj.applyMotion(); S.fenceLast = 1e9; S.playPres = 70000; S.bankroll = 30000; S.line = { id:'marker', name:'a casino marker', limit:50000, rate:0 }; S.card = 10000; S.shark = 20000; S.sharkNext = __bj.handsThisGame() + 5; __bj.hideSheets(); __bj.render(); __bj.openCashier('borrowH'); });
    await p.waitForTimeout(400);
    if (w === 390) check('headings', (await p.textContent('#cardH')) === 'Casino credit' && (await p.textContent('#sharkH')) === 'Juice man' && (await p.textContent('#cardSub')) === 'Your casino marker',
      [await p.textContent('#cardH'), await p.textContent('#cardSub'), await p.textContent('#sharkH')]);
    for (const t of ['sharkBorTab', 'sharkPayTab', 'cardPayTab', 'cardBorTab']){
      await p.evaluate(() => { document.querySelector('#cashSheet .panel').scrollTop = 0; });
      await p.locator('#' + t).scrollIntoViewIfNeeded(); await p.tap('#' + t); await p.waitForTimeout(300);
      const r = await p.evaluate(t => { const pn = document.querySelector('#cashSheet .panel').getBoundingClientRect(), act = document.getElementById(t.replace('Tab', 'Act')).getBoundingClientRect(), tabs = document.getElementById(t).parentNode.getBoundingClientRect();
        return { inView: tabs.top >= pn.top - 1 && (act.bottom <= pn.bottom + 1 || tabs.top <= pn.top + 30) /* taller than the screen (a 320-wide phone): it starts at the top */, act: [Math.round(act.top), Math.round(act.bottom)], panel: [Math.round(pn.top), Math.round(pn.bottom)] }; }, t);
      check(w + 'x' + h + ' ' + t, r.inView, r);
    }
    await ctx.close();
  }
  out.errors = errs; out.fails = fails; console.log(JSON.stringify(out, null, 1)); await b.close(); fs.unlinkSync(dir + '/cu-page.html');
  process.exit(fails.length || errs.length ? 1 : 0);
})();
