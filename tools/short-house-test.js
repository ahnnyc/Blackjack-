// Short for a table with your casino credit used up: the message offers your parents' house (Mike, 2026-12-27: "bring up the
// parents' house as collateral at that point after I've gambled away my credit"), next to Move down; the juice man waits until
// you're out of money. The same when your chips can't cover the bet you've been making ("when the player has to drop in their bets").
// Usage: node tools/short-house-test.js [shotsdir]
const { chromium } = require('playwright'); const fs = require('fs');
const shots = process.argv[2]; if (shots) fs.mkdirSync(shots, { recursive: true });
const HOOK = "window.__bj = { get S(){ return S; }, giveRankLine, hideSheets, render, openCashier, brokeAfterHand, tablesAfterHand, betsAfterHand, keepBet, tableNo, minBet, pumpSheets, applyMotion, cardLimit, cardRoom, lineFee, cardRate, markerCollect, moreFrom, borrowChoices, folksPart, payOff: n => { S.card -= n; loanDone(); }, get queue(){ return sheetQueue; } };\n";
const url = require('./test-page')('shouse-page.html', HOOK, s => s.replace("function checkLevel(){", "function checkLevel(){ S.level = levelOf(prestige()); return;"));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await ctx.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.stack || e.message));
  await p.goto(url); await p.waitForTimeout(1200); if (await p.isVisible('#bankStart')) await p.click('#bankStart'); await p.waitForTimeout(400);
  const sheet = async () => (await p.isVisible('#fenceSheet')) ? (await p.innerText('#fenceH')) + ' | ' + (await p.innerText('#fenceText')).replace(/\n+/g, ' / ') + ' | ' + (await p.$$eval('#fenceBtns button', bs => bs.map(x => x.textContent).join(' / '))) : null;
  const broke = async () => { await p.evaluate(() => { __bj.queue.length = 0; __bj.hideSheets(); __bj.S.bankroll = 0; __bj.render(); __bj.brokeAfterHand(); __bj.pumpSheets(0); }); await p.waitForTimeout(500); return sheet(); };
  const st = () => p.evaluate(() => { const S = __bj.S; return { card: S.card, sav: S.savings, home: S.home, folks: S.folks, room: __bj.cardRoom(), dead: !!S.dead }; });
  await p.evaluate(() => { const S = __bj.S; S.settings.rules.motion = false; __bj.applyMotion(); S.fenceLast = 1e9; S.settings.rules.stay = false; S.playPres = 1500; S.presHigh = 0; S.gifted = 1;
    S.line = null; S.card = 0; __bj.giveRankLine(1); S.bankroll = 2000; __bj.hideSheets(); __bj.render(); });
  const btns = () => p.$$eval('#fenceBtns button', x => x.map(y => y.textContent));
  const at = async (o, ask = true) => { await p.evaluate(o => { const S = __bj.S; __bj.queue.length = 0; __bj.hideSheets(); S.gifted = 4; S.line = null; S.card = 0; __bj.giveRankLine(4); __bj.queue.length = 0;
      Object.assign(S, { playPres: 30000, openSeen: 3, table: 2, bankroll: 700, bet: 0, savings: 0, home: 0, folks: null, folksLost: false, pmLine: false, twin: undefined, mStop: false, dead: null, stash: [], shark: 0, sharkOffer: null, shortAt: null, upTold: null, recent: [], lastBet: 0, prevBet: 0, betAsked: false }, o); S.settings.decks = [6, 4, 2, 1][S.table]; __bj.hideSheets(); __bj.render(); }, o);
    if (ask) await p.evaluate(() => { __bj.brokeAfterHand(); if (!__bj.tablesAfterHand()) __bj.betsAfterHand(); __bj.pumpSheets(0); }); await p.waitForTimeout(600); };
  const PARENTS = 'Borrow against your parents’ house $300,000 left. Up to $100,000 now.';
  await at({}); let t = await sheet();
  ok(/^Short for this table/.test(t || '') && JSON.stringify(await btns()) === JSON.stringify(['Move down', PARENTS]), 'house and savings gone, $700 at the $1,000 table: ' + t);
  ok(await p.evaluate(() => [...document.querySelectorAll('#fenceBtns button')].every(x => { const r = x.getBoundingClientRect(); return x.scrollWidth <= x.clientWidth + 1 && x.scrollHeight <= x.clientHeight + 1 && r.bottom <= innerHeight && r.top >= 0; })), 'every button fits');
  if (shots) await p.screenshot({ path: shots + '/short-parents.png' });
  await p.evaluate(() => __bj.hideSheets()); await p.waitForTimeout(700); await p.click('#actions button:text-is("Borrow to stay")'); await p.waitForTimeout(500);
  ok((await btns()).includes(PARENTS), 'closed: Borrow to stay under the table brings the choices back');
  await p.waitForTimeout(500); await p.click('#fenceBtns button[data-k="folks"]'); await p.waitForTimeout(600);
  ok(await p.isVisible('#cashSheet') && (await st()).room === 100000 && (await p.evaluate(() => __bj.S.bankroll)) === 700, 'choosing it opens borrowing, up to $100,000, chips kept');
  await p.fill('#cardInput', '5000'); await p.dispatchEvent('#cardInput', 'input'); await p.click('#cardBorrow'); await p.waitForTimeout(1200);
  ok(await p.evaluate(() => __bj.S.bankroll === 5700 && __bj.S.card === 5000 && __bj.tableNo() === 2 && !__bj.S.dead), 'borrowed $5,000: still at the same table');
  await at({ home: 100000, card: 100000 }); ok((await btns()).includes(PARENTS + ' The casino keeps $100,000 of your house. You can buy it back.'), 'your house fully borrowed against: offered, with what the casino keeps (2026-12-28): ' + await btns());
  await at({ savings: 5000, home: 300000, card: 100000 }); t = await btns();
  ok(t.length === 4 && /^Pay back your marker/.test(t[1]) && /^Borrow against your house \$205,000/.test(t[2]) && /^Borrow against your house and your parents’ house \$505,000/.test(t[3]), 'some of your house left: pay back (2026-12-29), then both choices: ' + t);
  if (shots) await p.screenshot({ path: shots + '/short-both.png' });
  await at({ savings: 5000, home: 300000 }); ok(JSON.stringify(await btns()) === '["Move down","Borrow to stay"]', 'credit left: the message is unchanged');
  await at({ shark: 1e7, sharkNext: 1e9 }); ok(JSON.stringify(await btns()) === JSON.stringify(['Move down', PARENTS]) && (await p.evaluate(() => __bj.tableNo())) === 2, 'juice man used up: still asked, not moved down');
  await at({ folks: 0, folksLost: true, shark: 1e7, sharkNext: 1e9 }); ok(/^Cut off/.test(await sheet() || ''), 'nothing left at all: moved down as before');
  await at({ card: 400000 }); ok(!/Game over/.test((await btns()).join()), 'chips left: never a button that ends the game');
  await at({ bankroll: 7000 }); ok(!(await sheet()), '$7,000 at the $1,000 table: not short, nothing pops up');
  await at({}); await p.waitForTimeout(700); await p.click('#fenceBtns button:text-is("Move down")'); await p.waitForTimeout(600);
  ok((await p.evaluate(() => __bj.tableNo())) === 1 && (await p.evaluate(() => __bj.S.folks)) == null, 'Move down still moves you, the house untouched');
  // the bet you've been making
  const TEN = { bankroll: 7000, recent: Array(10).fill(10000), lastBet: 10000, prevBet: 10000 };
  const again = async n => { await p.evaluate(n => { __bj.S.bankroll = n; __bj.betsAfterHand(); __bj.pumpSheets(0); }, n); await p.waitForTimeout(500); return sheet(); };
  await at(TEN); t = await sheet();
  ok(/^Short for your usual bet \| You’ve been betting \$10,000\. You have \$7,000, so you need \$3,000 more/.test(t || '') && JSON.stringify(await btns()) === JSON.stringify(['Bet smaller', PARENTS]), 'betting $10,000 with $7,000 left: ' + t);
  if (shots) await p.screenshot({ path: shots + '/usual-bet.png' });
  await p.waitForTimeout(700); await p.click('#fenceBtns button:text-is("Bet smaller")'); await p.waitForTimeout(400);
  ok(!(await sheet()) && !(await again(6000)), 'Bet smaller: not asked again after the next hand');
  await p.evaluate(() => __bj.openCashier('cardH')); await p.waitForTimeout(300);
  ok(await p.$$eval('#moreOpts button', x => x.filter(y => y.offsetParent).length) === 1, 'the Credit screen keeps the offer');
  await p.evaluate(() => __bj.hideSheets()); await again(12000); ok(/^Short for your usual bet/.test(await again(7000) || ''), 'recovered, then short again: asked again');
  await p.waitForTimeout(700); await p.click('#fenceBtns button[data-k="folks"]'); await p.waitForTimeout(500);
  await p.fill('#cardInput', '50000'); await p.dispatchEvent('#cardInput', 'input'); await p.click('#cardBorrow'); await p.waitForTimeout(1200);
  ok(await p.evaluate(() => __bj.S.bankroll === 57000 && __bj.S.card === 50000 && __bj.S.folks === 300000 && !__bj.S.dead), 'borrowed $50,000 on your parents’ house');
  await at({ ...TEN, savings: 5000, home: 300000 }); ok(!(await sheet()), 'casino credit left: nothing pops up');
  await at({ ...TEN, recent: Array(10).fill(1000), lastBet: 1000, prevBet: 10000 }); ok(!(await sheet()), 'one big bet doesn’t count as the bet you’ve been making');
  await at({ bankroll: 0 }); t = await btns(); ok(t.includes(PARENTS) && t.includes('Go to the juice man'), 'out of money: the juice man is there: ' + t);
  // through real play: a losing hand brings it up by itself
  let real = null;
  for (let i = 0; i < 25 && !real; i++){
    await at({ ...TEN, bankroll: 12000 }, false); await p.evaluate(() => { __bj.S.settings.rules.fence = false; __bj.S.bet = 10000; __bj.render(); });
    await p.click('#actions .betrow button:first-child');
    for (let k = 0; k < 200; k++){
      const l = await p.$$eval('#actions button:not([disabled]):not(.nobet)', x => x.map(y => y.textContent)); const c = ['No insurance', 'Stand', 'Hit'].find(x => l.includes(x));
      if (c) await p.click('#actions button:not([disabled]):text-is("' + c + '")', { timeout: 500 }).catch(() => {});
      if (await p.isVisible('#warnOk')) await p.click('#warnOk').catch(() => {});
      if (await p.evaluate(() => __bj.S.round && __bj.S.round.phase === 'done')) break; await p.waitForTimeout(40); }
    await p.waitForTimeout(1800); if (await p.evaluate(() => __bj.S.bankroll < 10000)) real = await sheet() || 'nothing';
  }
  ok(/^Short for your usual bet/.test(real || ''), 'a real lost hand brings it up: ' + real);
  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  await b.close(); fs.unlinkSync(__dirname + '/shouse-page.html');
  console.log(fails ? fails + ' failed' : 'all passed'); process.exit(fails ? 1 : 0);
})();
