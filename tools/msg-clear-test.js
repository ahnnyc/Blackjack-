// Every message after a hand comes to a clear table (Mike, 2026-12-15: "Let the hands play out and the chips be paid or taken
// and the cards go off the table, then display the message, and when the message is closed, then the player can bet or deal").
// Plays a real hand on a phone-size screen with an ordinary message (not an offer) waiting when it ends, and checks: the chips
// are paid before the message; the cards, result and remark are gone when it shows; no chip or Deal gets through before it
// shows; closing it leaves an empty table, and then you bet and deal.
// Usage: node tools/msg-clear-test.js   (reads tools/game.html)
const { chromium } = require('playwright');
const url = require('./page')('mc-page.html', { hook: 'window.__bj = { get S(){ return S; }, get R(){ return R; }, queueSheet, fenceSheet, hideSheets, render, btn, sheetQueue };', realClear: true, rules: { warn: false, fence: false } });
(async () => {
  const b = await chromium.launch();
  const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })).newPage();
  await p.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  const fails = []; const check = (n, ok, got) => { console.log((ok ? 'PASS ' : 'FAIL ') + n + (ok ? '' : ' ' + JSON.stringify(got))); if (!ok) fails.push(n); };
  await p.goto(url); await p.waitForTimeout(1500); await p.click('#bankStart'); await p.waitForTimeout(500);
  await p.evaluate(() => { __bj.S.bankroll = 1000; __bj.hideSheets(); __bj.render(); });
  await p.click('.chip.c25'); await p.click('#actions button:has-text("Deal")');
  // the message is queued while the hand is still being played, as the after-hand checks do
  await p.evaluate(() => { window.__log = []; __bj.queueSheet(() => { window.__log.push({ cards: document.querySelectorAll('#table .card').length, bank: document.getElementById('bankAmt').textContent, paid: !!(__bj.R && __bj.R.paid) || !__bj.R });
    __bj.fenceSheet('Test message', '📜', 'A message after the hand.', [__bj.btn('OK', () => __bj.hideSheets(), { primary: true })]); }); });
  for (let i = 0; i < 100; i++){
    if (await p.evaluate(() => __bj.R && __bj.R.phase === 'done')) break;
    const labels = await p.$$eval('#actions button:not([disabled])', bs => bs.map(x => x.textContent));
    const pick = ['Stand', 'No insurance', 'No thanks'].find(l => labels.includes(l));
    if (pick) await p.click(`#actions button:not([disabled]):text-is("${pick}")`).catch(() => {});
    await p.waitForTimeout(150);
  }
  // hammer a chip and Deal while the hand finishes and the table clears
  const before = await p.evaluate(() => __bj.S.bankroll);
  for (let i = 0; i < 12; i++){
    if (await p.evaluate(() => !document.getElementById('fenceSheet').hidden)) break;
    await p.click('.chip.c25', { timeout: 300, force: true }).catch(() => {});
    await p.click('#actions button:has-text("Deal")', { timeout: 300, force: true }).catch(() => {});
    await p.waitForTimeout(200);
  }
  await p.waitForSelector('#fenceSheet:not([hidden])', { timeout: 8000 }).catch(() => {});
  await p.waitForTimeout(300);
  const t1 = await p.evaluate(() => ({ sheet: !document.getElementById('fenceSheet').hidden, h: document.getElementById('fenceH').textContent, cards: document.querySelectorAll('#table .card').length, said: !document.getElementById('dealerSay').hidden, result: !document.getElementById('banner').hidden, bet: __bj.S.bet, round: !!__bj.S.round, log: window.__log }));
  check('messageShows', t1.sheet && t1.h === 'Test message', t1);
  check('tableClearWhenItShows', t1.cards === 0 && !t1.said && !t1.result && t1.log[0] && t1.log[0].cards === 0, t1);
  check('chipsPaidFirst', t1.log[0] && t1.log[0].paid, t1);
  check('noBetOrDealBeforeIt', t1.bet === 0 && !t1.round, t1);
  await p.click('#fenceBtns button:has-text("OK")'); await p.waitForTimeout(600);
  const t2 = await p.evaluate(() => ({ round: !!__bj.S.round, cards: document.querySelectorAll('#table .card').length, sheet: [...document.querySelectorAll('.sheet')].some(s => !s.hidden) }));
  check('closedLeavesEmptyTable', !t2.round && t2.cards === 0 && !t2.sheet, t2);
  await p.click('.chip.c25'); await p.click('#actions button:has-text("Deal")'); await p.waitForTimeout(400);
  check('thenYouBetAndDeal', await p.evaluate(() => !!__bj.S.round || (__bj.R && __bj.R.phase !== 'done')), 0);
  check('noErrors', !errs.length, errs);
  await b.close();
  if (fails.length){ console.log('Failed: ' + fails.join(', ')); process.exit(1); }
})();
