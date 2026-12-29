// The 24 dealer moments added 2026-11-29 ("All of them except 25"). Each moment is set off through the game's own code
// (a hand set up and finished, a deal, a message, hiring, selling, paying back, starting over...) and the dealer's
// bubble must then hold a line from that moment's own list. Played at Every hand, where a moment always speaks
// (at Sometimes the rarer ones are quiet more often than not, 2026-12-23); each still gets up to 30 tries. Usage: node tools/moments-test.js
const { chromium } = require('playwright'); const fs = require('fs'); const dir = __dirname;
const HOOK = `window.__bj = { ${require('./page').SUITS}, get S(){ return S; }, setR(x){ R = x; }, get R(){ return R; }, hideSheets, render, fenceSheet, btn, LEVELS,
  dealerAfterHand, dealerAtDeal, dealerMove, dealerMem, hostOffer, sendHome, takeLine, fenceSellOffer, payBack, newGame, tablesAfterHand,
  brokeAfterHand, OFFERS, TABLES, setVisit(n){ dealerVisitHands = n; }, resetEvt(){ dealerEvtAt = 0; dealerEvtPri = 0; dealerHush(); dealerQ = []; clearTimeout(dealerPend); }, lines: k => DEALER_LINES[k] };\n`;
fs.writeFileSync(dir + '/mo-page.html', '<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1"><style>[hidden]{display:none!important}body{margin:0}</style></head><body>' +
  fs.readFileSync(dir + '/game.html', 'utf8').replace('/* ---------- boot ---------- */', HOOK + '/* ---------- boot ---------- */') + '</body></html>');
(async () => {
  const b = await chromium.launch(); const p = await (await b.newContext({ viewport: { width: 390, height: 797 } })).newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('file://' + dir + '/mo-page.html'); await p.waitForTimeout(1000);
  if (await p.isVisible('#bankStart')) await p.click('#bankStart');
  await p.evaluate(() => { const S = __bj.S; __bj.hideSheets(); Object.assign(S.settings.rules, { talk:4, motion:false, warn:false, fence:true, host:true, stay:true }); S.fenceLast = 1e9; __bj.render(); });   // no random offers between hands: one clears the table and the dealer's remark first (2026-12-14)
  // A finished hand: cards are numbers, c % 13 is the rank (0 ace, 9 ten, 12 king)
  const H = (cards, r, extra = {}) => ({ cards: cards.map(c => ({ c })), bet: 10, ret: 0, r, ...extra });
  const results = {};
  async function check(key, setup, tries = 30){
    let got = '', ok = false;
    for (let i = 0; i < tries && !ok; i++){
      await p.evaluate(() => { __bj.hideSheets(); __bj.resetEvt(); document.getElementById('dealerSayT').textContent = ''; const m = __bj.dealerMem(); m.streak = 0; m.restarted = true; });
      await p.evaluate(setup);
      await p.waitForTimeout(150);
      // a queued message opens 150 ms after it is asked for, so on a slow machine the bubble could still be empty here: give it a little longer
      await p.waitForFunction(() => document.getElementById('dealerSayT').textContent, null, { timeout: 600 }).catch(() => {});
      await p.evaluate(() => __bj.hideSheets());
      got = await p.textContent('#dealerSayT');
      ok = await p.evaluate(([t, k]) => __bj.suits(t, k), [got, key]);
    }
    results[key] = ok ? 'ok' : 'FAILED (' + got + ')';
  }
  const hand = (hands, dealer, net, extra = {}) => `__bj.setR(Object.assign({ hands: ${JSON.stringify(hands)}, dealer: ${JSON.stringify(dealer)}.map(c => ({ c })), phase: 'done', net: ${net} }, ${JSON.stringify(extra)})); __bj.dealerAfterHand();`;
  // your play: never a word about it (Mike, 2026-12-27: "after they play, don't comment")
  async function never(key, setup){ await check(key, setup, 10); results[key] = results[key] === 'ok' ? 'FAILED (still said)' : 'ok'; }
  await never('rightRun', `__bj.dealerMem().right = 19; __bj.setR({ hands: [], dealer: [], phase: 'player' }); __bj.dealerMove('stand', 'stand', { cards: [{ c: 9 }, { c: 7 }] }); const r = __bj.R; r.hands = [${JSON.stringify(H([9, 7], 'win'))}].map(h => ({ ...h, cards: h.cards })); r.dealer = [{ c: 9 }, { c: 6 }]; r.phase = 'done'; r.net = 10; __bj.dealerAfterHand();`);
  await never('splitTens', `__bj.setR({ hands: [], dealer: [], phase: 'player' }); __bj.dealerMove('split', 'stand', { cards: [{ c: 9 }, { c: 12 }] }); const r = __bj.R; r.hands = [${JSON.stringify(H([9, 4], 'lose'))}, ${JSON.stringify(H([12, 7], 'win'))}]; r.dealer = [{ c: 9 }, { c: 8 }]; r.phase = 'done'; r.net = 0; __bj.dealerAfterHand();`);
  await never('surrenderWin', `const S = __bj.S; S.shoe = [9, 9, 9]; S.pos = 0; ` + hand([H([9, 7], 'sur')], [9, 5], -5));   // you 18; the dealer's 16 would have drawn a 10 and busted
  await never('insWin', hand([H([9, 8], 'lose')], [0, 12], 0, { ins: 5, insRet: 15 }));
  await check('both21', hand([H([0, 11], 'push')], [0, 9], 0));
  await check('dealerBustBig', `__bj.S.recent = [10]; ` + hand([H([9, 7], 'win')], [9, 5, 9], 10));   // a usual $10 bet, so winning $10 isn't also a big win, whose line comes first (it got through 14 tries in 200, so about 1 run in 9 failed; now 96 in 200: 2026-12-15)
  await check('chase', `__bj.dealerMem().streak = -3; __bj.dealerMem().maxBet = 1000; __bj.dealerMem().restarted = true; __bj.setR({ hands: [], dealer: [], phase: 'deal' }); __bj.S.shoe = null; __bj.dealerAtDeal(20, 10, 900);`);
  await check('counting', `const S = __bj.S; S.shoe = Array(312).fill(2); S.pos = 120; __bj.dealerMem().streak = 0; __bj.dealerMem().maxBet = 1000; __bj.setR({ hands: [], dealer: [], phase: 'deal' }); __bj.dealerAtDeal(20, 10, 900);`);
  // your money and rank
  await check('recordWin', `__bj.dealerMem().maxWin = 10; ` + hand([H([9, 9], 'win')], [9, 7], 40));
  await check('recordBet', `__bj.S.shoe = null; __bj.dealerMem().streak = 0; __bj.dealerMem().maxBet = 10; __bj.setR({ hands: [], dealer: [], phase: 'deal' }); __bj.dealerAtDeal(20, 20, 900);`);
  await check('lowChips', `const S = __bj.S; S.shark = 0; S.bankroll = 2; S.bet = 0; S.round = null; __bj.brokeAfterHand(true);`, 3);
  await check('paidOff', `const S = __bj.S; S.bankroll = 1000; S.card = 100; S.shark = 0; document.getElementById('cardPayIn').value = '100'; __bj.payBack('card');`, 3);
  await check('newCredit', `__bj.S.line = null; __bj.takeLine(__bj.OFFERS.find(o => o.id === 'storecard'));`, 3);
  await check('sold', `const S = __bj.S; const x = { id: 'x' + Math.random(), oid: 'shirt', item: 'a pair of designer sunglasses', paid: 150 }; S.stash = (S.stash || []).concat(x); __bj.fenceSellOffer(x); document.querySelector('#fenceBtns .primary').click();`, 3);
  await check('endOfDay', `__bj.fenceSheet('End of day 3: your room', '🛏️', 'Bill', [__bj.btn('OK', () => __bj.hideSheets())]);`, 3);
  await check('lowDay', `__bj.fenceSheet('Low bets today', '📉', 'Docked', [__bj.btn('OK', () => __bj.hideSheets())]);`, 3);
  await check('rankUp', `const S = __bj.S; S.bankroll = 1000; S.card = 0; S.shark = 0; S.presHigh = 0, S.playPres = 1200; __bj.render();`, 3);
  // a rank you reach is kept (2026-12-05): losing prestige brings no rank-down remark and no Prestige down screen
  { await p.evaluate(() => { __bj.hideSheets(); __bj.resetEvt(); document.getElementById('dealerSayT').textContent = ''; const S = __bj.S; S.presHigh = 0, S.playPres = 0; __bj.render(); });
    await p.waitForTimeout(300); const t = await p.textContent('#dealerSayT'), h = (await p.isVisible('#fenceSheet')) ? await p.textContent('#fenceH') : '';
    const down = await p.evaluate(t => !!t && __bj.lines('rankDown').flat().some(l => t.toLowerCase() === l.toLowerCase()), t);
    results.rankKept = !down && h !== 'Prestige down' ? 'ok' : 'FAILED (' + t + ' / ' + h + ')'; await p.evaluate(() => __bj.hideSheets()); }
  // tables, people, time
  await check('tableOpen', `const S = __bj.S; S.bankroll = 1000; S.openSeen = 1; S.presHigh = 0, S.playPres = 1000; S.level = 1; S.gifted = 1; __bj.tablesAfterHand();`, 3);
  await check('cutOff', `const S = __bj.S; S.table = 1; S.settings.decks = 4; S.bankroll = 30; S.bet = 0; S.shortAt = null; S.shark = 1e7; S.line = null; __bj.tablesAfterHand(); S.shark = 0;`, 3);
  await check('hirePeople', `const S = __bj.S; S.bankroll = 100000; S.presHigh = 0, S.playPres = 30000; S.people = {}; __bj.render(); __bj.hideSheets(); __bj.hostOffer('candy'); document.querySelector('#fenceBtns .primary').click();`, 3);
  await check('sendHome', `const S = __bj.S; S.people = { candy: true }; __bj.sendHome('candy');`, 3);
  await check('welcomeBack', `__bj.fenceSheet('Welcome back', { rank: 0 }, 'Hi', [__bj.btn('OK', () => __bj.hideSheets())]);`, 3);
  await check('longSession', `__bj.setVisit(299); ` + hand([H([9, 7], 'win')], [9, 7], 10));
    await require('./page').waitBuy(p);
    await check('firstHand', `document.getElementById('dealerSay').hidden = true; const S = __bj.S; S.round = null; __bj.dealerMem().restarted = false;  S.table = 0; S.settings.decks = 6; S.bankroll = 1000; S.bet = 25; __bj.render(); document.querySelector('#actions .btn.primary').click();`, 3);
  await p.waitForTimeout(4000);
  for (let i = 0; i < 40; i++){ const l = await p.$$eval('#actions button:not([disabled]):not(.nobet)', bs => bs.map(x => x.textContent));
    if (l.includes('Stand')) await p.click('#actions button:text-is("Stand")').catch(() => {}); else if (l.some(x => x.startsWith('No '))) await p.click('#actions button:has-text("No ")').catch(() => {}); else if (!(await p.evaluate(() => !!__bj.S.round))) break; await p.waitForTimeout(200); }
  await check('startOver', `const S = __bj.S; S.dead = null; __bj.newGame(true);`, 3);
  results.errors = errs;
  console.log(JSON.stringify(results, null, 1));
  await b.close(); fs.unlinkSync(dir + '/mo-page.html');
  process.exit(Object.entries(results).every(([k, v]) => k === 'errors' ? !v.length : v === 'ok') ? 0 : 1);
})();
