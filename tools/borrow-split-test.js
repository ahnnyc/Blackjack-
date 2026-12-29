// The top of the Credit screen shows what the casino lends and what the juice man lends on two rows, never added together, and
// no offer promises a $1,000,000 marker (Mike, 2026-12-29: "yes, make those two fixes and put them live"). Limits are unchanged.
// Usage: node tools/borrow-split-test.js [shotsdir]
const { chromium } = require('playwright'); const fs = require('fs');
const shots = process.argv[2]; if (shots) fs.mkdirSync(shots, { recursive: true });
const HOOK = "window.__bj = { get S(){ return S; }, RANK_GETS, giveRankLine, hideSheets, render, openCashier, cardLimit, get queue(){ return sheetQueue; } };\n";
const url = require('./test-page')('borrow-split-page.html', HOOK, s => s.replace("function checkLevel(){", "function checkLevel(){ S.level = levelOf(prestige()); return;"));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await ctx.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(url); await p.waitForTimeout(1200); if (await p.isVisible('#bankStart')) await p.click('#bankStart');
  ok(await p.evaluate(() => !/1,000,000 casino marker/.test(__bj.RANK_GETS.join(' ')) && /a bigger casino marker/.test(__bj.RANK_GETS[5])), 'Whale is said to bring a bigger marker, not $1,000,000');
  for (const [name, r, o, casino, juice, limit] of [
    ['Shark', 4, {}, '$0', '$100,000', 100000],
    ['Whale', 5, {}, '$205,000', '$400,000', 305000],
    ['Whale, bounced', 5, { mStop: true, mLate: 9 }, '$0', '$400,000', 305000],
    ['Super Whale', 6, {}, '$205,000', '$1,000,000', 305000],
    ['Super Whale, juice man used up', 6, { shark: 1000000, sharkNext: 5 }, '$205,000', '$0', 305000]]){
    const x = await p.evaluate(([r, o]) => {
      const S = __bj.S; __bj.queue.length = 0; __bj.hideSheets(); S.fenceLast = 1e9; S.playPres = [0, 1000, 5000, 10000, 25000, 250000, 5000000][r]; S.gifted = r; S.line = null; S.card = 0; __bj.giveRankLine(r); __bj.queue.length = 0;
      Object.assign(S, { savings: 5000, home: 300000, folks: null, pmLine: false, twin: undefined, mix: false, mStop: false, dead: null, stash: [], bankroll: 150000, card: 100000, shark: 0 }, o);
      __bj.render(); __bj.openCashier('cardH');
      return { limit: __bj.cardLimit(), rows: [...document.querySelectorAll('#borrowH .er')].map(e => [e.querySelector('.what').firstChild.textContent, e.querySelector('.amt').textContent, (e.querySelector('small') || {}).textContent || '']) };
    }, [r, o]);
    const c = x.rows.find(y => y[0] === 'You can borrow from the casino'), j = x.rows.find(y => y[0] === 'You can borrow from the juice man');
    ok(c && c[1] === casino && j && j[1] === juice && !x.rows.some(y => y[0] === 'You can borrow'), name + ': casino ' + (c && c[1]) + ', juice man ' + (j && j[1]) + ' (' + (j && j[2]) + ')');
    ok(x.limit === limit, name + ': the casino limit is still $' + limit.toLocaleString('en-US'));
    if (name === 'Whale, bounced') ok(/stopped your credit/.test(c[2]), 'bounced: says the casino has stopped your credit');
    for (const w of [390, 320]){ await p.setViewportSize({ width: w, height: 844 }); await p.waitForTimeout(150);
      ok(await p.evaluate(() => [...document.querySelectorAll('#borrowH .er, #borrowH .er > div')].every(e => e.scrollWidth <= e.clientWidth + 1)), name + ' at ' + w + ': every row fits'); }
    await p.setViewportSize({ width: 390, height: 844 });
    if (shots && r === 6 && !o.shark){ await p.evaluate(() => document.getElementById('borrowH').scrollIntoView({ block: 'center' })); await p.waitForTimeout(500); await p.screenshot({ path: shots + '/credit.png' }); }
  }
  ok(!errs.length, 'no errors ' + errs.join(' | '));
  await b.close(); process.exit(fails ? 1 : 0);
})();
