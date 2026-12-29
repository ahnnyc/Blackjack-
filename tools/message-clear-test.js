// Every message between hands comes to a clear table (Mike, 2026-12-15: "Whenever you bring up a message such as getting a card etc.
// make sure you clear the table first so you're not interrupting a hand"). On a phone-size screen, plays a real hand that earns the
// players club card and watches the screen every 50ms: the card's message must never show while cards are on the table or the
// dealer is talking, nothing can be bet meanwhile, and it does show once the table is clear. Then the same for any other message
// queued the moment a hand ends (here a plain notice, as meals, bills, new ranks and new tables are).
// Usage: node tools/message-clear-test.js
const { chromium } = require('playwright');
const url = require('./page')('mc-page.html', { hook: 'CARD_HOLD.on = true; MSG_CLEAR.on = true; window.__bj = { get S(){ return S; }, get R(){ return R; }, hideSheets, render, queueSheet, fenceSheet, btn, betAtList, CARD, get busy(){ return busy; }, get q(){ return sheetQueue.length; } };', rules: { warn: false } });
(async () => {
  const b = await chromium.launch();
  const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })).newPage();
  await p.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  const fails = []; const check = (n, ok, got) => { console.log((ok ? 'PASS ' : 'FAIL ') + n + (ok ? '' : ' ' + JSON.stringify(got))); if (!ok) fails.push(n); };
  await p.goto(url); await p.waitForTimeout(1500); if (await p.isVisible('#bankStart')) await p.click('#bankStart'); await p.waitForTimeout(500);
  await p.evaluate(() => { const S = __bj.S; S.bankroll = 1000; S.settings.rules.fence = true; __bj.betAtList()[0] = __bj.CARD.need - 10; __bj.hideSheets(); __bj.render(); });   // $10 short of the card
  // watch the screen: was a message ever up while the table was in use?
  await p.evaluate(() => { window.__clash = []; window.__shown = null; setInterval(() => {
    const up = !document.getElementById('fenceSheet').hidden, cards = document.querySelectorAll('#table .card').length, talk = !document.getElementById('dealerSay').hidden;
    if (up && !window.__shown) window.__shown = { h: document.getElementById('fenceH').textContent, cards, talk };
    if (up && (cards || talk)) window.__clash.push({ h: document.getElementById('fenceH').textContent, cards, talk, said: talk ? document.getElementById('dealerSayT').textContent : '' }); }, 50); });
  const playHand = async () => {
    await p.click('.chip.c25'); await p.click('#actions .betrow button:first-child');
    for (let i = 0; i < 100; i++){
      if (await p.evaluate(() => __bj.R && __bj.R.phase === 'done')) break;
      const labels = await p.$$eval('#actions button:not([disabled]):not(.nobet)', bs => bs.map(x => x.textContent));
      const pick = ['Stand', 'No insurance', 'No thanks'].find(l => labels.includes(l));
      if (pick) await p.click(`#actions button:not([disabled]):text-is("${pick}")`).catch(() => {});
      await p.waitForTimeout(100);
    }
  };
  // 1. the players club card, earned by the hand
  await playHand();
  await p.waitForFunction(() => !!__bj.S.clubCard, null, { timeout: 10000 }).catch(() => {});   // awarded as the hand's bookkeeping ends (after the result box, sparkle and chips since 2026-12-20)
  const t0 = await p.evaluate(() => ({ busy: __bj.busy, q: __bj.q, sheet: !document.getElementById('fenceSheet').hidden, cards: document.querySelectorAll('#table .card').length, card: !!__bj.S.clubCard }));
  check('cardWaitsForTheTable', t0.card && !t0.sheet && (t0.cards > 0 || t0.busy), t0);   // still on the table, or being cleared
  const bet0 = await p.evaluate(() => __bj.S.bet);
  await p.click('.chip.c25', { timeout: 500, force: true }).catch(() => {}); await p.waitForTimeout(100);
  check('noBettingWhileClearing', await p.evaluate(b => __bj.S.bet === b && !__bj.S.round, bet0), await p.evaluate(() => __bj.S.bet));
  await p.waitForSelector('#fenceSheet:not([hidden])', { timeout: 8000 }).catch(() => {}); await p.waitForTimeout(200);
  const s1 = await p.evaluate(() => ({ shown: window.__shown, clash: window.__clash.slice() }));
  check('cardShowsOnAClearTable', s1.shown && s1.shown.h === 'Your players club card' && !s1.shown.cards && !s1.shown.talk && !s1.clash.length, s1);
  await p.click('#fenceBtns button'); await p.waitForTimeout(400);
  // 2. any other message queued as a hand ends
  await p.evaluate(() => { __bj.S.fenceLast = 1e9; window.__shown = null; window.__clash = []; });   // no offers in the way
  await playHand();
  await p.evaluate(() => __bj.queueSheet(() => __bj.fenceSheet('Breakfast', '🍳', 'A test notice.', [__bj.btn('OK', () => __bj.hideSheets(), { primary:true })])));
  await p.waitForTimeout(100);
  const t2 = await p.evaluate(() => ({ sheet: !document.getElementById('fenceSheet').hidden, cards: document.querySelectorAll('#table .card').length }));
  check('noticeWaitsForTheTable', !t2.sheet && t2.cards > 0, t2);
  await p.waitForSelector('#fenceSheet:not([hidden])', { timeout: 8000 }).catch(() => {}); await p.waitForTimeout(200);
  const s2 = await p.evaluate(() => ({ shown: window.__shown, clash: window.__clash.slice() }));
  check('noticeShowsOnAClearTable', s2.shown && s2.shown.h === 'Breakfast' && !s2.shown.cards && !s2.shown.talk && !s2.clash.length, s2);
  await p.click('#fenceBtns button'); await p.waitForTimeout(400);
  await p.click('.chip.c25'); await p.click('#actions .betrow button:first-child'); await p.waitForTimeout(400);
  check('thenYouDeal', await p.evaluate(() => !!__bj.S.round || (__bj.R && __bj.R.phase !== 'done')), 0);
  check('noErrors', !errs.length, errs);
  await b.close(); require('fs').unlinkSync(__dirname + '/mc-page.html');
  console.log(fails.length ? 'FAILED: ' + fails.join(', ') : 'ALL PASS'); process.exit(fails.length ? 1 : 0);
})();
