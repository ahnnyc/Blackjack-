// No meal twice (Mike, 2026-12-15: "Fix the two breakfasts bug"). When the hand count jumps by more than one hand (a fuller
// saved list loading late after a reload, or an older save coming back), the meals and bills of the skipped hands are not
// served again; an ordinary next hand still brings its meal. Usage: node tools/meal-repeat-test.js
const { chromium } = require('playwright');
(async () => {
  const site = await require('./serve')(), fs = require('fs'), page = site.dir + '/index.html';
  fs.writeFileSync(page, fs.readFileSync(page, 'utf8').replace('/* ---------- boot ---------- */', 'window.__bj = { get S(){ return S; }, get history(){ return history; }, stayAfterHand, handsThisGame, sheetQueue };\n/* ---------- boot ---------- */'));
  const b = await chromium.launch(), p = await (await b.newContext({ viewport: { width: 390, height: 763 } })).newPage();
  const errs = [], fails = [], out = {}; p.on('pageerror', e => errs.push(e.message));
  const check = (n, ok, got) => { out[n] = got; if (!ok) fails.push(n); };
  await p.goto(site.url); await p.waitForTimeout(1500); if (await p.isVisible('#bankStart')) await p.click('#bankStart'); await p.waitForTimeout(500);
  // play to hand n (fake hands), then call the after-hand check; returns how many sheets it queued
  const to = (n, seen) => p.evaluate(([n, seen]) => { const { S, history, stayAfterHand, handsThisGame, sheetQueue } = __bj;
    while (handsThisGame() < n) history.push({ t: Date.now(), s: S.session, b: S.bankroll, d: [], h: [], w: 0, n: 0 });
    if (seen != null) S.staySeen = seen; sheetQueue.length = 0; stayAfterHand(); return [sheetQueue.length, S.staySeen]; }, [n, seen]);
  check('ordinaryBreakfast', (await to(37, 36))[0] === 1, 'hand 37, the first day’s meal');
  check('jumpPastBreakfast', (await to(50, 30))[0] === 0, 'jumped 30 to 50');
  check('jumpOntoLunch', (await to(112, 105))[0] === 1, 'jumped 105 to 112: only hand 112 counts, the second day’s lunch is served');
  check('nextHandNothing', (await to(113))[0] === 0, 'hand 113');
  out.errors = errs; out.fails = fails; console.log(JSON.stringify(out, null, 1));
  await b.close(); await site.close();
  const ok = !fails.length && !errs.length; console.log(ok ? 'PASS' : 'FAIL'); process.exitCode = ok ? 0 : 1;
})();
